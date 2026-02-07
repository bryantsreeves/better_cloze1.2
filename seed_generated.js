// server/seed_generated.js
import { db } from "./db.js";

/**
 * ✅ HARD RESET + STRICT SEMANTICS (NO NONSENSE)
 *
 * Fixes:
 * - "listen to a photo"  ❌
 * - "drink fruit"        ❌ (you EAT fruit; you DRINK water/coffee/tea)
 *
 * What this does:
 * 1) Deletes ALL previously generated cloze sentences (lang='es' and cloze contains "____")
 *    so old junk stops showing up.
 * 2) Reseeds thousands of NEW sentences with strict verb→object rules.
 *
 * Levels:
 * 1=A2, 2=B1, 3=B2, 4=C1, 5=C2
 *
 * NOTE: This file only seeds sentences. Your difficulty tuning stays in server/index.js
 * because it selects sentence levels based on user level.
 */

// ---------- SETTINGS ----------
const PER_LEVEL = 1400; // 1400 * 5 = 7000 sentences
const LANG = "es";

// ---------- UTIL ----------
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const chance = (p) => Math.random() < p;
const clean = (s) => s.replace(/\s+/g, " ").trim();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const uniqKey = (lang, level, cloze, answer) => `${lang}|${level}|${cloze}|${answer}`.toLowerCase();

// ---------- SUBJECTS ----------
const subjects = [
  { es: "Yo", en: "I", key: "yo" },
  { es: "Tú", en: "You", key: "tu" },
  { es: "Él", en: "He", key: "el" },
  { es: "Ella", en: "She", key: "ella" },
  { es: "Nosotros", en: "We", key: "nosotros" },
  { es: "Ellos", en: "They", key: "ellos" },
];

const places = [
  { es: "en casa", en: "at home" },
  { es: "en el trabajo", en: "at work" },
  { es: "en la escuela", en: "at school" },
  { es: "en el gimnasio", en: "at the gym" },
  { es: "en el supermercado", en: "at the supermarket" },
  { es: "en el parque", en: "in the park" },
  { es: "en el centro", en: "downtown" },
];

const times = [
  { es: "hoy", en: "today" },
  { es: "ahora", en: "right now" },
  { es: "esta mañana", en: "this morning" },
  { es: "esta tarde", en: "this afternoon" },
  { es: "esta noche", en: "tonight" },
  { es: "a menudo", en: "often" },
  { es: "a veces", en: "sometimes" },
  { es: "los fines de semana", en: "on weekends" },
];

const connectors = [
  { es: "porque", en: "because" },
  { es: "pero", en: "but" },
  { es: "aunque", en: "although" },
  { es: "así que", en: "so" },
];

const reasons = [
  { es: "estoy cansado", en: "I'm tired" },
  { es: "estoy ocupado", en: "I'm busy" },
  { es: "quiero mejorar", en: "I want to improve" },
  { es: "no tengo tiempo", en: "I don't have time" },
  { es: "me ayuda mucho", en: "it helps me a lot" },
];

// ---------- STRICT OBJECT POOLS (NO MIXING) ----------
const drinkables = [
  { es: "agua", en: "water" },
  { es: "café", en: "coffee" },
  { es: "té", en: "tea" },
];

const eatables = [
  { es: "pan", en: "bread" },
  { es: "arroz", en: "rice" },
  { es: "fruta", en: "fruit" },
  { es: "una ensalada", en: "a salad" },
  { es: "una cena", en: "a dinner" },
];

const readable = [
  { es: "un libro", en: "a book" },
  { es: "un artículo", en: "an article" },
  { es: "una historia", en: "a story" },
  { es: "un mensaje", en: "a message" },
  { es: "un correo", en: "an email" },
  { es: "una nota", en: "a note" },
];

const listenable = [
  { es: "música", en: "music" },
  { es: "una canción", en: "a song" },
  { es: "un podcast", en: "a podcast" },
  { es: "una entrevista", en: "an interview" },
];

const watchable = [
  { es: "una película", en: "a movie" },
  { es: "una serie", en: "a series" },
  { es: "un video", en: "a video" },
  { es: "una clase", en: "a class" },
];

const buyable = [
  { es: "comida", en: "food" },
  { es: "un regalo", en: "a gift" },
  { es: "una camiseta", en: "a t-shirt" },
  { es: "un boleto", en: "a ticket" },
];

