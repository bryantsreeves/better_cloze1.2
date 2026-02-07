// client/src/components/UserMenu.jsx
import { useEffect, useMemo, useRef, useState } from "react";

function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const a = parts[0][0] || "?";
  const b = (parts[1]?.[0] || parts[0]?.[1] || "").toUpperCase();
  return (a + b).toUpperCase();
}

export default function UserMenu({ me, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const style = useMemo(() => {
    const h = (me?.username || me?.name || "u").length * 33;
    return { background: `linear-gradient(135deg, rgba(124,240,255,0.9), rgba(56,210,106,0.9))` };
  }, [me]);

  const username = me?.username || me?.name || "Player";

  useEffect(() => {
    function onDoc(e) {
      if (!ref.current) return;
      if (!ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="userMenu" ref={ref}>
      <button className="avatarBtn" onClick={() => setOpen((o) => !o)} title="Account">
        <div className="avatarSmall" style={style}>{initials(username)}</div>
        <div className="avatarName">{username}</div>
      </button>

      {open && (
        <div className="menuDrop">
          <div className="menuTitle">Account</div>
          <div className="muted small menuLine">Logged in as <b>{username}</b></div>
          <div className="menuDivider" />
          <button className="menuItem danger" onClick={onLogout}>Log out</button>
        </div>
      )}
    </div>
  );
}
