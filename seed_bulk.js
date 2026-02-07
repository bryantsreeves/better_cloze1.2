import fs from "fs";
import path from "path";
import AdmZip from "adm-zip";
import { fileURLToPath } from "url";
import { db, nowMs } from "./db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const args = process.argv.slice(2);
function argVal(name, def) {
  const ix = args.findIndex(a => a === name);
  if (ix === -1) return def;
  return args[ix + 1] ?? def;
}
function hasFlag(name) {
  return args.includes(name);
}

const LIMIT = parseInt(argVal("--limit", "20000"), 10);       // total rows to insert
const LANG = argVal("--lang", "es");                         // only es for now
const RESET = hasFlag("--reset");                            // wipe sentences table before seeding
const ZIP_URL = argVal(
  "--url",
  "http://storage.googleapis.com/download.tensorflow.org/data/spa-eng.zip"
);

const outDir = path.join(__dirname, ".seed_cache");
const zipPath = path.join(outDir, "spa-eng.zip");

function mkdirp(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

async function download(url, dest) {
  mkdirp(path.dirname(dest));
  console.log("Downloading:", url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  console.log("Saved:", dest, `(${(buf.length / 1024 / 1024).toFixed(1)} MB)`);
}

function clean(s) {
  return (s || "")
    .replace(/\s+/g, " ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .trim();
}

function looksNaturalEnglish(en) {
  // Basic grammar sanity filters (kills your "He have..." type issues immediately)
  const bad = [
    /\bhe have\b/i,
    /\bshe have\b/i,
    /\bi is\b/i,
    /\byou is\b/i,
    /\bthey is\b/i,
    /\bi watch a song\b/i,
    /\byou listen to a photo\b/i,
    /\bhe drink fruit\b/i,
    /\bshe reads coffee\b/i
  ];
  if (!en) return false;
  if (en.length < 6 || en.length > 160) return false;
  if (!/^[A-Z0-9¿¡"']/.test(en)) return false;
  if (!/[.!?]$/.test(en)) return false;
  if (/[{}[\]|<>]/.test(en)) return false;
  if (bad.some(rx => rx.test(en))) return false;
  return true;
}

function looksNaturalSpanish(es) {
  if (!es) return false;
  if (es.length < 6 || es.length > 160) return false;
  // Spanish can start with ¿/¡ or capital letter
  if (!/^[A-ZÁÉÍÓÚÜÑ¿¡"']/.test(es)) return false;
  if (!/[.!?]$/.test(es)) return false;
  if (/[{}[\]|<>]/.test(es)) return false;
  // avoid super weird symbol-heavy lines
  const letters = (es.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) || []).length;
  if (letters / es.length < 0.55) return false;
  return true;
}

const STOP_ES = new Set([
  "el","la","los","las","un","una","unos","unas","y","o","u","de","del","al",
  "a","en","por","para","con","sin","sobre","entre","que","qué","como","cómo",
  "mi","mis","tu","tus","su","sus","me","te","se","nos","os","lo","le","les",
  "ya","no","sí","muy","más","menos","también","pero","porque","cuando","donde",
  "dónde","este","esta","estos","estas","eso","esa","esos","esas","esto",
  "hay","soy","eres","es","somos","son","fui","fue","eran","era","ser","estar",
  "estoy","estás","está","estamos","están","estaba","estaban","estuve","estuvo"
]);

function tokenizeEs(es) {
  // keep accented letters, split on spaces/punct
  return es
    .toLowerCase()
    .replace(/[^a-záéíóúüñ\s']/gi, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function pickClozeWord(es) {
  const toks = tokenizeEs(es);

  // Candidate: 4+ letters, not stopword, not containing apostrophe, not all digits
  const cands = toks.filter(w => {
    if (w.length < 4) return false;
    if (STOP_ES.has(w)) return false;
    if (w.includes("'")) return false;
    if (/^\d+$/.test(w)) return false;
    return true;
  });

  if (cands.length === 0) return null;

  // Bias toward mid-sentence "content" words (not first/last token)
  const mid = cands.filter(w => {
    const ix = toks.indexOf(w);
    return ix > 0 && ix < toks.length - 1;
  });

  const pool = mid.length ? mid : cands;
  return pool[Math.floor(Math.random() * pool.length)];
}

function makeCloze(es, answer) {
  // Replace first case-insensitive whole-word match
  const rx = new RegExp(`\\b(${answer})\\b`, "i");
  const m = es.match(rx);
  if (!m) return null;
  return es.replace(rx, "____");
}

// A2→C1-ish bucketing via features (NOT perfect CEFR, but it ramps cleanly)
function difficultyScore(es) {
  const t = tokenizeEs(es);
  const n = t.length;

  let score = 0;

  // length
  score += n * 1.2;

  // punctuation / subclauses
  if (es.includes(",")) score += 3;
  if (/(aunque|sin embargo|a pesar de|mientras|sin que|para que|antes de que|después de que)\b/i.test(es)) score += 6;

  // subjunctive-ish triggers (very rough)
  if (/(quiero que|espero que|dudo que|no creo que|es posible que|ojalá)\b/i.test(es)) score += 6;

  // conditional / imperfect subj, etc. (rough)
  if (/\b(sería|tendría|podría|debería)\b/i.test(es)) score += 5;
  if (/\b(tuviera|fuera|hiciera|pudiera|dijera|viniera)\b/i.test(es)) score += 7;

  return score;
}

function levelFromScore(score) {
  // tuned for natural ramp; adjust later if you want
  if (score < 22) return 1;   // A2-ish
  if (score < 34) return 2;   // B1-ish
  if (score < 48) return 3;   // B2-ish
  return 4;                   // C1-ish
}

function uniqueKey(es, en) {
  return `${clean(es).toLowerCase()}|||${clean(en).toLowerCase()}`;
}

function prepareDb() {
  if (RESET) {
    console.log("RESET enabled: wiping sentences/reviews/attempts/seen");
    db.prepare(`DELETE FROM sentences`).run();
    db.prepare(`DELETE FROM reviews`).run();
    db.prepare(`DELETE FROM attempts`).run();
    db.prepare(`DELETE FROM seen`).run();
    db.prepare(`DELETE FROM sqlite_sequence WHERE name IN ('sentences','reviews','attempts','seen')`).run();
  }

  // Ensure unique-ish constraint by content (prevents accidental re-import duplicates)
  db.prepare(`
    CREATE TABLE IF NOT EXISTS sentence_keys (
      key TEXT PRIMARY KEY
    )
  `).run();
}

function insertBatch(rows) {
  const ins = db.prepare(`
    INSERT INTO sentences (lang, level, text, cloze, answer, translation)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insKey = db.prepare(`INSERT OR IGNORE INTO sentence_keys (key) VALUES (?)`);

  const tx = db.transaction((rows2) => {
    let inserted = 0;
    for (const r of rows2) {
      const k = uniqueKey(r.es, r.en);
      const info = insKey.run(k);
      if (info.changes === 0) continue; // duplicate
      ins.run(LANG, r.level, r.es, r.cloze, r.answer, r.en);
      inserted++;
    }
    return inserted;
  });

  return tx(rows);
}

async function main() {
  prepareDb();

  if (!fs.existsSync(zipPath)) {
    await download(ZIP_URL, zipPath);
  } else {
    console.log("Using cached:", zipPath);
  }

  console.log("Extracting zip…");
  const zip = new AdmZip(zipPath);

  // The file is typically "spa-eng/spa.txt"
  const entry = zip.getEntries().find(e => /spa\.txt$/i.test(e.entryName));
  if (!entry) throw new Error("Could not find spa.txt inside zip");

  const raw = zip.readAsText(entry, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);

  console.log("Total lines in dataset:", lines.length);

  // Pass 1: collect candidates (filtered)
  const seenLocal = new Set();
  const candidates = [];

  for (const line of lines) {
    // Format is: English \t Spanish \t (optional) attribution
    const parts = line.split("\t");
    if (parts.length < 2) continue;

    const en = clean(parts[0]);
    const es = clean(parts[1]);

    if (!looksNaturalEnglish(en)) continue;
    if (!looksNaturalSpanish(es)) continue;

    const key = uniqueKey(es, en);
    if (seenLocal.has(key)) continue;
    seenLocal.add(key);

    // build cloze
    const answer = pickClozeWord(es);
    if (!answer) continue;

    const cloze = makeCloze(es, answer);
    if (!cloze) continue;

    // avoid blanks that remove tiny function words (we already filtered, but double-check)
    if (answer.length < 4) continue;

    const score = difficultyScore(es);
    const level = levelFromScore(score);

    candidates.push({ en, es, answer, cloze, level });

    if (candidates.length >= LIMIT * 3) break; // grab extra so we can balance
  }

  if (candidates.length === 0) throw new Error("No candidates passed filters.");

  // Balance across levels so tuning has enough pool at each stage
  const buckets = { 1: [], 2: [], 3: [], 4: [] };
  for (const c of candidates) buckets[c.level].push(c);

  console.log("Candidates by level:", {
    l1: buckets[1].length,
    l2: buckets[2].length,
    l3: buckets[3].length,
    l4: buckets[4].length
  });

  // target distribution: lots of A2/B1, still plenty of B2/C1
  const targets = {
    1: Math.floor(LIMIT * 0.38),
    2: Math.floor(LIMIT * 0.32),
    3: Math.floor(LIMIT * 0.20),
    4: LIMIT
  };
  targets[4] = LIMIT - (targets[1] + targets[2] + targets[3]);

  function takeRandom(arr, n) {
    const a = [...arr];
    const out = [];
    while (out.length < n && a.length) {
      const ix = Math.floor(Math.random() * a.length);
      out.push(a[ix]);
      a.splice(ix, 1);
    }
    return out;
  }

  const selected = [
    ...takeRandom(buckets[1], Math.min(targets[1], buckets[1].length)),
    ...takeRandom(buckets[2], Math.min(targets[2], buckets[2].length)),
    ...takeRandom(buckets[3], Math.min(targets[3], buckets[3].length)),
    ...takeRandom(buckets[4], Math.min(targets[4], buckets[4].length))
  ];

  // If we fell short, top up with anything remaining (still filtered)
  if (selected.length < LIMIT) {
    const rest = shuffleArray(candidates).slice(0, LIMIT - selected.length);
    selected.push(...rest);
  }

  const finalRows = shuffleArray(selected).slice(0, LIMIT);

  console.log(`Inserting ~${finalRows.length} sentences…`);
  const inserted = insertBatch(finalRows);
  console.log(`Inserted: ${inserted}`);

  const total = db.prepare(`SELECT COUNT(*) AS c FROM sentences`).get().c;
  console.log("Total sentences now in DB:", total);

  // Quick sanity sample
  const sample = db.prepare(`
    SELECT level, cloze, answer, translation
    FROM sentences
    ORDER BY RANDOM()
    LIMIT 5
  `).all();

  console.log("\nSample cards:");
  for (const s of sample) {
    console.log(`\n[L${s.level}] ${s.cloze}`);
    console.log(`Ans: ${s.answer}`);
    console.log(`EN:  ${s.translation}`);
  }

  console.log("\nDone ✅");
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

main().catch((e) => {
  console.error("\nSEED FAILED ❌");
  console.error(e);
  process.exit(1);
});