const learnable = [
  { es: "español", en: "Spanish" },
  { es: "para el examen", en: "for the exam" },
  { es: "para mañana", en: "for tomorrow" },
  { es: "para la clase", en: "for class" },
];

const needable = [
  { es: "ayuda", en: "help" },
  { es: "más tiempo", en: "more time" },
  { es: "un descanso", en: "a break" },
  { es: "una solución", en: "a solution" },
];

const wantable = [
  { es: "descansar", en: "to rest" },
  { es: "salir", en: "to go out" },
  { es: "un café", en: "a coffee" },
  { es: "mejorar mi español", en: "to improve my Spanish" },
];

const haveable = [
  { es: "una pregunta", en: "a question" },
  { es: "una idea", en: "an idea" },
  { es: "un problema", en: "a problem" },
];

const doable = [
  { es: "ejercicio", en: "exercise" },
  { es: "la tarea", en: "homework" },
  { es: "un plan", en: "a plan" },
  { es: "una pausa", en: "a break" },
];

const sayable = [
  { es: "la verdad", en: "the truth" },
  { es: "algo importante", en: "something important" },
  { es: "lo mismo", en: "the same thing" },
];

// ---------- VERB PACK (CONJUGATIONS BY LEVEL; answer is ALWAYS one word) ----------
function verbPack({
  baseEn,
  objPool,
  present,
  past,
  subj,
  cond,
  en3sPresent,
  enPast,
}) {
  return {
    baseEn,
    objPool,
    formsForLevel(level) {
      if (level <= 2) return { mood: "present", forms: present };
      if (level === 3) return { mood: "past", forms: past };
      if (level === 4) return { mood: "subj", forms: subj };
      return { mood: "cond", forms: cond };
    },
    enVerb(subjectEn, mood) {
      const third = subjectEn === "He" || subjectEn === "She";
      if (mood === "present") return third ? en3sPresent : baseEn;
      if (mood === "past") return enPast; // already correct
      if (mood === "subj") return baseEn; // used in trigger templates
      return third ? `would ${baseEn}` : `would ${baseEn}`;
    },
  };
}

