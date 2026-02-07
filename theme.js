// client/src/theme.js
const THEME_KEY = "bc_theme";
const UNLOCK_KEY = "bc_unlocked_themes";
const LAST_LEVEL_KEY = "bc_last_level";

export const THEMES = [
  { id: "neon", name: "Neon Night" },
  { id: "crt", name: "CRT Green" },
  { id: "synth", name: "Synthwave" },
  { id: "cafe", name: "Study Café" },
  { id: "ember", name: "Ember" }
];

// level 1 starts with neon unlocked by default
export function getUnlockedThemes() {
  try {
    const raw = localStorage.getItem(UNLOCK_KEY);
    const arr = raw ? JSON.parse(raw) : ["neon"];
    if (!arr.includes("neon")) arr.unshift("neon");
    return arr;
  } catch {
    return ["neon"];
  }
}

export function unlockThemeByLevel(level) {
  // Unlock one new theme each level-up (rotating)
  const unlocked = new Set(getUnlockedThemes());
  const index = (Math.max(1, level) - 1) % THEMES.length;
  const themeId = THEMES[index].id;
  const beforeSize = unlocked.size;
  unlocked.add(themeId);
  const afterSize = unlocked.size;

  localStorage.setItem(UNLOCK_KEY, JSON.stringify([...unlocked]));
  return { themeId, newlyUnlocked: afterSize > beforeSize };
}

export function getSelectedTheme() {
  return localStorage.getItem(THEME_KEY) || "neon";
}

export function setSelectedTheme(themeId) {
  localStorage.setItem(THEME_KEY, themeId);
  applyTheme(themeId);
}

export function applyTheme(themeId) {
  document.documentElement.setAttribute("data-theme", themeId);
}

export function getLastLevel() {
  const n = Number(localStorage.getItem(LAST_LEVEL_KEY) || "1");
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

export function setLastLevel(level) {
  localStorage.setItem(LAST_LEVEL_KEY, String(level));
}
