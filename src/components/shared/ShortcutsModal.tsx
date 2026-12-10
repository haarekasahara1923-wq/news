"use client";

import React, { useEffect, useState } from "react";
import { Keyboard, RotateCcw, X } from "lucide-react";
import {
  type ShortcutActionId,
  type ShortcutBinding,
  formatKeyEventCombo,
} from "@/lib/shortcuts";

export function ShortcutsModal({
  open,
  title = "Keyboard Shortcuts Setup",
  shortcuts,
  defaults,
  onChange,
  onClose,
}: {
  open: boolean;
  title?: string;
  shortcuts: ShortcutBinding[];
  defaults: ShortcutBinding[];
  onChange: (next: ShortcutBinding[]) => void;
  onClose: () => void;
}) {
  const [capturingId, setCapturingId] = useState<ShortcutActionId | null>(null);

  useEffect(() => {
    if (!open || !capturingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setCapturingId(null);
        return;
      }
      if (["Control", "Meta", "Alt", "Shift"].includes(e.key)) return;
      const combo = formatKeyEventCombo(e);
      if (!combo) return;
      onChange(
        shortcuts.map((s) => (s.id === capturingId ? { ...s, combo } : s))
      );
      setCapturingId(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, capturingId, shortcuts, onChange]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-4 text-xs text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">
            <Keyboard className="h-4 w-4 text-sky-400" />
            {title}
          </h2>
          <button
            type="button"
            onClick={() => {
              setCapturingId(null);
              onClose();
            }}
            className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-[11px] text-slate-400">
          Kisi bhi shortcut button par click karein aur apni nayi key / combo (jaise{" "}
          <code className="text-sky-300">Ctrl+B</code> ya{" "}
          <code className="text-sky-300">K</code>) press karein.
        </p>

        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {shortcuts.map((item) => {
            const isCapturing = capturingId === item.id;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
              >
                <span className="font-medium text-slate-200">{item.label}</span>
                <button
                  type="button"
                  onClick={() => setCapturingId(isCapturing ? null : item.id)}
                  className={`min-w-[96px] rounded px-2.5 py-1 font-mono text-[11px] font-semibold ${
                    isCapturing
                      ? "animate-pulse bg-amber-600 text-white"
                      : "bg-slate-800 text-sky-300 hover:bg-slate-700"
                  }`}
                >
                  {isCapturing ? "Press key..." : item.combo}
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 pt-2">
          <button
            type="button"
            onClick={() => {
              setCapturingId(null);
              onChange(defaults);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-slate-300 hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={() => {
              setCapturingId(null);
              onClose();
            }}
            className="rounded-lg bg-blue-600 px-4 py-1.5 font-semibold text-white hover:bg-blue-500"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
