import express from "express";
import cors from "cors";
import { z } from "zod";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { db, nowMs, sm2Update } from "./db.js";

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";

/* ---------------- Auth helpers ---------------- */

function signToken(user) {
  return jwt.sign(
    { uid: user.id, username: user.username, email: user.email },
    JWT_SECRET,
    { expiresIn: "30d" }
  );
}

function auth(req, res, next) {
  const h = req.headers.authorization || "";
  const m = h.match(/^Bearer (.+)$/);
  if (!m) return res.status(401).json({ error: "Missing token" });

  try {
    const payload = jwt.verify(m[1], JWT_SECRET);
    req.user = payload;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}

function getUserById(id) {
  return db
    .prepare(`SELECT id, username, email, country, created_at FROM users WHERE id = ?`)
    .get(id);
}

/* ---------------- Game helpers ---------------- */

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function startOfLocalDayMs(ms = Date.now()) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function dayKey(ms) {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function pointsForQuality(q) {
  if (q <= 2) return 0;
  if (q === 3) return 2;
  if (q === 4) return 4;
  return 6;
}

// Level curve: 500 then doubles each level
function levelFromScore(score) {
  let level = 1;
  let goal = 500;
  let remaining = score;

  while (remaining >= goal) {
    remaining -= goal;
    level += 1;
    goal *= 2;
  }

  const levelProgress = remaining;
  const toNext = goal - remaining;

  // CEFR badge (visual)
  let title = "A2";
  if (level >= 4) title = "B1";
  if (level >= 7) title = "B2";
  if (level >= 10) title = "C1";
  if (level >= 13) title = "C2";

  return { level, levelGoal: goal, levelProgress, toNext, title };
}

function sentenceRangeForUserLevel(userLevel) {
  // tuned ramp
  if (userLevel <= 2) return { levelMin: 1, levelMax: 1 };
  if (userLevel <= 4) return { levelMin: 1, levelMax: 2 };
  if (userLevel <= 6) return { levelMin: 2, levelMax: 3 };
  if (userLevel <= 9) return { levelMin: 3, levelMax: 4 };
  return { levelMin: 4, levelMax: 4 };
}

function getChoices(correctAnswer, { lang, level }) {
  const rows = db
    .prepare(
      `
    SELECT answer
    FROM sentences
    WHERE lang = ? AND level = ? AND LOWER(answer) != LOWER(?)
    ORDER BY RANDOM()
    LIMIT 3
  `
    )
    .all(lang, level, correctAnswer);

  const distractors = rows.map((r) => r.answer);

  if (distractors.length < 3) {
    const more = db
      .prepare(
        `
      SELECT answer
      FROM sentences
      WHERE lang = ? AND LOWER(answer) != LOWER(?)
      ORDER BY RANDOM()
      LIMIT ?
    `
      )
      .all(lang, correctAnswer, 3 - distractors.length);
    distractors.push(...more.map((r) => r.answer));
  }

  const choices = shuffle([correctAnswer, ...distractors]).slice(0, 4);
  while (choices.length < 4) choices.push(correctAnswer);
  return choices;
}

/* ---------------- Routes ---------------- */

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Register
app.post("/api/register", (req, res) => {
  const schema = z.object({
    username: z.string().min(2).max(24),
    email: z.string().email(),
    password: z.string().min(6).max(80),
    country: z.string().min(2).max(60),
    ageOk: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid signup" });
  if (!parsed.data.ageOk) return res.status(400).json({ error: "Must be at least 16" });

  const { username, email, password, country } = parsed.data;

  const existing = db
    .prepare(`SELECT id FROM users WHERE username = ? OR email = ?`)
    .get(username, email);
  if (existing) return res.status(400).json({ error: "Username or email already used" });

  const hash = bcrypt.hashSync(password, 10);
  const ts = nowMs();

  const info = db
    .prepare(
      `
    INSERT INTO users (username, email, password_hash, country, created_at)
    VALUES (?, ?, ?, ?, ?)
  `
    )
    .run(username, email, hash, country, ts);

  const user = getUserById(info.lastInsertRowid);
  const token = signToken({ id: user.id, username, email });

  res.json({ token, user });
});

// Login
app.post("/api/login", (req, res) => {
  const schema = z.object({
    login: z.string().min(2),
    password: z.string().min(6).max(80),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid login" });

  const { login, password } = parsed.data;

  const row = db
    .prepare(
      `
    SELECT id, username, email, password_hash, country, created_at
    FROM users
    WHERE username = ? OR email = ?
  `
    )
    .get(login, login);

  if (!row) return res.status(401).json({ error: "Wrong login or password" });

  const ok = bcrypt.compareSync(password, row.password_hash);
  if (!ok) return res.status(401).json({ error: "Wrong login or password" });

  const token = signToken(row);
  const user = {
    id: row.id,
    username: row.username,
    email: row.email,
    country: row.country,
    created_at: row.created_at,
  };
  res.json({ token, user });
});

// Me
app.get("/api/me", auth, (req, res) => {
  const user = getUserById(req.user.uid);
  if (!user) return res.status(401).json({ error: "User not found" });
  res.json({ user });
});

/* ---------------- Dashboard ---------------- */
app.get("/api/dashboard", auth, (req, res) => {
  const schema = z.object({
    dailyGoal: z.coerce.number().int().min(1).default(25),
  });
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Bad query" });

  const userId = req.user.uid;
  const now = nowMs();
  const todayStart = startOfLocalDayMs(now);

  const score = db
    .prepare(
      `
    SELECT COALESCE(SUM(points), 0) AS s
    FROM attempts
    WHERE user_id = ?
  `
    )
    .get(userId).s;

  const lvl = levelFromScore(score);

  const playing = db.prepare(`SELECT COUNT(*) AS c FROM reviews WHERE user_id = ?`).get(userId).c;
  const mastered = db
    .prepare(`SELECT COUNT(*) AS c FROM reviews WHERE user_id = ? AND reps >= 5`)
    .get(userId).c;
  const readyForReview = db
    .prepare(`SELECT COUNT(*) AS c FROM reviews WHERE user_id = ? AND due_at <= ?`)
    .get(userId, now).c;

  const playedTodayRow = db
    .prepare(
      `
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN mode='new' THEN 1 ELSE 0 END) AS newCount,
      SUM(CASE WHEN mode='review' THEN 1 ELSE 0 END) AS reviewCount
    FROM attempts
    WHERE user_id = ? AND created_at >= ?
  `
    )
    .get(userId, todayStart);

  const playedToday = playedTodayRow.total ?? 0;
  const playedNew = playedTodayRow.newCount ?? 0;
  const playedReview = playedTodayRow.reviewCount ?? 0;

  const days = db
    .prepare(
      `
    SELECT created_at
    FROM attempts
    WHERE user_id = ?
    ORDER BY created_at DESC
  `
    )
    .all(userId);

  const daySet = new Set(days.map((r) => dayKey(r.created_at)));

  let streak = 0;
  for (let i = 0; ; i++) {
    const d = new Date(todayStart);
    d.setDate(d.getDate() - i);
    const key = dayKey(d.getTime());
    if (daySet.has(key)) streak++;
    else break;
  }

  res.json({
    score,
    playing,
    mastered,
    readyForReview,
    streak,
    dailyGoal: parsed.data.dailyGoal,
    playedToday,
    playedNew,
    playedReview,
    ...lvl,
    leaderboardRank: null,
    favorites: 0,
  });
});

/* ---------------- Next card (endless + reinforcement) ---------------- */
app.get("/api/next", auth, (req, res) => {
  const schema = z.object({
    runId: z.string().min(3),
    lang: z.string().default("es"),
  });
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Bad query" });

  const userId = req.user.uid;
  const { runId, lang } = parsed.data;
  const now = nowMs();

  // Score -> user level -> tuned sentence range
  const score = db
    .prepare(`SELECT COALESCE(SUM(points),0) AS s FROM attempts WHERE user_id = ?`)
    .get(userId).s;

  const { level: userLevel } = levelFromScore(score);
  const { levelMin, levelMax } = sentenceRangeForUserLevel(userLevel);

  // Helper: mark seen
  const markSeen = (sentenceId) => {
    db.prepare(`INSERT INTO seen (user_id, sentence_id, seen_at) VALUES (?, ?, ?)`).run(
      userId,
      sentenceId,
      now
    );
  };

  // 1) Due review first (always)
  const due = db
    .prepare(
      `
    SELECT s.id, s.lang, s.level, s.text, s.cloze, s.answer, s.translation,
           r.reps, r.ease, r.interval_days, r.due_at
    FROM reviews r
    JOIN sentences s ON s.id = r.sentence_id
    WHERE r.user_id = ? AND s.lang = ? AND s.level BETWEEN ? AND ? AND r.due_at <= ?
    ORDER BY r.due_at ASC
    LIMIT 1
  `
    )
    .get(userId, lang, levelMin, levelMax, now);

  if (due) {
    const choices = getChoices(due.answer, { lang: due.lang, level: due.level });
    markSeen(due.id);
    return res.json({ mode: "review", item: { ...due, choices } });
  }

  // 2) Reinforcement (occasionally): resurface previously seen sentences to master them.
  // - ~18% chance
  // - only sentences NOT mastered (reps < 5)
  // - only if last seen is not super recent (older than 8 minutes)
  const reinforceChance = 0.18;
  const reinforceCooldownMs = 8 * 60 * 1000;

  const doReinforce = Math.random() < reinforceChance;

  if (doReinforce) {
    const reinforce = db
      .prepare(
        `
      SELECT s.id, s.lang, s.level, s.text, s.cloze, s.answer, s.translation,
             COALESCE(r.reps, 0) AS reps,
             COALESCE(r.ease, 2.5) AS ease,
             COALESCE(r.interval_days, 0) AS interval_days,
             COALESCE(r.due_at, 0) AS due_at,
             COALESCE(last.seen_at, 0) AS last_seen
      FROM sentences s
      JOIN (
        SELECT sentence_id, MAX(seen_at) AS seen_at
        FROM seen
        WHERE user_id = ?
        GROUP BY sentence_id
      ) last ON last.sentence_id = s.id
      LEFT JOIN reviews r
        ON r.sentence_id = s.id AND r.user_id = ?
      WHERE s.lang = ?
        AND s.level BETWEEN ? AND ?
        AND last.seen_at > 0
        AND (? - last.seen_at) >= ?
        AND COALESCE(r.reps, 0) < 5
      ORDER BY COALESCE(r.reps, 0) ASC, last.seen_at ASC, RANDOM()
      LIMIT 1
    `
      )
      .get(userId, userId, lang, levelMin, levelMax, now, reinforceCooldownMs);

    if (reinforce) {
      const choices = getChoices(reinforce.answer, { lang: reinforce.lang, level: reinforce.level });
      markSeen(reinforce.id);
      return res.json({ mode: "reinforce", item: { ...reinforce, choices } });
    }
  }

  // 3) New sentence (avoid repeating what user saw recently)
  const fresh = db
    .prepare(
      `
    SELECT s.id, s.lang, s.level, s.text, s.cloze, s.answer, s.translation
    FROM sentences s
    LEFT JOIN reviews r
      ON r.sentence_id = s.id AND r.user_id = ?
    LEFT JOIN (
      SELECT sentence_id FROM seen
      WHERE user_id = ?
      ORDER BY seen_at DESC
      LIMIT 250
    ) recent ON recent.sentence_id = s.id
    WHERE r.id IS NULL
      AND recent.sentence_id IS NULL
      AND s.lang = ?
      AND s.level BETWEEN ? AND ?
    ORDER BY s.level ASC, s.id ASC
    LIMIT 1
  `
    )
    .get(userId, userId, lang, levelMin, levelMax);

  if (fresh) {
    const choices = getChoices(fresh.answer, { lang: fresh.lang, level: fresh.level });
    markSeen(fresh.id);
    return res.json({
      mode: "new",
      item: { ...fresh, choices, reps: 0, ease: 2.5, interval_days: 0, due_at: 0 },
    });
  }

  // 4) Endless practice: least recently seen in tuned range (still avoids spam repeats)
  const practice = db
    .prepare(
      `
    SELECT s.id, s.lang, s.level, s.text, s.cloze, s.answer, s.translation,
           COALESCE(r.reps, 0) AS reps,
           COALESCE(r.ease, 2.5) AS ease,
           COALESCE(r.interval_days, 0) AS interval_days,
           COALESCE(r.due_at, 0) AS due_at,
           COALESCE(last.seen_at, 0) AS last_seen
    FROM sentences s
    LEFT JOIN reviews r
      ON r.sentence_id = s.id AND r.user_id = ?
    LEFT JOIN (
      SELECT sentence_id, MAX(seen_at) AS seen_at
      FROM seen
      WHERE user_id = ?
      GROUP BY sentence_id
    ) last ON last.sentence_id = s.id
    WHERE s.lang = ?
      AND s.level BETWEEN ? AND ?
    ORDER BY last_seen ASC, RANDOM()
    LIMIT 1
  `
    )
    .get(userId, userId, lang, levelMin, levelMax);

  if (!practice) return res.json({ mode: "done", item: null });

  const choices = getChoices(practice.answer, { lang: practice.lang, level: practice.level });
  markSeen(practice.id);
  return res.json({ mode: "practice", item: { ...practice, choices } });
});

/* ---------------- Answer (SRS + points) ---------------- */
app.post("/api/answer", auth, (req, res) => {
  const schema = z.object({
    runId: z.string().min(3),
    sentenceId: z.number().int().positive(),
    userAnswer: z.string().default(""),
    quality: z.number().min(0).max(5),
    bonusPoints: z.number().int().min(0).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Bad body" });

  const userId = req.user.uid;
  const { sentenceId, userAnswer, quality } = parsed.data;
  const bonusPoints = parsed.data.bonusPoints ?? 0;

  const sentence = db.prepare(`SELECT id, answer FROM sentences WHERE id = ?`).get(sentenceId);
  if (!sentence) return res.status(404).json({ error: "Not found" });

  const existingRow = db.prepare(`
    SELECT reps, ease, interval_days, due_at
    FROM reviews
    WHERE user_id = ? AND sentence_id = ?
  `).get(userId, sentenceId);

  const existing = existingRow ?? { reps: 0, ease: 2.5, interval_days: 0, due_at: 0 };
  const mode = existingRow ? "review" : "new";

  const updated = sm2Update(existing, quality);
  const ts = nowMs();

  // ✅ If wrong (quality 0–2), make it due immediately (shows up again soon / next run)
  if (quality <= 2) {
    updated.due_at = ts;
    updated.interval_days = 0;
  }

  db.prepare(`
    INSERT INTO reviews (user_id, sentence_id, reps, ease, interval_days, due_at, last_quality, created_at, updated_at)
    VALUES (@user_id, @sentence_id, @reps, @ease, @interval_days, @due_at, @last_quality, @created_at, @updated_at)
    ON CONFLICT(user_id, sentence_id) DO UPDATE SET
      reps=excluded.reps,
      ease=excluded.ease,
      interval_days=excluded.interval_days,
      due_at=excluded.due_at,
      last_quality=excluded.last_quality,
      updated_at=excluded.updated_at
  `).run({
    user_id: userId,
    sentence_id: sentenceId,
    reps: updated.reps,
    ease: updated.ease,
    interval_days: updated.interval_days,
    due_at: updated.due_at,
    last_quality: quality,
    created_at: ts,
    updated_at: ts,
  });

  const basePts = pointsForQuality(quality);
  const totalPts = basePts + bonusPoints;

  db.prepare(`
    INSERT INTO attempts (user_id, sentence_id, mode, quality, points, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(userId, sentenceId, mode, quality, totalPts, ts);

  const correct =
    sentence.answer.trim().toLowerCase() === String(userAnswer || "").trim().toLowerCase();

  res.json({
    ok: true,
    correct,
    nextDueAt: updated.due_at,
    updated,
    points: totalPts,
    basePoints: basePts,
    bonusPoints
  });
});


const PORT = process.env.PORT || 5179;
app.listen(PORT, () => {
  console.log(`API running on http://localhost:${PORT}`);
});