const verbs = [
  // drink -> drinkables only
  verbPack({
    baseEn: "drink",
    objPool: drinkables,
    present: { yo: "bebo", tu: "bebes", el: "bebe", ella: "bebe", nosotros: "bebemos", ellos: "beben" },
    past: { yo: "bebí", tu: "bebiste", el: "bebió", ella: "bebió", nosotros: "bebimos", ellos: "bebieron" },
    subj: { yo: "beba", tu: "bebas", el: "beba", ella: "beba", nosotros: "bebamos", ellos: "beban" },
    cond: { yo: "bebería", tu: "beberías", el: "bebería", ella: "bebería", nosotros: "beberíamos", ellos: "beberían" },
    en3sPresent: "drinks",
    enPast: "drank",
  }),
  // eat -> eatables only (fruit belongs here)
  verbPack({
    baseEn: "eat",
    objPool: eatables,
    present: { yo: "como", tu: "comes", el: "come", ella: "come", nosotros: "comemos", ellos: "comen" },
    past: { yo: "comí", tu: "comiste", el: "comió", ella: "comió", nosotros: "comimos", ellos: "comieron" },
    subj: { yo: "coma", tu: "comas", el: "coma", ella: "coma", nosotros: "comamos", ellos: "coman" },
    cond: { yo: "comería", tu: "comerías", el: "comería", ella: "comería", nosotros: "comeríamos", ellos: "comerían" },
    en3sPresent: "eats",
    enPast: "ate",
  }),
  // read -> readable only
  verbPack({
    baseEn: "read",
    objPool: readable,
    present: { yo: "leo", tu: "lees", el: "lee", ella: "lee", nosotros: "leemos", ellos: "leen" },
    past: { yo: "leí", tu: "leíste", el: "leyó", ella: "leyó", nosotros: "leímos", ellos: "leyeron" },
    subj: { yo: "lea", tu: "leas", el: "lea", ella: "lea", nosotros: "leamos", ellos: "lean" },
    cond: { yo: "leer\u00eda", tu: "leer\u00edas", el: "leer\u00eda", ella: "leer\u00eda", nosotros: "leer\u00edamos", ellos: "leer\u00edan" },
    en3sPresent: "reads",
    enPast: "read",
  }),
  // write -> readable only (message/email/note/etc)
  verbPack({
    baseEn: "write",
    objPool: readable,
    present: { yo: "escribo", tu: "escribes", el: "escribe", ella: "escribe", nosotros: "escribimos", ellos: "escriben" },
    past: { yo: "escribí", tu: "escribiste", el: "escribió", ella: "escribió", nosotros: "escribimos", ellos: "escribieron" },
    subj: { yo: "escriba", tu: "escribas", el: "escriba", ella: "escriba", nosotros: "escribamos", ellos: "escriban" },
    cond: { yo: "escribir\u00eda", tu: "escribir\u00edas", el: "escribir\u00eda", ella: "escribir\u00eda", nosotros: "escribir\u00edamos", ellos: "escribir\u00edan" },
    en3sPresent: "writes",
    enPast: "wrote",
  }),
  // listen to -> listenable only (NEVER photos)
  verbPack({
    baseEn: "listen to",
    objPool: listenable,
    present: { yo: "escucho", tu: "escuchas", el: "escucha", ella: "escucha", nosotros: "escuchamos", ellos: "escuchan" },
    past: { yo: "escuché", tu: "escuchaste", el: "escuchó", ella: "escuchó", nosotros: "escuchamos", ellos: "escucharon" },
    subj: { yo: "escuche", tu: "escuches", el: "escuche", ella: "escuche", nosotros: "escuchemos", ellos: "escuchen" },
    cond: { yo: "escuchar\u00eda", tu: "escuchar\u00edas", el: "escuchar\u00eda", ella: "escuchar\u00eda", nosotros: "escuchar\u00edamos", ellos: "escuchar\u00edan" },
    en3sPresent: "listens to",
    enPast: "listened to",
  }),
  // watch -> watchable only
  verbPack({
    baseEn: "watch",
    objPool: watchable,
    present: { yo: "miro", tu: "miras", el: "mira", ella: "mira", nosotros: "miramos", ellos: "miran" },
    past: { yo: "miré", tu: "miraste", el: "miró", ella: "miró", nosotros: "miramos", ellos: "miraron" },
    subj: { yo: "mire", tu: "mires", el: "mire", ella: "mire", nosotros: "miremos", ellos: "miren" },
    cond: { yo: "mirar\u00eda", tu: "mirar\u00edas", el: "mirar\u00eda", ella: "mirar\u00eda", nosotros: "mirar\u00edamos", ellos: "mirar\u00edan" },
    en3sPresent: "watches",
    enPast: "watched",
  }),
  // buy -> buyable only
  verbPack({
    baseEn: "buy",
    objPool: buyable,
    present: { yo: "compro", tu: "compras", el: "compra", ella: "compra", nosotros: "compramos", ellos: "compran" },
    past: { yo: "compré", tu: "compraste", el: "compró", ella: "compró", nosotros: "compramos", ellos: "compraron" },
    subj: { yo: "compre", tu: "compres", el: "compre", ella: "compre", nosotros: "compremos", ellos: "compren" },
    cond: { yo: "comprar\u00eda", tu: "comprar\u00edas", el: "comprar\u00eda", ella: "comprar\u00eda", nosotros: "comprar\u00edamos", ellos: "comprar\u00edan" },
    en3sPresent: "buys",
    enPast: "bought",
  }),
  // study/practice -> learnable only
  verbPack({
    baseEn: "study",
    objPool: learnable,
    present: { yo: "estudio", tu: "estudias", el: "estudia", ella: "estudia", nosotros: "estudiamos", ellos: "estudian" },
    past: { yo: "estudié", tu: "estudiaste", el: "estudió", ella: "estudió", nosotros: "estudiamos", ellos: "estudiaron" },
    subj: { yo: "estudie", tu: "estudies", el: "estudie", ella: "estudie", nosotros: "estudiemos", ellos: "estudien" },
    cond: { yo: "estudiar\u00eda", tu: "estudiar\u00edas", el: "estudiar\u00eda", ella: "estudiar\u00eda", nosotros: "estudiar\u00edamos", ellos: "estudiar\u00edan" },
    en3sPresent: "studies",
    enPast: "studied",
  }),
  verbPack({
    baseEn: "practice",
    objPool: learnable,
    present: { yo: "practico", tu: "practicas", el: "practica", ella: "practica", nosotros: "practicamos", ellos: "practican" },
    past: { yo: "practiqué", tu: "practicaste", el: "practicó", ella: "practicó", nosotros: "practicamos", ellos: "practicaron" },
    subj: { yo: "practique", tu: "practiques", el: "practique", ella: "practique", nosotros: "practiquemos", ellos: "practiquen" },
    cond: { yo: "practicar\u00eda", tu: "practicar\u00edas", el: "practicar\u00eda", ella: "practicar\u00eda", nosotros: "practicar\u00edamos", ellos: "practicar\u00edan" },
    en3sPresent: "practices",
    enPast: "practiced",
  }),
  // need/want/have/do/say (safe)
  verbPack({
    baseEn: "need",
    objPool: needable,
    present: { yo: "necesito", tu: "necesitas", el: "necesita", ella: "necesita", nosotros: "necesitamos", ellos: "necesitan" },
    past: { yo: "necesité", tu: "necesitaste", el: "necesitó", ella: "necesitó", nosotros: "necesitamos", ellos: "necesitaron" },
    subj: { yo: "necesite", tu: "necesites", el: "necesite", ella: "necesite", nosotros: "necesitemos", ellos: "necesiten" },
    cond: { yo: "necesitar\u00eda", tu: "necesitar\u00edas", el: "necesitar\u00eda", ella: "necesitar\u00eda", nosotros: "necesitar\u00edamos", ellos: "necesitar\u00edan" },
    en3sPresent: "needs",
    enPast: "needed",
  }),
  verbPack({
    baseEn: "want",
    objPool: wantable,
    present: { yo: "quiero", tu: "quieres", el: "quiere", ella: "quiere", nosotros: "queremos", ellos: "quieren" },
    past: { yo: "quise", tu: "quisiste", el: "quiso", ella: "quiso", nosotros: "quisimos", ellos: "quisieron" },
    subj: { yo: "quiera", tu: "quieras", el: "quiera", ella: "quiera", nosotros: "queramos", ellos: "quieran" },
    cond: { yo: "querr\u00eda", tu: "querr\u00edas", el: "querr\u00eda", ella: "querr\u00eda", nosotros: "querr\u00edamos", ellos: "querr\u00edan" },
    en3sPresent: "wants",
    enPast: "wanted",
  }),
  verbPack({
    baseEn: "have",
    objPool: haveable,
    present: { yo: "tengo", tu: "tienes", el: "tiene", ella: "tiene", nosotros: "tenemos", ellos: "tienen" },
    past: { yo: "tuve", tu: "tuviste", el: "tuvo", ella: "tuvo", nosotros: "tuvimos", ellos: "tuvieron" },
    subj: { yo: "tenga", tu: "tengas", el: "tenga", ella: "tenga", nosotros: "tengamos", ellos: "tengan" },
    cond: { yo: "tendr\u00eda", tu: "tendr\u00edas", el: "tendr\u00eda", ella: "tendr\u00eda", nosotros: "tendr\u00edamos", ellos: "tendr\u00edan" },
    en3sPresent: "has",
    enPast: "had",
  }),
  verbPack({
    baseEn: "do",
    objPool: doable,
    present: { yo: "hago", tu: "haces", el: "hace", ella: "hace", nosotros: "hacemos", ellos: "hacen" },
    past: { yo: "hice", tu: "hiciste", el: "hizo", ella: "hizo", nosotros: "hicimos", ellos: "hicieron" },
    subj: { yo: "haga", tu: "hagas", el: "haga", ella: "haga", nosotros: "hagamos", ellos: "hagan" },
    cond: { yo: "har\u00eda", tu: "har\u00edas", el: "har\u00eda", ella: "har\u00eda", nosotros: "har\u00edamos", ellos: "har\u00edan" },
    en3sPresent: "does",
    enPast: "did",
  }),
  verbPack({
    baseEn: "say",
    objPool: sayable,
    present: { yo: "digo", tu: "dices", el: "dice", ella: "dice", nosotros: "decimos", ellos: "dicen" },
    past: { yo: "dije", tu: "dijiste", el: "dijo", ella: "dijo", nosotros: "dijimos", ellos: "dijeron" },
    subj: { yo: "diga", tu: "digas", el: "diga", ella: "diga", nosotros: "digamos", ellos: "digan" },
    cond: { yo: "dir\u00eda", tu: "dir\u00edas", el: "dir\u00eda", ella: "dir\u00eda", nosotros: "dir\u00edamos", ellos: "dir\u00edan" },
    en3sPresent: "says",
    enPast: "said",
  }),
];

