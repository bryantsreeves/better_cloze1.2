import { useMemo, useState } from "react";

export default function PlayConfigModal({ onClose, onStart }) {
  const [sentences, setSentences] = useState(10); // 10 default like Clozemaster
  const [mode, setMode] = useState("mc"); // mc = multiple choice, text = text input
  const [skill, setSkill] = useState("vocab"); // just UI for now

  const modeInfo = useMemo(() => {
    if (mode === "text") return { name: "Text Input (Difficult)", desc: "Harder. 2x points. True grind." };
    return { name: "Multiple Choice (Easy)", desc: "Faster. Cleaner. Great for combos." };
  }, [mode]);

  function start() {
    onStart?.({
      sentencesPerRun: sentences,
      mode,     // "mc" | "text"
      skill     // "vocab" | "listening" | "speaking" (UI only unless you wired it)
    });
  }

  return (
    <div className="modalOverlay" onMouseDown={onClose}>
      <div className="modalCard" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalTop">
          <div>
            <div className="modalTitle">Play</div>
            <div className="modalSub">Commit to your run settings before you enter.</div>
          </div>

          <button className="modalX" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {/* Skill */}
        <div className="modalSection">
          <div className="modalLabel">Skill</div>
          <div className="segRow">
            <button
              className={`segBtn ${skill === "vocab" ? "on" : ""}`}
              onClick={() => setSkill("vocab")}
              type="button"
            >
              Vocabulary
            </button>
            <button
              className={`segBtn ${skill === "listening" ? "on" : ""}`}
              onClick={() => setSkill("listening")}
              type="button"
            >
              Listening
            </button>
            <button
              className={`segBtn ${skill === "speaking" ? "on" : ""}`}
              onClick={() => setSkill("speaking")}
              type="button"
            >
              Speaking
            </button>
          </div>
        </div>

        {/* Sentences per round */}
        <div className="modalSection">
          <div className="modalLabel">Sentences per round</div>
          <div className="segRow">
            {[5, 10, 20].map((n) => (
              <button
                key={n}
                className={`segBtn ${sentences === n ? "on" : ""}`}
                onClick={() => setSentences(n)}
                type="button"
              >
                {n}
              </button>
            ))}
          </div>
          <div className="modalHint">Tip: longer runs = bigger streak pressure = bigger dopamine.</div>
        </div>

        {/* Mode */}
        <div className="modalSection">
          <div className="modalLabel">Mode</div>
          <div className="modeRow">
            <button
              className={`modeCard ${mode === "mc" ? "on" : ""}`}
              onClick={() => setMode("mc")}
              type="button"
            >
              <div className="modeName">Multiple Choice (Easy)</div>
              <div className="modeDesc">Quick reps. Great for building a combo.</div>
            </button>

            <button
              className={`modeCard ${mode === "text" ? "on" : ""}`}
              onClick={() => setMode("text")}
              type="button"
            >
              <div className="modeName">Text Input (Difficult)</div>
              <div className="modeDesc">Harder. Cleaner learning. 2x points.</div>
            </button>
          </div>
          <div className="modalHint">
            Selected: <b>{modeInfo.name}</b> — {modeInfo.desc}
          </div>
        </div>

        <div className="modalBottom">
          <button className="ghostBtn" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primaryBtn" onClick={start} type="button">
            Start Run →
          </button>
        </div>
      </div>
    </div>
  );
}

