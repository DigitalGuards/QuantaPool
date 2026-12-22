/** Light or dark. Follows the system until the visitor picks one. */
export type Theme = "light" | "dark";

const KEY = "quantapool-theme";
const BAR = { light: "#f3f9fe", dark: "#080c16" } as const;

function stored(): Theme | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

export function currentTheme(): Theme {
  return document.documentElement.dataset["theme"] === "dark"
    ? "dark"
    : "light";
}

function apply(theme: Theme): void {
  document.documentElement.dataset["theme"] = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", BAR[theme]);
  for (const listener of listeners) listener();
}

const listeners = new Set<() => void>();
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* The choice then lasts for this visit. */
  }
  apply(theme);
}

/** Runs once at start; index.html has already set the first paint. */
export function startTheme(): void {
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  const follow = (): void => {
    apply(stored() ?? (system.matches ? "dark" : "light"));
  };
  follow();
  system.addEventListener("change", follow);
}
