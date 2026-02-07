import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// DB file will be re-created automatically if you deleted it
const dbPath = path.join(__dirname, "cloze.db");
export const db = new Database(dbPath);

export function nowMs() {
  return Date.now();
}

/**
 * SM-2 scheduler
 * - quality 0–5
 * - returns updated { reps, ease, interval_days, due_at }
 */
export function sm2Update(existing, quality) {
  const q = Math.max(0, Math.min(5, quality));
  let reps = existing.reps ?? 0;
  let ease = existing.ease ?? 2.5;
  let interval = existing.interval_days ?? 0;

  if (q < 3) {
    reps = 0;
    interval = 1;
  } else {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 6;
    else interval = Math.round(interval * ease);

    // ease factor update
    ease = ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
    if (ease < 1.3) ease = 1.3;
    if (ease > 2.8) ease = 2.8;
  }

  const due_at = nowMs() + interval * 24 * 60 * 60 * 1000;
  return { reps, ease, interval_days: interval, due_at };
}

/* ---------------- Schema ---------------- */

function initSchema() {
  db.pragma("journal_mode = WAL");

  // Accounts
  db.prepare(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      country TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )
  `).run();

  // Sentences
  db.prepare(`
    CREATE TABLE IF NOT EXISTS sentences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lang TEXT NOT NULL,
      level INTEGER NOT NULL,
      text TEXT NOT NULL,
      cloze TEXT NOT NULL,
      answer TEXT NOT NULL,
      translation TEXT
    )
  `).run();

  // Per-user sentence review state
  db.prepare(`
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      sentence_id INTEGER NOT NULL,
      reps INTEGER NOT NULL DEFAULT 0,
      ease REAL NOT NULL DEFAULT 2.5,
      interval_days INTEGER NOT NULL DEFAULT 0,
      due_at INTEGER NOT NULL DEFAULT 0,
      last_quality INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(user_id, sentence_id)
    )
  `).run();

  // Attempts log (score)
  db.prepare(`
    CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      sentence_id INTEGER NOT NULL,
      mode TEXT NOT NULL,
      quality INTEGER NOT NULL,
      points INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )
  `).run();

  // Track which sentences have been served recently to reduce repeats
  db.prepare(`
    CREATE TABLE IF NOT EXISTS seen (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      sentence_id INTEGER NOT NULL,
      seen_at INTEGER NOT NULL
    )
  `).run();

  db.prepare(`CREATE INDEX IF NOT EXISTS idx_seen_user_time ON seen(user_id, seen_at DESC)`).run();
  db.prepare(`CREATE INDEX IF NOT EXISTS idx_reviews_user_due ON reviews(user_id, due_at)`).run();
  db.prepare(`CREATE INDEX IF NOT EXISTS idx_attempts_user_time ON attempts(user_id, created_at DESC)`).run();
  db.prepare(`CREATE INDEX IF NOT EXISTS idx_sentences_lang_level ON sentences(lang, level)`).run();
}

function seedIfEmpty() {
  const count = db.prepare(`SELECT COUNT(*) AS c FROM sentences`).get().c;
  if (count > 0) return;

  // Seed a clean starter set (not nonsense). You can expand later.
  const starter = [
    // Level 1 (A2-ish)
    ["I have a question at the gym.", "Tengo una ____ en el gimnasio.", "pregunta", "I have a question at the gym."],
    ["She drinks water every morning.", "Ella bebe ____ cada mañana.", "agua", "She drinks water every morning."],
    ["We study Spanish after work.", "Nosotros estudiamos ____ después del trabajo.", "español", "We study Spanish after work."],
    ["He goes to work by bus.", "Él va al trabajo en ____.", "autobús", "He goes to work by bus."],
    ["They buy bread at the bakery.", "Ellos compran ____ en la panadería.", "pan", "They buy bread at the bakery."],
    ["I need to pay the bill.", "Necesito pagar la ____.", "cuenta", "I need to pay the bill."],
    ["Can you help me today?", "¿Puedes ____ hoy?", "ayudarme", "Can you help me today?"],
    ["We live near the park.", "Vivimos cerca del ____.", "parque", "We live near the park."],
    ["She wants to learn faster.", "Ella quiere aprender más ____.", "rápido", "She wants to learn faster."],
    ["He always arrives early.", "Él siempre llega ____.", "temprano", "He always arrives early."],

    // Level 2 (B1-ish)
    ["I forgot my keys at home.", "Olvidé mis ____ en casa.", "llaves", "I forgot my keys at home."],
    ["She is looking for a better job.", "Ella busca un trabajo ____.", "mejor", "She is looking for a better job."],
    ["We decided to take a break.", "Decidimos tomar un ____.", "descanso", "We decided to take a break."],
    ["He turned off his phone during the meeting.", "Él apagó su ____ durante la reunión.", "teléfono", "He turned off his phone during the meeting."],
    ["They missed the train because of traffic.", "Perdieron el tren por el ____.", "tráfico", "They missed the train because of traffic."],
    ["I realized I made a mistake.", "Me di cuenta de que cometí un ____.", "error", "I realized I made a mistake."],

    // Level 3 (B2-ish)
    ["If I had more time, I would practice daily.", "Si tuviera más tiempo, practicaría a ____.", "diario", "If I had more time, I would practice daily."],
    ["She avoided answering the question directly.", "Ella evitó responder la pregunta de forma ____.", "directa", "She avoided answering the question directly."],
    ["We were surprised by how quickly it changed.", "Nos sorprendió lo ____ que cambió.", "rápido", "We were surprised by how quickly it changed."],

    // Level 4 (C1-ish)
    ["He insisted on doing it his own way.", "Él insistió en hacerlo a su ____.", "manera", "He insisted on doing it his own way."],
    ["They managed to solve the problem despite the pressure.", "Lograron resolver el problema a pesar de la ____.", "presión", "They managed to solve the problem despite the pressure."]
  ];

  const ins = db.prepare(`
    INSERT INTO sentences (lang, level, text, cloze, answer, translation)
    VALUES ('es', ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const [text, cloze, answer, translation] of starter) {
      // assign difficulty levels: first 10 are lvl1, next 6 lvl2, next 3 lvl3, last 2 lvl4
      // We'll map by heuristic: if starter index < 10 ->1, <16 ->2, <19 ->3 else 4
    }
  });

  // do proper mapping with loop index
  const tx2 = db.transaction(() => {
    starter.forEach((row, i) => {
      let level = 1;
      if (i >= 10 && i < 16) level = 2;
      else if (i >= 16 && i < 19) level = 3;
      else if (i >= 19) level = 4;

      const [text, cloze, answer, translation] = row;
      ins.run(level, text, cloze, answer, translation);
    });
  });

  tx2();
}

initSchema();
seedIfEmpty();
