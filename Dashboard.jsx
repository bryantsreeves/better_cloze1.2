import { useEffect, useMemo, useState } from "react";
import api from "./api";
import PlayConfigModal from "./components/PlayConfigModal";
import { applyTheme, getSelectedTheme, getUnlockedThemes, setSelectedTheme, THEMES } from "./theme";

function dayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function questsKey(userId) { return `bc_quests_${userId || "anon"}`; }

function loadQuests(userId) {
  try {
    const raw = localStorage.getItem(questsKey(userId));
    const q = raw ? JSON.parse(raw) : null;
    if (!q || q.day !== dayKey() || !Array.isArray(q.items)) return null;
    return q;
  } catch {
    return null;
  }
}

export default function Dashboard({ me, onStartRun, onLogout }) {
  const [dash, setDash] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showPlay, setShowPlay] = useState(false);

  const [selectedTheme, setThemeState] = useState(getSelectedTheme());
  const [unlocked, setUnlocked] = useState(() => getUnlockedThemes());
  const [quests, setQuests] = useState(() => loadQuests(me?.id));

  async function load() {
    setLoading(true);
    try {
      const data = await api.dashboard();
      setDash(data);
      setUnlocked(getUnlockedThemes());
      setQuests(loadQuests(me?.id));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    applyTheme(selectedTheme);
  }, [selectedTheme]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initials = (name) =>
    (name || "?")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0].toUpperCase())
      .join("");

  const score = dash?.score ?? 0;
  const playing = dash?.playing ?? 0;
  const mastered = dash?.mastered ?? 0;
  const readyForReview = dash?.readyForReview ?? 0;
  const streak = dash?.streak ?? 0;

  const dailyGoal = dash?.dailyGoal ?? 25;
  const playedToday = dash?.playedToday ?? 0;
  const playedNew = dash?.playedNew ?? 0;
  const playedReview = dash?.playedReview ?? 0;

  const level = dash?.level ?? 1;
  const title = dash?.title ?? "A2";
  const levelGoal = dash?.levelGoal ?? 500;
  const levelProgress = dash?.levelProgress ?? 0;
  const toNext = dash?.toNext ?? 0;

  const progressPct = Math.max(
    2,
    Math.min(100, Math.round((levelProgress / Math.max(1, levelGoal)) * 100))
  );

  // Tuning bar position
  const tuningPct = useMemo(() => {
    if (title === "A2") return 18;
    if (title === "B1") return 38;
    if (title === "B2") return 62;
    if (title === "C1") return 82;
    return 94;
  }, [title]);

  const tuningLabel = useMemo(() => {
    if (title === "A2") return { tag: "Beginner-friendly", sub: "Warm-up Zone" };
    if (title === "B1") return { tag: "Core builder", sub: "Momentum Zone" };
    if (title === "B2") return { tag: "Challenger", sub: "Pressure Zone" };
    if (title === "C1") return { tag: "Elite", sub: "Precision Zone" };
    return { tag: "Boss level", sub: "Mastery Zone" };
  }, [title]);

  const themeList = useMemo(() => {
    const map = new Map(THEMES.map(t => [t.id, t]));
    return unlocked.map(id => map.get(id) || { id, name: id });
  }, [unlocked]);

  return (
    <div className="dashWrap">
      <div className="dashHeader">
        <div className="brandBlock">
          <div className="brandTitle">Better Cloze</div>
          <div className="brandSub">
            <span className="rankPill">👑 {title}</span>
            <span className="mutedDot">•</span>
            <span className="mutedText">Fast Track</span>
            <span className="mutedDot">•</span>
            <span className="mutedText">Level {level}</span>
          </div>
        </div>

        <div className="userBlock">
          <button className="userChip" onClick={() => {}} title="Account">
            <div className="userAvatar">{initials(me?.username || "User")}</div>
            <div className="userName">{me?.username || "User"}</div>
          </button>

          <button className="ghostBtn" onClick={onLogout} title="Logout">
            Logout
          </button>

          <button className="playBtn" onClick={() => setShowPlay(true)}>
            ▶ PLAY
          </button>
        </div>
      </div>

      {showPlay ? (
        <PlayConfigModal
          onClose={() => setShowPlay(false)}
          onStart={(cfg) => {
            setShowPlay(false);
            onStartRun?.(cfg);
          }}
        />
      ) : null}

      <div className="dashGrid">
        {/* Difficulty tuning */}
        <div className="dashCard dashCardWide">
          <div className="dashCardTop">
            <div className="dashCardTitle">🧊 Difficulty Tuning</div>
            <div className="tagPill">{tuningLabel.tag}</div>
          </div>

          <div className="tuningTrack">
            <div className="tuningTrackTop">
              <div className="tuningStages">
                <span>🟩 A2</span>
                <span>🟦 B1</span>
                <span>🟪 B2</span>
                <span>🟥 C1</span>
                <span>👑 C2</span>
              </div>
              <div className="tuningNow">Now: <b>{title}</b></div>
            </div>

            <div className="tuningBar">
              <div className="tuningFill" style={{ width: `${tuningPct}%` }} />
              <div className="tuningKnob" style={{ left: `${tuningPct}%` }} />
            </div>

            <div className="tuningSub">{tuningLabel.sub}</div>
          </div>
        </div>

        {/* Daily quests */}
        <div className="dashCard dashCardWide">
          <div className="dashCardTop">
            <div className="dashCardTitle">🗓 Daily Quests</div>
            <div className="tagPill">{dayKey()}</div>
          </div>

          <div className="questGrid">
            {(quests?.items || []).map((q) => {
              const pct = Math.min(100, Math.round((q.value / Math.max(1, q.target)) * 100));
              return (
                <div key={q.id} className={`questCard ${q.done ? "done" : ""}`}>
                  <div className="questTop">
                    <div className="questTitle">{q.label}</div>
                    <div className="questBadge">{q.done ? "DONE" : `${q.value}/${q.target}`}</div>
                  </div>
                  <div className="questBar">
                    <div className="questFill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="dashMuted">
            Quests update as you play. Finish them for pure dopamine.
          </div>
        </div>

        {/* Themes */}
        <div className="dashCard">
          <div className="dashCardTitle">Themes</div>
          <div className="dashMuted">Unlocked: {unlocked.length}</div>

          <div className="themeList">
            {themeList.map((t) => {
              const on = selectedTheme === t.id;
              return (
                <button
                  key={t.id}
                  className={`themeBtn ${on ? "on" : ""}`}
                  type="button"
                  onClick={() => {
                    setThemeState(t.id);
                    setSelectedTheme(t.id);
                  }}
                >
                  <span className="themeDot" />
                  <span className="themeName">{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Score */}
        <div className="dashCard">
          <div className="dashCardTitle">Score</div>
          <div className="bigNum">{loading ? "…" : score}</div>
          <div className="miniRow">
            <div className="miniStat">
              <div className="miniLabel">Playing</div>
              <div className="miniValue">{playing}</div>
            </div>
            <div className="miniStat">
              <div className="miniLabel">Mastered</div>
              <div className="miniValue">{mastered}</div>
            </div>
            <div className="miniStat">
              <div className="miniLabel">Review</div>
              <div className="miniValue">{readyForReview}</div>
            </div>
          </div>
        </div>

        {/* Streak */}
        <div className="dashCard">
          <div className="dashCardTitle">Streak</div>
          <div className="bigNum">{streak} Day</div>
          <div className="dashMuted">Includes today!</div>
        </div>

        {/* Daily goal */}
        <div className="dashCard">
          <div className="dashCardTitle">Daily Goal</div>
          <div className="dashMuted">Practice every day. Your streak is your superpower.</div>

          <div className="goalRow">
            <div className="goalPill">Goal: {dailyGoal}</div>
            <div className="goalPill">Today: {playedToday}</div>
          </div>

          <div className="dashMuted">
            Played Today: {playedToday} • {playedNew} New / {playedReview} Review
          </div>
        </div>

        {/* Level */}
        <div className="dashCard dashCardWide">
          <div className="dashCardTop">
            <div className="dashCardTitle">Level</div>
            <div className="tagPill">Level {level}</div>
          </div>

          <div className="levelBar">
            <div className="levelFill" style={{ width: `${progressPct}%` }} />
          </div>

          <div className="dashMuted">
            <b>{toNext}</b> more points to level {level + 1}
          </div>
          <div className="dashMuted">
            {levelProgress} / {levelGoal} points this level
          </div>
        </div>
      </div>
    </div>
  );
}

