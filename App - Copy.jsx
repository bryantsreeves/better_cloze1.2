import { useEffect, useState } from "react";
import api from "./api";

import Auth from "./Auth";
import Dashboard from "./Dashboard";
import Game from "./Game";

function newRunId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `run_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  }
}

export default function App() {
  const [me, setMe] = useState(null);
  const [screen, setScreen] = useState(api.getToken() ? "dashboard" : "auth");
  const [run, setRun] = useState(null);

  async function loadMe() {
    try {
      const data = await api.me();
      setMe(data.user);
      setScreen("dashboard");
    } catch {
      api.logout();
      setMe(null);
      setRun(null);
      setScreen("auth");
    }
  }

  useEffect(() => {
    if (api.getToken()) loadMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onAuthed() {
    await loadMe();
  }

  function logout() {
    api.logout();
    setMe(null);
    setRun(null);
    setScreen("auth");
  }

  function startRun(cfg) {
    const r = {
      runId: newRunId(),
      perRound: cfg?.perRound ?? 10,
      mode: cfg?.mode ?? "mc",
      skill: cfg?.skill ?? "Vocabulary",
      lang: "es",
      startedAt: Date.now(),
    };
    setRun(r);
    setScreen("game");
  }

  function exitGame() {
    setRun(null);
    setScreen("dashboard");
  }

  if (screen === "auth") {
    return <Auth onAuthed={onAuthed} />;
  }

  if (screen === "game") {
    return <Game run={run} onExit={exitGame} />;
  }

  return <Dashboard me={me} onStartRun={startRun} onLogout={logout} />;
}
