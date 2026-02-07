import { useEffect, useMemo, useState } from "react";
import api from "./api";
import Auth from "./Auth";
import Dashboard from "./Dashboard";
import Game from "./Game";

function makeRunId() {
  // >= 3 chars, unique enough for sessions
  return `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [me, setMe] = useState(null);
  const [page, setPage] = useState("loading"); // loading | auth | dash | game
  const [runConfig, setRunConfig] = useState(null);
  const [runId, setRunId] = useState("");

  async function loadMe() {
    try {
      const data = await api.me();
      setMe(data?.me || data);
      setPage("dash");
    } catch {
      setMe(null);
      setPage("auth");
    }
  }

  useEffect(() => {
    loadMe();
  }, []);

  const startRun = (cfg) => {
    setRunConfig(cfg);
    const id = makeRunId();
    setRunId(id);
    setPage("game");
  };

  const logout = () => {
    api.logout();
    setMe(null);
    setRunConfig(null);
    setRunId("");
    setPage("auth");
  };

  const backToDash = () => {
    setPage("dash");
  };

  const content = useMemo(() => {
    if (page === "loading") return <div style={{ padding: 20 }}>Loading…</div>;

    if (page === "auth") {
      return (
        <Auth
          onAuthed={(user) => {
            setMe(user);
            setPage("dash");
          }}
        />
      );
    }

    if (page === "dash") {
      return <Dashboard me={me} onStartRun={startRun} onLogout={logout} />;
    }

    if (page === "game") {
      return (
        <Game
          me={me}
          runConfig={runConfig}
          runId={runId}
          onBack={backToDash}
        />
      );
    }

    return null;
  }, [page, me, runConfig, runId]);

  return content;
}
