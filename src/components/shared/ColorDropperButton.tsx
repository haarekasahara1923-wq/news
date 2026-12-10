"use client";

import React, { useState } from "react";
import { Pipette } from "lucide-react";

export function ColorDropperButton({
  onPick,
  onStatus,
  className = "",
  title = "Pick color from screen (Eyedropper)",
}: {
  onPick: (hex: string) => void;
  onStatus?: (msg: string) => void;
  className?: string;
  title?: string;
}) {
  const [picking, setPicking] = useState(false);

  const handleDropper = async () => {
    const win = window as unknown as {
      EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
    };
    if (!win.EyeDropper) {
      onStatus?.(
        "Eyedropper is supported in Chrome/Edge desktop. On mobile, use the color picker box."
      );
      return;
    }
    setPicking(true);
    try {
      const dropper = new win.EyeDropper();
      const result = await dropper.open();
      if (result?.sRGBHex) {
        onPick(result.sRGBHex);
        onStatus?.(`Picked color ${result.sRGBHex}`);
      }
    } catch {
      // user cancelled eyedropper
    } finally {
      setPicking(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDropper}
      disabled={picking}
      title={title}
      className={
        className ||
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-slate-700 bg-slate-800 text-sky-300 hover:bg-slate-700 hover:text-white disabled:opacity-50"
      }
    >
      <Pipette className="h-3.5 w-3.5" />
    </button>
  );
}
