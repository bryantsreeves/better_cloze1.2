import { useMemo, useState } from "react";
import api from "./api";

const COUNTRIES = [
  "United States",
  "Canada",
  "Mexico",
  "United Kingdom",
  "Spain",
  "Colombia",
  "Argentina",
  "Chile",
];

export default function Auth({ onAuthed }) {
  const [tab, setTab] = useState("signup"); // "signup" | "login"
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // signup
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("United States");
  const [password, setPassword] = useState("");
  const [ageOk, setAgeOk] = useState(true);

  // login
  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");

  const canSignup = useMemo(() => {
    return username.trim().length >= 2 && email.trim().includes("@") && password.length >= 6 && ageOk;
  }, [username, email, password, ageOk]);

  const canLogin = useMemo(() => {
    return loginId.trim().length >= 2 && loginPw.length >= 6;
  }, [loginId, loginPw]);

  async function doSignup(e) {
    e.preventDefault();
    if (!canSignup || busy) return;
    setErr("");
    setBusy(true);
    try {
      await api.register({
        username: username.trim(),
        email: email.trim(),
        password,
        country,
        ageOk: !!ageOk,
      });
      await onAuthed?.();
    } catch (ex) {
      setErr(ex?.message || "Failed to create account.");
    } finally {
      setBusy(false);
    }
  }

  async function doLogin(e) {
    e.preventDefault();
    if (!canLogin || busy) return;
    setErr("");
    setBusy(true);
    try {
      await api.login({
        login: loginId.trim(),
        password: loginPw,
      });
      await onAuthed?.();
    } catch (ex) {
      setErr(ex?.message || "Login failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="authWrap">
      <div className="authHeader">
        <div className="authBrand">
          <div className="brandTitle">Better Cloze</div>
          <div className="brandSub">
            <span className="rankPill">Your new addiction 🕹️</span>
            <span className="mutedDot">•</span>
            <span className="mutedText">Fast streaks</span>
            <span className="mutedDot">•</span>
            <span className="mutedText">Real progress</span>
          </div>
        </div>
      </div>

      <div className="authGrid">
        <div className="authCard">
          <div className="authTitle">{tab === "signup" ? "Sign up" : "Log in"}</div>
          <div className="authSub">
            {tab === "signup" ? "Sign up and play for free!" : "Welcome back. Keep the streak alive."}
          </div>

          <div className="authTabs">
            <button className={`authTab ${tab === "signup" ? "on" : ""}`} onClick={() => setTab("signup")}>
              Sign up
            </button>
            <button className={`authTab ${tab === "login" ? "on" : ""}`} onClick={() => setTab("login")}>
              Log in
            </button>
          </div>

          {err ? <div className="authError">{err}</div> : null}

          {tab === "signup" ? (
            <form onSubmit={doSignup} className="authForm">
              <label className="authLabel">Username</label>
              <input className="authInput" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Bryant" />

              <label className="authLabel">Email</label>
              <input className="authInput" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" />

              <label className="authLabel">Password (6 characters minimum)</label>
              <input className="authInput" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" />

              <label className="authLabel">Country</label>
              <select className="authSelect" value={country} onChange={(e) => setCountry(e.target.value)}>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <label className="authCheckRow">
                <input type="checkbox" checked={ageOk} onChange={(e) => setAgeOk(e.target.checked)} />
                <span>I am at least 16 years old</span>
              </label>

              <button className="primaryBtn authCta" type="submit" disabled={!canSignup || busy}>
                {busy ? "Creating…" : "Create account →"}
              </button>
            </form>
          ) : (
            <form onSubmit={doLogin} className="authForm">
              <label className="authLabel">Email or Username</label>
              <input className="authInput" value={loginId} onChange={(e) => setLoginId(e.target.value)} placeholder="you@email.com or Bryant" />

              <label className="authLabel">Password</label>
              <input className="authInput" type="password" value={loginPw} onChange={(e) => setLoginPw(e.target.value)} placeholder="••••••" />

              <button className="primaryBtn authCta" type="submit" disabled={!canLogin || busy}>
                {busy ? "Logging in…" : "Log in →"}
              </button>
            </form>
          )}
        </div>

        <div className="authSide">
          <div className="authSideCard">
            <div className="authSideTitle">Why this feels addictive</div>
            <div className="authBullets">
              <div className="authBullet">🔥 Combo multiplier rewards streaks</div>
              <div className="authBullet">❤️ 3 lives per run (Ghost Mode = 1)</div>
              <div className="authBullet">🎯 Choose run length + mode before you enter</div>
            </div>
            <div className="authTip">Tip: Text Input is harder but doubles points.</div>
          </div>
        </div>
      </div>
    </div>
  );
}

