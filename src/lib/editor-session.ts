export const LAST_EDITOR_ROUTE_KEY = "goonj-last-editor-route";
const SESSION_ALIVE_KEY = "goonj-editor-session-alive";
const MAX_RESUME_AGE_MS = 4 * 60 * 60 * 1000; // 4 hours

export interface LastEditorRoute {
  url: string;
  label: string;
  savedAt: number;
}

export function markEditorSessionAlive(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_ALIVE_KEY, "1");
  } catch {
    // ignore storage errors
  }
}

export function isEditorSessionAlive(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.sessionStorage.getItem(SESSION_ALIVE_KEY) === "1";
  } catch {
    return true;
  }
}

export function saveLastEditorRoute(url: string, label: string): void {
  if (typeof window === "undefined") return;
  try {
    const payload: LastEditorRoute = { url, label, savedAt: Date.now() };
    window.localStorage.setItem(LAST_EDITOR_ROUTE_KEY, JSON.stringify(payload));
    markEditorSessionAlive();
  } catch {
    // ignore storage errors
  }
}

export function clearLastEditorRoute(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LAST_EDITOR_ROUTE_KEY);
  } catch {
    // ignore
  }
}

export function loadLastEditorRoute(): LastEditorRoute | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAST_EDITOR_ROUTE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastEditorRoute>;
    if (!parsed?.url || typeof parsed.savedAt !== "number") return null;
    if (Date.now() - parsed.savedAt > MAX_RESUME_AGE_MS) {
      window.localStorage.removeItem(LAST_EDITOR_ROUTE_KEY);
      return null;
    }
    return {
      url: parsed.url,
      label: parsed.label || "Last Editing Session",
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function saveEditorDraft<T>(key: string, payload: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
}

export function loadEditorDraft<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