// ---------- TEMPLATE BUILDERS ----------
function baseBits(level) {
  const pl = level >= 2 && chance(0.65) ? pick(places) : null;
  const t = level >= 2 && chance(0.6) ? pick(times) : null;
  return { pl, t };
}

function buildL1(subj, v) {
  const { mood, forms } = v.formsForLevel(1);
  const answer = forms[subj.key];
  const obj = pick(v.objPool);
  const { pl } = baseBits(1);

  const cloze = clean(`${subj.es} ____ ${obj.es} ${pl ? pl.es : ""}.`);
  const text = clean(`${subj.es} ${answer} ${obj.es} ${pl ? pl.es : ""}.`);

  const enVerb = v.enVerb(subj.en, mood);
  const translation = clean(`${subj.en} ${enVerb} ${obj.en} ${pl ? pl.en : ""}.`);

  return { level: 1, text: cap(text), cloze: cap(cloze), answer, translation: cap(translation) };
}

function buildL2(subj, v) {
  const { mood, forms } = v.formsForLevel(2);
  const answer = forms[subj.key];
  const obj = pick(v.objPool);
  const { pl, t } = baseBits(2);

  const cloze = clean(`${subj.es} ____ ${obj.es} ${pl ? pl.es : ""} ${t ? t.es : ""}.`);
  const text = clean(`${subj.es} ${answer} ${obj.es} ${pl ? pl.es : ""} ${t ? t.es : ""}.`);

  const enVerb = v.enVerb(subj.en, mood);
  const translation = clean(`${subj.en} ${enVerb} ${obj.en} ${pl ? pl.en : ""} ${t ? t.en : ""}.`);

  return { level: 2, text: cap(text), cloze: cap(cloze), answer, translation: cap(translation) };
}

