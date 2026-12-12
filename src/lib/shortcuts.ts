export type ShortcutActionId =
  | "playPause"
  | "split"
  | "holdTrim"
  | "addText"
  | "addSubtitle"
  | "addBadge"
  | "duplicate"
  | "undo"
  | "redo"
  | "save"
  | "bold"
  | "italic"
  | "underline";

export interface ShortcutBinding {
  id: ShortcutActionId;
  label: string;
  combo: string;
}

export const DEFAULT_VIDEO_SHORTCUTS: ShortcutBinding[] = [
  { id: "playPause", label: "Play / Pause", combo: "Space" },
  { id: "split", label: "Split Clip at Playhead", combo: "s" },
  { id: "holdTrim", label: "Hold to Trim / Cut Range", combo: "x" },
  { id: "addText", label: "Add Text Layer", combo: "t" },
  { id: "addSubtitle", label: "Add Subtitle", combo: "c" },
  { id: "addBadge", label: "Add Breaking Badge", combo: "b" },
  { id: "duplicate", label: "Duplicate Selected", combo: "Ctrl+d" },
  { id: "undo", label: "Undo", combo: "Ctrl+z" },
  { id: "redo", label: "Redo", combo: "Ctrl+y" },
  { id: "save", label: "Save Project", combo: "Ctrl+s" },
  { id: "bold", label: "Toggle Bold Text", combo: "Ctrl+b" },
  { id: "italic", label: "Toggle Italic Text", combo: "Ctrl+i" },
  { id: "underline", label: "Toggle Underline Text", combo: "Ctrl+u" },
];

export const DEFAULT_DESIGN_SHORTCUTS: ShortcutBinding[] = [
  { id: "addText", label: "Add Text Layer", combo: "t" },
  { id: "duplicate", label: "Duplicate Layer", combo: "Ctrl+d" },
  { id: "undo", label: "Undo", combo: "Ctrl+z" },
  { id: "redo", label: "Redo", combo: "Ctrl+y" },
  { id: "save", label: "Save Flyer", combo: "Ctrl+s" },
  { id: "bold", label: "Toggle Bold Text", combo: "Ctrl+b" },
  { id: "italic", label: "Toggle Italic Text", combo: "Ctrl+i" },
  { id: "underline", label: "Toggle Underline Text", combo: "Ctrl+u" },
];

export function loadShortcuts(
  storageKey: string,
  defaults: ShortcutBinding[]
): ShortcutBinding[] {
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as Record<string, string>;
    return defaults.map((d) => ({
      ...d,
      combo: typeof saved[d.id] === "string" && saved[d.id] ? saved[d.id] : d.combo,
    }));
  } catch {
    return defaults;
  }
}

export function saveShortcuts(storageKey: string, list: ShortcutBinding[]): void {
  if (typeof window === "undefined") return;
  try {
    const map: Record<string, string> = {};
    for (const item of list) map[item.id] = item.combo;
    window.localStorage.setItem(storageKey, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function formatKeyEventCombo(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  const key = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (!["Control", "Meta", "Alt", "Shift"].includes(key)) {
    parts.push(key);
  }
  return parts.join("+");
}

export function matchesShortcut(e: KeyboardEvent, combo: string): boolean {
  const parts = combo.split("+").map((p) => p.trim().toLowerCase());
  const needCtrl = parts.includes("ctrl");
  const needAlt = parts.includes("alt");
  const needShift = parts.includes("shift");
  const targetKey = parts[parts.length - 1] ?? "";
  const actualKey = (e.key === " " ? "space" : e.key).toLowerCase();

  return (
    (e.ctrlKey || e.metaKey) === needCtrl &&
    e.altKey === needAlt &&
    e.shiftKey === needShift &&
    actualKey === targetKey
  );
}
