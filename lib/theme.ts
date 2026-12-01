export const THEME_STORAGE_KEY = "aide-os-theme";
export const DEFAULT_THEME_ID = "sage";

export const THEME_PRESETS = [
  {
    id: "sage",
    label: "鼠尾草",
    description: "清新柔和的綠色",
    preview: { canvas: "#f3f6f2", primary: "#225c4b", secondary: "#e7efe9" },
  },
  {
    id: "ocean",
    label: "海洋",
    description: "清爽明亮的藍色",
    preview: { canvas: "#eef5fa", primary: "#205d80", secondary: "#dcebf3" },
  },
  {
    id: "plum",
    label: "梅紫",
    description: "柔和沉穩的紫色",
    preview: { canvas: "#fbf5f8", primary: "#734464", secondary: "#f0e2ec" },
  },
  {
    id: "night",
    label: "夜幕",
    description: "適合低光環境的深色",
    preview: { canvas: "#141c18", primary: "#5fb89c", secondary: "#2e4137" },
  },
] as const;

export type ThemeId = (typeof THEME_PRESETS)[number]["id"];
type ThemeStorage = Pick<Storage, "getItem">;
type ThemeRoot = Pick<HTMLElement, "setAttribute">;

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && THEME_PRESETS.some((theme) => theme.id === value);
}

export function getThemePreset(value: unknown) {
  return THEME_PRESETS.find((theme) => theme.id === value) ?? THEME_PRESETS[0];
}

/** Read a saved preset without accessing browser APIs during server rendering. */
export function readTheme(storage?: ThemeStorage): ThemeId {
  try {
    const source = storage ?? (typeof window === "undefined" ? undefined : window.localStorage);
    const value = source?.getItem(THEME_STORAGE_KEY);
    return isThemeId(value) ? value : DEFAULT_THEME_ID;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

/** Set the document theme when a DOM is available. The optional root supports tests. */
export function applyTheme(value: unknown, root?: ThemeRoot): ThemeId {
  const theme = isThemeId(value) ? value : DEFAULT_THEME_ID;
  const target = root ?? (typeof document === "undefined" ? undefined : document.documentElement);
  target?.setAttribute("data-theme", theme);
  return theme;
}

/** Run from the root layout head so a saved theme is active before the first paint. */
export function getThemeBootstrapScript(): string {
  const allowedThemes = JSON.stringify(THEME_PRESETS.map((theme) => theme.id));
  const storageKey = JSON.stringify(THEME_STORAGE_KEY);
  const defaultTheme = JSON.stringify(DEFAULT_THEME_ID);
  return `(function(){var t=${defaultTheme};try{var v=localStorage.getItem(${storageKey});if(${allowedThemes}.indexOf(v)!==-1)t=v}catch{}document.documentElement.setAttribute("data-theme",t)})()`;
}