function buildL3(subj, v) {
  const { mood, forms } = v.formsForLevel(3); // past
  const answer = forms[subj.key];
  const obj = pick(v.objPool);
  const { pl, t } = baseBits(3);
  const conn = pick(connectors);
  const reason = pick(reasons);
  const negate = chance(0.18);

  const esVerb = negate ? `no ____` : `____`;
  const fullVerb = negate ? `no ${answer}` : `${answer}`;

  const cloze = clean(`${subj.es} ${esVerb} ${obj.es} ${pl ? pl.es : ""} ${t ? t.es : ""} ${conn.es} ${reason.es}.`);
  const text = clean(`${subj.es} ${fullVerb} ${obj.es} ${pl ? pl.es : ""} ${t ? t.es : ""} ${conn.es} ${reason.es}.`);

  const enVerb = negate ? `did not ${v.baseEn}` : v.enVerb(subj.en, mood);
  const translation = clean(`${subj.en} ${enVerb} ${obj.en} ${pl ? pl.en : ""} ${t ? t.en : ""} ${conn.en} ${reason.en}.`);

  return { level: 3, text: cap(text), cloze: cap(cloze), answer, translation: cap(translation) };
}

function buildL4(_subj, v) {
  // Subjunctive trigger + different clause subject
  const { mood, forms } = v.formsForLevel(4); // subj
  const triggers = [
    { es: "Espero que", en: "I hope that" },
    { es: "Es importante que", en: "It's important that" },
    { es: "Me alegra que", en: "I'm glad that" },
  ];
  const clauseSubj = pick([
    { es: "tú", en: "you", key: "tu" },
    { es: "él", en: "he", key: "el" },
    { es: "ella", en: "she", key: "ella" },
    { es: "ellos", en: "they", key: "ellos" },
  ]);

  const answer = forms[clauseSubj.key];
  const obj = pick(v.objPool);
  const { pl, t } = baseBits(4);
  const trig = pick(triggers);

  const cloze = clean(`${trig.es} que ${clauseSubj.es} ____ ${obj.es} ${pl ? pl.es : ""} ${t ? t.es : ""}.`);
  const text = clean(`${trig.es} que ${clauseSubj.es} ${answer} ${obj.es} ${pl ? pl.es : ""} ${t ? t.es : ""}.`);

  const translation = clean(`${trig.en} ${clauseSubj.en} ${v.baseEn} ${obj.en} ${pl ? pl.en : ""} ${t ? t.en : ""}.`);

  return { level: 4, text: cap(text), cloze: cap(cloze), answer, translation: cap(translation) };
}

