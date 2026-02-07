import { db } from "./db.js";

/**
 * Seed: 12,000 curated cloze sentences (Spanish + English)
 * FIXED ENGLISH GRAMMAR:
 * - Correct English conjugation by subject (he/she -> has/eats/goes)
 * - Correct negatives: don't/doesn't + base verb
 * - Correct past negatives: didn't + base verb
 *
 * Levels 1–4 smooth ramp:
 *  L1: short present, common verbs
 *  L2: slightly longer + frequency + “ir a …” + “tener que …”
 *  L3: simple preterite past
 *  L4: longer clauses/connectors (still approachable)
 *
 * We blank ONE Spanish token (usually the verb form) as the answer.
 */

function rand(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
function chance(p) {
  return Math.random() < p;
}
function clean(s) {
  return s.replace(/\s+/g, " ").trim();
}
function uniqPush(seen, rows, row) {
  const key = `${row.level}|${row.cloze}|${row.answer}|${row.translation}`;
  if (seen.has(key)) return false;
  seen.add(key);
  rows.push(row);
  return true;
}
function clozeReplaceOnce(text, token) {
  const needle = ` ${token} `;
  if (text.includes(needle)) return text.replace(needle, " ___ ");
  return text.replace(token, "___");
}

/** -------------------------
 * ENGLISH GRAMMAR HELPERS
 * -------------------------
 * We generate English as a full natural sentence, but we still need:
 * - present conjugation (he/she -> has/eats/goes)
 * - correct negatives (don't/doesn't)
 * - past negative (didn't + base)
 */

function is3rdSingular(enSubject) {
  // Our subjects are: I, You, He, She, We, They
  return enSubject === "He" || enSubject === "She";
}

function present3rdSingular(base) {
  // Minimal but solid rules for our verb set.
  // For anything tricky, handle exceptions.
  const exceptions = {
    have: "has",
    do: "does",
    go: "goes"
  };
  if (exceptions[base]) return exceptions[base];

  // verbs ending in: s, x, z, ch, sh => +es
  if (/(s|x|z|ch|sh)$/i.test(base)) return base + "es";
  // consonant + y => y -> ies
  if (/[bcdfghjklmnpqrstvwxyz]y$/i.test(base)) return base.slice(0, -1) + "ies";
  // default +s
  return base + "s";
}

function conjugatePresent(enSubject, baseVerb) {
  if (is3rdSingular(enSubject)) return present3rdSingular(baseVerb);
  return baseVerb;
}

function presentNegative(enSubject, baseVerb) {
  // I/You/We/They don't + base; He/She doesn't + base
  const aux = is3rdSingular(enSubject) ? "doesn't" : "don't";
  return `${aux} ${baseVerb}`;
}

function pastNegative(baseVerb) {
  return `didn't ${baseVerb}`;
}

// wipe existing
db.exec(`
  DELETE FROM attempts;
  DELETE FROM reviews;
  DELETE FROM sentences;
  DELETE FROM users;
`);
db.prepare(`INSERT OR IGNORE INTO users (name) VALUES (?)`).run("Bryant");

const insertSentence = db.prepare(`
  INSERT INTO sentences (lang, level, text, cloze, answer, translation)
  VALUES (@lang, @level, @text, @cloze, @answer, @translation)
`);

const subjects = [
  { es: "Yo", en: "I", p: "yo" },
  { es: "Tú", en: "You", p: "tu" },
  { es: "Él", en: "He", p: "el" },
  { es: "Ella", en: "She", p: "ella" },
  { es: "Nosotros", en: "We", p: "nosotros" },
  { es: "Ellos", en: "They", p: "ellos" }
];

const timeNow = [
  { es: "hoy", en: "today" },
  { es: "mañana", en: "tomorrow" },
  { es: "esta noche", en: "tonight" },
  { es: "ahora", en: "right now" },
  { es: "por la mañana", en: "in the morning" },
  { es: "por la tarde", en: "in the afternoon" }
];

const pastTime = [
  { es: "ayer", en: "yesterday" },
  { es: "anoche", en: "last night" },
  { es: "la semana pasada", en: "last week" },
  { es: "hace poco", en: "recently" }
];

const freq = [
  { es: "siempre", en: "always" },
  { es: "normalmente", en: "usually" },
  { es: "a veces", en: "sometimes" },
  { es: "casi nunca", en: "almost never" }
];

const places = [
  { es: "en casa", en: "at home" },
  { es: "en el trabajo", en: "at work" },
  { es: "en la escuela", en: "at school" },
  { es: "en el gimnasio", en: "at the gym" },
  { es: "en la tienda", en: "in the store" },
  { es: "en el centro", en: "downtown" }
];

const connectors = [
  { es: "porque", en: "because" },
  { es: "pero", en: "but" },
  { es: "y", en: "and" },
  { es: "aunque", en: "although" }
];

// Present tense verbs (L1/L2) with compatible objects
// IMPORTANT: include English base verb for conjugation helper (enBase)
const present = [
  {
    level: 1, base: "comer", enBase: "eat",
    forms: { yo: "como", tu: "comes", el: "come", ella: "come", nosotros: "comemos", ellos: "comen" },
    objs: [
      { es: "pizza", en: "pizza" }, { es: "tacos", en: "tacos" }, { es: "pollo", en: "chicken" },
      { es: "arroz", en: "rice" }, { es: "ensalada", en: "salad" }, { es: "desayuno", en: "breakfast" }
    ]
  },
  {
    level: 1, base: "beber", enBase: "drink",
    forms: { yo: "bebo", tu: "bebes", el: "bebe", ella: "bebe", nosotros: "bebemos", ellos: "beben" },
    objs: [
      { es: "water", en: "water", _fix: true }, // we will replace Spanish below to "agua"
      { es: "coffee", en: "coffee", _fix: true }, // replaced to "café"
      { es: "tea", en: "tea", _fix: true }, // replaced to "té"
      { es: "juice", en: "juice", _fix: true } // replaced to "jugo"
    ],
    // We'll correct Spanish objects right after definition
  },
  {
    level: 1, base: "leer", enBase: "read",
    forms: { yo: "leo", tu: "lees", el: "lee", ella: "lee", nosotros: "leemos", ellos: "leen" },
    objs: [
      { es: "un libro", en: "a book" }, { es: "un mensaje", en: "a message" }, { es: "las noticias", en: "the news" },
      { es: "un artículo", en: "an article" }
    ]
  },
  {
    level: 1, base: "ver", enBase: "watch",
    forms: { yo: "veo", tu: "ves", el: "ve", ella: "ve", nosotros: "vemos", ellos: "ven" },
    objs: [
      { es: "una película", en: "a movie" }, { es: "una serie", en: "a series" }, { es: "un video", en: "a video" }
    ]
  },
  {
    level: 1, base: "tener", enBase: "have",
    forms: { yo: "tengo", tu: "tienes", el: "tiene", ella: "tiene", nosotros: "tenemos", ellos: "tienen" },
    objs: [
      { es: "tiempo", en: "time" }, { es: "hambre", en: "hunger" }, { es: "sueño", en: "sleepiness" },
      { es: "una pregunta", en: "a question" }
    ]
  },
  {
    level: 1, base: "ir", enBase: "go",
    forms: { yo: "voy", tu: "vas", el: "va", ella: "va", nosotros: "vamos", ellos: "van" },
    objs: [
      { es: "al trabajo", en: "to work" }, { es: "a casa", en: "home" }, { es: "al gimnasio", en: "to the gym" },
      { es: "a la tienda", en: "to the store" }
    ],
    special: "ir"
  },

  // L2 — slightly richer verbs
  {
    level: 2, base: "comprar", enBase: "buy",
    forms: { yo: "compro", tu: "compras", el: "compra", ella: "compra", nosotros: "compramos", ellos: "compran" },
    objs: [
      { es: "comida", en: "food" }, { es: "ropa", en: "clothes" }, { es: "un regalo", en: "a gift" },
      { es: "un café", en: "a coffee" }
    ]
  },
  {
    level: 2, base: "necesitar", enBase: "need",
    forms: { yo: "necesito", tu: "necesitas", el: "necesita", ella: "necesita", nosotros: "necesitamos", ellos: "necesitan" },
    objs: [
      { es: "ayuda", en: "help" }, { es: "tiempo", en: "time" }, { es: "descansar", en: "to rest" },
      { es: "agua", en: "water" }
    ]
  },
  {
    level: 2, base: "usar", enBase: "use",
    forms: { yo: "uso", tu: "usas", el: "usa", ella: "usa", nosotros: "usamos", ellos: "usan" },
    objs: [
      { es: "mi teléfono", en: "my phone" }, { es: "la app", en: "the app" }, { es: "el mapa", en: "the map" }
    ]
  }
];

// Fix Spanish objects for beber (so we don't seed bad Spanish)
const beber = present.find(v => v.base === "beber");
if (beber) {
  beber.objs = [
    { es: "agua", en: "water" },
    { es: "café", en: "coffee" },
    { es: "té", en: "tea" },
    { es: "jugo", en: "juice" },
  ];
}

// L2 special patterns: "ir a" (near future) and "tener que"
const nearFuture = [
  {
    level: 2, forms: { yo: "voy", tu: "vas", el: "va", ella: "va", nosotros: "vamos", ellos: "van" }, // blank this
    enAux: "am going to", // we will conjugate be: I am / You are / He is / She is / We are / They are
    infs: [
      { es: "comer", en: "eat" },
      { es: "estudiar", en: "study" },
      { es: "trabajar", en: "work" },
      { es: "ir al gimnasio", en: "go to the gym" },
      { es: "ver una película", en: "watch a movie" }
    ]
  }
];

function beConjugation(enSubject) {
  if (enSubject === "I") return "am";
  if (enSubject === "You") return "are";
  if (enSubject === "He") return "is";
  if (enSubject === "She") return "is";
  if (enSubject === "We") return "are";
  return "are"; // They
}

const haveTo = [
  {
    level: 2, forms: { yo: "tengo", tu: "tienes", el: "tiene", ella: "tiene", nosotros: "tenemos", ellos: "tienen" }, // blank this
    enPhrase: "have to", // conjugate have->has for he/she
    infs: [
      { es: "trabajar", en: "work" },
      { es: "estudiar", en: "study" },
      { es: "salir", en: "leave" },
      { es: "hacer ejercicio", en: "exercise" },
      { es: "comprar comida", en: "buy food" }
    ]
  }
];

// L3 past (pretérito) — simple & common
// English here is past simple verb ("ate", "went", "saw", "bought") for positives,
// and "didn't + base" for negatives.
const past = [
  {
    level: 3, base: "comer", enPast: "ate", enBase: "eat",
    forms: { yo: "comí", tu: "comiste", el: "comió", ella: "comió", nosotros: "comimos", ellos: "comieron" },
    objs: [
      { es: "pizza", en: "pizza" }, { es: "tacos", en: "tacos" }, { es: "pollo", en: "chicken" }
    ]
  },
  {
    level: 3, base: "ir", enPast: "went", enBase: "go",
    forms: { yo: "fui", tu: "fuiste", el: "fue", ella: "fue", nosotros: "fuimos", ellos: "fueron" },
    objs: [
      { es: "al trabajo", en: "to work" }, { es: "a casa", en: "home" }, { es: "al gimnasio", en: "to the gym" }
    ],
    special: "ir"
  },
  {
    level: 3, base: "ver", enPast: "saw", enBase: "see",
    forms: { yo: "vi", tu: "viste", el: "vio", ella: "vio", nosotros: "vimos", ellos: "vieron" },
    objs: [
      { es: "una película", en: "a movie" }, { es: "un video", en: "a video" }, { es: "a mis amigos", en: "my friends" }
    ]
  },
  {
    level: 3, base: "comprar", enPast: "bought", enBase: "buy",
    forms: { yo: "compré", tu: "compraste", el: "compró", ella: "compró", nosotros: "compramos", ellos: "compraron" },
    objs: [
      { es: "comida", en: "food" }, { es: "un regalo", en: "a gift" }, { es: "ropa", en: "clothes" }
    ]
  }
];

// L4: longer, clause-y but still approachable
const level4Verbs = [
  {
    level: 4, base: "pensar", enBase: "think",
    forms: { yo: "pienso", tu: "piensas", el: "piensa", ella: "piensa", nosotros: "pensamos", ellos: "piensan" },
    objs: [
      { es: "que es una buena idea", en: "that it’s a good idea" },
      { es: "que necesito practicar más", en: "that I need to practice more" },
      { es: "que hoy va a ser un buen día", en: "that today will be a good day" }
    ]
  },
  {
    level: 4, base: "decidir", enBase: "decide",
    forms: { yo: "decido", tu: "decides", el: "decide", ella: "decide", nosotros: "decidimos", ellos: "deciden" },
    objs: [
      { es: "quedarme en casa", en: "to stay home" },
      { es: "salir temprano", en: "to leave early" },
      { es: "ir al gimnasio", en: "to go to the gym" }
    ],
    special: "inf"
  }
];

function buildRow(level, esText, verbToken, enText) {
  const text = clean(esText);
  const translation = clean(enText);
  const cloze = clozeReplaceOnce(text, verbToken);
  return {
    lang: "es",
    level,
    text,
    cloze,
    answer: verbToken,
    translation
  };
}

function addLevel1(rows, seen) {
  const TARGET = 4500;

  while (rows.filter(r => r.level === 1).length < TARGET) {
    const s = rand(subjects);
    const v = rand(present.filter(x => x.level === 1));
    const esVerb = v.forms[s.p];
    const enVerb = conjugatePresent(s.en, v.enBase);

    const obj = rand(v.objs);
    const t = rand(timeNow);
    const p = rand(places);

    const useTime = chance(0.45);
    const usePlace = chance(0.35);
    const neg = chance(0.12);

    let es = "";
    let en = "";

    if (v.special === "ir") {
      const dest = obj;
      es = `${s.es} ${neg ? "no " : ""}${esVerb} ${dest.es}${useTime ? " " + t.es : ""}.`;

      if (neg) {
        // don't/doesn't + go
        en = `${s.en} ${presentNegative(s.en, v.enBase)} ${dest.en}${useTime ? " " + t.en : ""}.`;
      } else {
        en = `${s.en} ${enVerb} ${dest.en}${useTime ? " " + t.en : ""}.`;
      }
    } else {
      es = `${s.es} ${neg ? "no " : ""}${esVerb} ${obj.es}${usePlace ? " " + p.es : ""}${useTime ? " " + t.es : ""}.`;

      if (neg) {
        en = `${s.en} ${presentNegative(s.en, v.enBase)} ${obj.en}${usePlace ? " " + p.en : ""}${useTime ? " " + t.en : ""}.`;
      } else {
        en = `${s.en} ${enVerb} ${obj.en}${usePlace ? " " + p.en : ""}${useTime ? " " + t.en : ""}.`;
      }
    }

    uniqPush(seen, rows, buildRow(1, es, esVerb, en));
  }
}

function addLevel2(rows, seen) {
  const TARGET = 3500;

  while (rows.filter(r => r.level === 2).length < TARGET) {
    const s = rand(subjects);
    const roll = Math.random();

    if (roll < 0.55) {
      // normal L2 present verbs
      const v = rand(present.filter(x => x.level === 2));
      const esVerb = v.forms[s.p];
      const enVerb = conjugatePresent(s.en, v.enBase);

      const obj = rand(v.objs);
      const t = rand(timeNow);
      const f = rand(freq);
      const p = rand(places);

      const useFreq = chance(0.35);
      const useTime = chance(0.40);
      const usePlace = chance(0.35);
      const neg = chance(0.14);

      const es = `${s.es}${useFreq ? " " + f.es : ""} ${neg ? "no " : ""}${esVerb} ${obj.es}${usePlace ? " " + p.es : ""}${useTime ? " " + t.es : ""}.`;

      let en = "";
      if (neg) {
        en = `${s.en}${useFreq ? " " + f.en : ""} ${presentNegative(s.en, v.enBase)} ${obj.en}${usePlace ? " " + p.en : ""}${useTime ? " " + t.en : ""}.`;
      } else {
        en = `${s.en}${useFreq ? " " + f.en : ""} ${enVerb} ${obj.en}${usePlace ? " " + p.en : ""}${useTime ? " " + t.en : ""}.`;
      }

      uniqPush(seen, rows, buildRow(2, es, esVerb, en));
    } else if (roll < 0.78) {
      // near future: (voy/vas/va...) a + infinitive
      const v = rand(nearFuture);
      const esAux = v.forms[s.p];
      const inf = rand(v.infs);
      const t = rand(timeNow);
      const useTime = chance(0.55);
      const neg = chance(0.12);

      const es = `${s.es} ${neg ? "no " : ""}${esAux} a ${inf.es}${useTime ? " " + t.es : ""}.`;

      // English: I am going to / You are going to / He is going to...
      const be = beConjugation(s.en);
      const going = `${be} ${neg ? "not " : ""}going to`;
      const en = `${s.en} ${going} ${inf.en}${useTime ? " " + t.en : ""}.`;

      uniqPush(seen, rows, buildRow(2, es, esAux, en));
    } else {
      // tener que: (tengo/tienes...) que + inf
      const v = rand(haveTo);
      const esAux = v.forms[s.p];
      const inf = rand(v.infs);
      const t = rand(timeNow);
      const useTime = chance(0.35);

      const es = `${s.es} ${esAux} que ${inf.es}${useTime ? " " + t.es : ""}.`;

      // English: I have to / He has to
      const have = conjugatePresent(s.en, "have");
      const en = `${s.en} ${have} to ${inf.en}${useTime ? " " + t.en : ""}.`;

      uniqPush(seen, rows, buildRow(2, es, esAux, en));
    }
  }
}

function addLevel3(rows, seen) {
  const TARGET = 2500;

  while (rows.filter(r => r.level === 3).length < TARGET) {
    const s = rand(subjects);
    const v = rand(past);
    const esVerb = v.forms[s.p];

    const obj = rand(v.objs);
    const t = rand(pastTime);
    const p = rand(places);

    const useTime = chance(0.65);
    const usePlace = chance(0.25);
    const neg = chance(0.10);

    let es = "";
    let en = "";

    // Spanish negative in past: "no + verb"
    if (v.special === "ir") {
      es = `${s.es} ${neg ? "no " : ""}${esVerb} ${obj.es}${useTime ? " " + t.es : ""}.`;
      if (neg) {
        en = `${s.en} ${pastNegative(v.enBase)} ${obj.en}${useTime ? " " + t.en : ""}.`;
      } else {
        en = `${s.en} ${v.enPast} ${obj.en}${useTime ? " " + t.en : ""}.`;
      }
    } else {
      es = `${s.es} ${neg ? "no " : ""}${esVerb} ${obj.es}${usePlace ? " " + p.es : ""}${useTime ? " " + t.es : ""}.`;
      if (neg) {
        en = `${s.en} ${pastNegative(v.enBase)} ${obj.en}${usePlace ? " " + p.en : ""}${useTime ? " " + t.en : ""}.`;
      } else {
        en = `${s.en} ${v.enPast} ${obj.en}${usePlace ? " " + p.en : ""}${useTime ? " " + t.en : ""}.`;
      }
    }

    uniqPush(seen, rows, buildRow(3, es, esVerb, en));
  }
}

function addLevel4(rows, seen) {
  const TARGET = 1500;

  while (rows.filter(r => r.level === 4).length < TARGET) {
    const s = rand(subjects);
    const v = rand(level4Verbs);
    const esVerb = v.forms[s.p];
    const enVerb = conjugatePresent(s.en, v.enBase);

    const obj = rand(v.objs);
    const t = rand(timeNow);
    const p = rand(places);
    const c = rand(connectors);

    const useConnector = chance(0.35);
    const useTime = chance(0.35);
    const usePlace = chance(0.35);
    const neg = chance(0.10);

    const clauseEs = useConnector
      ? ` ${c.es} ${rand(["estoy cansado", "tengo tiempo", "quiero mejorar", "necesito practicar"])}`
      : "";
    const clauseEn = useConnector
      ? ` ${c.en} ${rand(["I am tired", "I have time", "I want to improve", "I need to practice"])}`
      : "";

    const es = `${s.es} ${neg ? "no " : ""}${esVerb} ${obj.es}${usePlace ? " " + p.es : ""}${useTime ? " " + t.es : ""}${clauseEs}.`;

    let en = "";
    if (neg) {
      en = `${s.en} ${presentNegative(s.en, v.enBase)} ${obj.en}${usePlace ? " " + p.en : ""}${useTime ? " " + t.en : ""}${clauseEn}.`;
    } else {
      en = `${s.en} ${enVerb} ${obj.en}${usePlace ? " " + p.en : ""}${useTime ? " " + t.en : ""}${clauseEn}.`;
    }

    uniqPush(seen, rows, buildRow(4, es, esVerb, en));
  }
}

const seen = new Set();
const rows = [];

addLevel1(rows, seen);
addLevel2(rows, seen);
addLevel3(rows, seen);
addLevel4(rows, seen);

// Insert all in one transaction
const tx = db.transaction(() => {
  for (const r of rows) insertSentence.run(r);
});
tx();

console.log(
  `Seeded sentences: ${rows.length} (L1=${rows.filter(r => r.level === 1).length}, L2=${rows.filter(r => r.level === 2).length}, L3=${rows.filter(r => r.level === 3).length}, L4=${rows.filter(r => r.level === 4).length})`
);
console.log("Done.");
