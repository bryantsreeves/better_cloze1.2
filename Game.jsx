// client/src/Game.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import api from "./api";
import {
  applyTheme,
  getSelectedTheme,
  getLastLevel,
  setLastLevel,
  unlockThemeByLevel
} from "./theme";

function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
function nowMs() { return Date.now(); }

function makeRunId() {
  return `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

// ---- tiny synth (no assets needed) ----
function makeAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain();
  master.gain.value = 0.25;
  master.connect(ctx.destination);

  function beep({ freq = 440, type = "sine", dur = 0.08, gain = 0.25 }) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;

    o.connect(g);
    g.connect(master);

    const t = ctx.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    o.start(t);
    o.stop(t + dur);
  }

  function thump(dur = 0.14) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(120, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + dur);
    g.gain.setValueAtTime(0.28, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(master);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  return {
    ctx,
    beep,
    thump,
    resume: async () => {
      if (ctx.state !== "running") await ctx.resume();
    },
    setVolume(v) { master.gain.value = clamp(v, 0, 1); }
  };
}

// Multiplier thresholds
function multForCombo(c) {
  if (c >= 20) return 2.0;
  if (c >= 15) return 1.75;
  if (c >= 10) return 1.5;
  if (c >= 5) return 1.25;
  return 1.0;
}

// ✅ show “real-time” multiplier (not stuck) by deriving from combo directly
function formatMult(c) {
  return `${multForCombo(c).toFixed(2)}×`;
}

export default function Game({ me, runConfig, runId, onBack }) {
  useEffect(() => {
    applyTheme(getSelectedTheme());
  }, []);

  const safeRunId = useMemo(() => {
    const r = String(runId || "");
    return r.length >= 3 ? r : makeRunId();
  }, [runId]);

  const [card, setCard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [mode] = useState(runConfig?.mode || "mc"); // "mc" | "text"
  const [sentencesPerRun] = useState(runConfig?.sentencesPerRun || 10);

  const [hearts, setHearts] = useState(3);
  const [combo, setCombo] = useState(0);
  const [earnedFlash, setEarnedFlash] = useState("");

  const [roundIndex, setRoundIndex] = useState(1);
  const [runOver, setRunOver] = useState(false);

  const [typed, setTyped] = useState("");
  const [lockedWrong, setLockedWrong] = useState(false);
  const [firstTry, setFirstTry] = useState(true);

  // combo decay timer
  const [decayPct, setDecayPct] = useState(100);
  const decayTimerRef = useRef(null);
  const decayStartRef = useRef(0);

  // perfect timing
  const shownAtRef = useRef(0);

  // audio
  const audioRef = useRef(null);
  const [soundOn, setSoundOn] = useState(true);
  const [vol, setVol] = useState(0.35);

  // clutch heartbeat loop
  const clutchRef = useRef({ active: false, t: null });

  // toast
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  function showToast(msg) {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }

  // init audio (once)
  useEffect(() => {
    try {
      audioRef.current = makeAudio();
      audioRef.current.setVolume(soundOn ? vol : 0);
    } catch {
      audioRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.setVolume(soundOn ? vol : 0);
  }, [soundOn, vol]);

  // clutch moment heartbeat
  useEffect(() => {
    const isClutch = hearts === 1 && !runOver;
    if (!audioRef.current) return;

    if (isClutch && !clutchRef.current.active) {
      clutchRef.current.active = true;
      showToast("CLUTCH 💀");

      const loop = () => {
        if (!clutchRef.current.active) return;
        if (soundOn) audioRef.current.thump(0.14);
        clutchRef.current.t = setTimeout(loop, 520);
      };
      loop();
    }

    if (!isClutch && clutchRef.current.active) {
      clutchRef.current.active = false;
      if (clutchRef.current.t) clearTimeout(clutchRef.current.t);
      clutchRef.current.t = null;
    }
  }, [hearts, runOver, soundOn]);

  // ✅ COMBO DECAY: make it slower than your current 12000ms
  // (feels less punishing + gives user time to read and choose)
  const DECAY_MS = 18000;

  function stopDecay() {
    if (decayTimerRef.current) clearInterval(decayTimerRef.current);
    decayTimerRef.current = null;
  }

  function startDecay(nextComboValue) {
    stopDecay();
    const effectiveCombo = typeof nextComboValue === "number" ? nextComboValue : combo;
    if (effectiveCombo <= 0) { setDecayPct(100); return; }

    decayStartRef.current = nowMs();
    setDecayPct(100);

    decayTimerRef.current = setInterval(() => {
      const elapsed = nowMs() - decayStartRef.current;
      const pct = clamp(100 - (elapsed / DECAY_MS) * 100, 0, 100);
      setDecayPct(pct);

      if (pct <= 0) {
        stopDecay();
        setCombo(0);
        setEarnedFlash("COMBO LOST ⏳");
        if (soundOn && audioRef.current) {
          audioRef.current.beep({ freq: 180, type: "sawtooth", dur: 0.10, gain: 0.22 });
        }
      }
    }, 60);
  }

  function isPerfectCorrect(correct, elapsedMs) {
    if (!correct) return false;
    if (!firstTry) return false;
    const threshold = mode === "text" ? 5200 : 3600;
    return elapsedMs <= threshold;
  }

  async function checkLevelUpTheme() {
    try {
      const dash = await api.dashboard();
      const newLevel = dash?.level ?? 1;
      const prev = getLastLevel();
      if (newLevel > prev) {
        setLastLevel(newLevel);
        const { themeId, newlyUnlocked } = unlockThemeByLevel(newLevel);
        if (newlyUnlocked) showToast(`THEME UNLOCKED: ${themeId.toUpperCase()} ✨`);
      }
    } catch {
      // ignore
    }
  }

  // ✅ Safety: clear intervals/timers on unmount so you don’t get stuck states
  useEffect(() => {
    return () => {
      stopDecay();
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (clutchRef.current.t) clearTimeout(clutchRef.current.t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadNext() {
    setLoading(true);
    setLockedWrong(false);
    setTyped("");
    setFirstTry(true);

    try {
      // If your api.next expects { runId } only, this stays correct.
      const data = await api.next({ runId: safeRunId });
      const item = data?.item;

      if (!item) {
        setCard(null);
        setRunOver(true);
        setLoading(false);
        return;
      }

      setCard(item);
      shownAtRef.current = nowMs();

      setDecayPct(100);
      // give React time to render then start timer
      setTimeout(() => startDecay(), 80);
    } catch (e) {
      setCard(null);
      setRunOver(true);
      showToast(`NEXT FAILED: ${e?.message || "unknown"}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeRunId]);

  async function submitAnswer(userAnswer, isCorrect) {
    if (!card) return;

    setBusy(true);
    stopDecay();

    const elapsed = nowMs() - shownAtRef.current;
    const quality = isCorrect ? 5 : 2;

    // ✅ compute multiplier from CURRENT combo (not stale state)
    // nextCombo is what the combo will become IF correct
    const currentCombo = combo;
    const nextCombo = isCorrect ? currentCombo + 1 : 0;

    const currentMult = multForCombo(currentCombo);
    const nextMult = multForCombo(nextCombo);

    let bonusPoints = 0;

    // small points bump from multiplier (your existing logic)
    if (isCorrect) bonusPoints += Math.round((currentMult - 1) * 4);

    const perfect = isPerfectCorrect(isCorrect, elapsed);
    if (perfect) bonusPoints += 2;

    const payload = {
      runId: safeRunId,
      sentenceId: Number(card.id),
      userAnswer: String(userAnswer || ""),
      quality: Number(quality),
      bonusPoints: Number(bonusPoints)
    };

    try {
      const res = await api.answer(payload);

      if (isCorrect) {
        setLockedWrong(false);

        // ✅ update combo, and immediately restart decay using the *next* combo value
        setCombo(nextCombo);
        startDecay(nextCombo);

        if (soundOn && audioRef.current) {
          await audioRef.current.resume();
          audioRef.current.beep({ freq: 520, type: "square", dur: 0.06, gain: 0.22 });
          audioRef.current.beep({ freq: 740, type: "sine", dur: 0.05, gain: 0.16 });
        }

        // ✅ earned flash: keep it juicy and show REAL multiplier
        // NOTE: CSS controls fade speed. If you want longer, use your CSS .earnedFlash.slow
        if (perfect) {
          const bonusShown = (res?.bonusPoints ?? bonusPoints);
          setEarnedFlash(`PERFECT +${bonusShown} ✨  ${formatMult(nextCombo)}`);
          if (soundOn && audioRef.current) {
            audioRef.current.beep({ freq: 880, type: "triangle", dur: 0.08, gain: 0.22 });
            audioRef.current.beep({ freq: 1100, type: "sine", dur: 0.06, gain: 0.18 });
          }
          showToast("PERFECT ✨");
        } else {
          const pts = res?.points ?? 0;
          const shown = pts > 0 ? `+${pts}` : "GOOD";
          // show the multiplier they’re ACTUALLY getting (after this answer)
          setEarnedFlash(`${shown}  •  ${formatMult(nextCombo)}`);
        }

        const nextIndex = roundIndex + 1;
        if (nextIndex > sentencesPerRun) {
          setRunOver(true);
          await checkLevelUpTheme();
          return;
        } else {
          setRoundIndex(nextIndex);
          await checkLevelUpTheme();
          await loadNext();
        }
      } else {
        setCombo(0);
        stopDecay();
        setDecayPct(100);

        setEarnedFlash("WRONG ❌  COMBO RESET");

        if (soundOn && audioRef.current) {
          await audioRef.current.resume();
          audioRef.current.beep({ freq: 160, type: "sawtooth", dur: 0.10, gain: 0.22 });
        }

        setFirstTry(false);

        setHearts((h) => {
          const nh = h - 1;
          if (nh <= 0) {
            setRunOver(true);
            return 0;
          }
          return nh;
        });

        setLockedWrong(true);
      }
    } catch (e) {
      showToast(`ANSWER FAILED: ${e?.message || "Bad body"}`);
      setEarnedFlash("NETWORK ERROR");
    } finally {
      setBusy(false);
    }
  }

  async function pickChoice(x) {
    if (!card || runOver || busy) return;
    setEarnedFlash("…");
    try { if (audioRef.current) await audioRef.current.resume(); } catch {}
    const correct = (x || "").trim().toLowerCase() === (card.answer || "").trim().toLowerCase();
    await submitAnswer(x, correct);
  }

  async function submitText(e) {
    e.preventDefault();
    if (!card || runOver || busy) return;

    const ua = typed.trim();
    if (!ua) return;

    setEarnedFlash("…");
    try { if (audioRef.current) await audioRef.current.resume(); } catch {}

    const correct = ua.toLowerCase() === (card.answer || "").trim().toLowerCase();
    await submitAnswer(ua, correct);

    setTyped("");
  }

  const clutch = hearts === 1 && !runOver;

  // ✅ Real-time HUD multiplier based on combo
  const multDisplay = formatMult(combo);

  const headerLeft = useMemo(() => {
    return (
      <div className="brandBlock">
        <div className="brandTitle">Better Cloze</div>
        <div className="brandSub">
          <span className="rankPill">🕹 RUN</span>
          <span className="mutedDot">•</span>
          <span className="mutedText">{mode === "text" ? "Text Input" : "Multiple Choice"}</span>
        </div>
      </div>
    );
  }, [mode]);

  // ✅ FIX: button text showing "SFX"
  // That typically happens if older code used "SFX" label.
  // Here we always display SOUND ON/OFF.
  const soundLabel = soundOn ? "SOUND ON" : "SOUND OFF";

  return (
    <div className={`gameWrap ${clutch ? "clutch" : ""}`}>
      {toast ? <div className="toast">{toast}</div> : null}

      <div className="gameTop">
        {headerLeft}

        <div className="hudMid">
          <div className={`comboPill ${combo > 0 ? "pulse" : ""}`} title="Keep answering fast to hold your combo">
            <div className="comboLabel">Combo</div>
            <div className="comboValue">{combo}</div>
            <div className="comboMult">{multDisplay}</div>
          </div>

          <div className="roundPill">
            <div className="roundDot" />
            <div>{roundIndex}/{sentencesPerRun}</div>
          </div>

          <div className="hearts" title="Lives">
            <div className={`heart ${hearts >= 1 ? "on" : "off"}`}>❤</div>
            <div className={`heart ${hearts >= 2 ? "on" : "off"}`}>❤</div>
            <div className={`heart ${hearts >= 3 ? "on" : "off"}`}>❤</div>
          </div>
        </div>

        <div className="hudRight">
          <div className="soundPill">
            <button
              className="pillBtn"
              onClick={() => {
                // ✅ resume audio on toggle (Safari/Chrome policy)
                try { audioRef.current?.resume?.(); } catch {}
                setSoundOn(s => !s);
              }}
              type="button"
            >
              {soundLabel}
            </button>

            <input
              className="vol"
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={vol}
              onChange={(e) => setVol(Number(e.target.value))}
            />
          </div>

          <button className="ghostBtn" onClick={onBack} type="button" title="Back to Dashboard">
            ← Dashboard
          </button>
        </div>
      </div>

      <div className="decayWrap" aria-hidden="true">
        <div className="decayTrack">
          <div className="decayFill" style={{ width: `${combo > 0 ? decayPct : 100}%` }} />
        </div>
      </div>

      <div className={`card gameCard ${lockedWrong ? "shake" : ""}`}>
        {loading ? (
          <div className="cardLoading">Loading…</div>
        ) : runOver ? (
          <div className="runOver">
            <div className="runTitle">RUN COMPLETE</div>
            <div className="runSub">
              {hearts <= 0 ? "You ran out of lives." : "Nice. Queue the next run?"}
            </div>

            <div className="runBtns">
              <button
                className="primaryBtn"
                disabled={busy}
                onClick={() => {
                  setHearts(3);
                  setCombo(0);
                  setRoundIndex(1);
                  setRunOver(false);
                  setEarnedFlash("");
                  loadNext();
                }}
                type="button"
              >
                PLAY AGAIN →
              </button>

              <button className="ghostBtn" onClick={onBack} type="button">
                Back to Dashboard
              </button>
            </div>
          </div>
        ) : !card ? (
          <div className="cardLoading">No card.</div>
        ) : (
          <>
            <div className="cardTopRow">
              <div className="modeTag">
                {mode === "text" ? "TEXT INPUT" : "MULTIPLE CHOICE"}
                <span className="modeTiny">• {card.level ? `L${card.level}` : "∞"}</span>
              </div>
              <div className="scoreTag">{busy ? "SAVING…" : (lockedWrong ? "TRY AGAIN" : "KEEP GOING")}</div>
            </div>

            <div className="sentence">
              <div className="spanish">{card.cloze}</div>
              {card.translation ? <div className="english">{card.translation}</div> : null}
            </div>

            {earnedFlash ? (
              // ✅ If you want it to last longer visually, change to:
              // <div className="earnedFlash slow big">{earnedFlash}</div>
              <div className="earnedFlash">{earnedFlash}</div>
            ) : null}

            {mode === "mc" ? (
              <div className="choicesGrid">
                {(card.choices || []).slice(0, 4).map((c, idx) => (
                  <button
                    key={`${c}-${idx}`}
                    className="choiceBtn"
                    disabled={busy}
                    onClick={() => pickChoice(c)}
                    type="button"
                  >
                    {c}
                  </button>
                ))}
              </div>
            ) : (
              <form className="textForm" onSubmit={submitText}>
                <input
                  className={`textInput ${lockedWrong ? "lockedWrong" : ""}`}
                  value={typed}
                  disabled={busy}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder="Type the missing word…"
                  autoFocus
                />
                <button className="primaryBtn" disabled={busy} type="submit">
                  Submit
                </button>
              </form>
            )}

            <div className="hintRow">
              {lockedWrong ? (
                <div className="hintBad">Incorrect — stay on this card until you get it.</div>
              ) : (
                <div className="hintGood">
                  {clutch ? "CLUTCH MODE: last life." : "Keep the combo alive. Faster = better."}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