function buildL5(subj, v) {
  const { mood, forms } = v.formsForLevel(5); // conditional
  const answer = forms[subj.key];
  const obj = pick(v.objPool);
  const { pl, t } = baseBits(5);

  const clauses = [
    { es: "Si tuviera más tiempo", en: "If I had more time" },
    { es: "Si no estuviera tan cansado", en: "If I weren't so tired" },
    { es: "Si fuera más fácil", en: "If it were easier" },
  ];
  const c = pick(clauses);

  const cloze = clean(`${c.es}, ${subj.es.toLowerCase()} ____ ${obj.es} ${pl ? pl.es : ""} ${t ? t.es : ""}.`);
  const text = clean(`${c.es}, ${subj.es.toLowerCase()} ${answer} ${obj.es} ${pl ? pl.es : ""} ${t ? t.es : ""}.`);

  const translation = clean(`${c.en}, ${subj.en.toLowerCase()} would ${v.baseEn} ${obj.en} ${pl ? pl.en : ""} ${t ? t.en : ""}.`);

  return { level: 5, text: cap(text), cloze: cap(cloze), answer, translation: cap(translation) };
}

// ---------- SCHEMA CHECK ----------
function ensureSchema() {
  const cols = db.prepare(`PRAGMA table_info(sentences)`).all();
  const need = ["lang", "level", "text", "cloze", "answer", "translation"];
  const have = new Set(cols.map((c) => c.name));
  for (const n of need) {
    if (!have.has(n)) {
      console.log(`❌ sentences table missing column: ${n}. Fix db.js schema first.`);
      process.exit(1);
    }
  }
}

// ---------- HARD DELETE: remove ALL previously-generated cloze sentences ----------
function wipeGeneratedClozeSentences() {
  const info = db
    .prepare(`DELETE FROM sentences WHERE lang = ? AND cloze LIKE '%____%'`)
    .run(LANG);
  console.log(`🧨 Wiped ${info.changes} generated cloze sentences (lang='${LANG}', cloze contains ____).`);
}

// ---------- SEED ----------
function seed() {
  ensureSchema();
  wipeGeneratedClozeSentences();

  const insert = db.prepare(`
    INSERT INTO sentences (lang, level, text, cloze, answer, translation)
    VALUES (@lang, @level, @text, @cloze, @answer, @translation)
  `);

  const existing = new Set(
    db
      .prepare(`SELECT lang, level, cloze, answer FROM sentences WHERE lang=?`)
      .all(LANG)
      .map((r) => uniqKey(r.lang, r.level, r.cloze, r.answer))
  );

  const target = PER_LEVEL * 5;
  let added = 0;
  let guard = 0;

  while (added < target && guard < target * 40) {
    guard++;

    const level = pick([1, 2, 3, 4, 5]);
    const subj = pick(subjects);
    const v = pick(verbs);

    let s;
    if (level === 1) s = buildL1(subj, v);
    else if (level === 2) s = buildL2(subj, v);
    else if (level === 3) s = buildL3(subj, v);
    else if (level === 4) s = buildL4(subj, v);
    else s = buildL5(subj, v);

    const row = { lang: LANG, ...s };
    const key = uniqKey(row.lang, row.level, row.cloze, row.answer);
    if (existing.has(key)) continue;

    insert.run(row);
    existing.add(key);
    added++;
  }

  const counts = db
    .prepare(
      `
    SELECT level, COUNT(*) AS c
    FROM sentences
    WHERE lang=?
    GROUP BY level
    ORDER BY level
  `
    )
    .all(LANG);

  const total = db.prepare(`SELECT COUNT(*) AS c FROM sentences WHERE lang=?`).get(LANG).c;

  console.log("✅ Seed complete.");
  console.log("Total Spanish sentences:", total);
  console.log("By level:", counts.map((r) => `L${r.level}:${r.c}`).join(" | "));
}

seed();

