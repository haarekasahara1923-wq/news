"use client";

import { useMemo } from "react";
import type { GoonjDesign } from "../types";
import {
  goonjDesignToPolotnoJson,
  isPolotnoTrialEnabled,
} from "./converter";

export function PolotnoTrialAdapter({ design }: { design: GoonjDesign }) {
  const enabled = isPolotnoTrialEnabled();

  const converted = useMemo(() => {
    if (!enabled) return null;
    return goonjDesignToPolotnoJson(design);
  }, [enabled, design]);

  if (!enabled || !converted) {
    return null;
  }

  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-100">
      <div className="flex items-center justify-between">
        <span className="rounded bg-amber-500 px-2 py-0.5 font-bold text-slate-950">
          Polotno TRIAL, evaluation only
        </span>
        <span className="text-amber-300">
          Preview Environment Only • {converted.warnings.length} conversion notes
        </span>
      </div>
      {converted.warnings.length > 0 && (
        <ul className="mt-2 list-disc space-y-0.5 pl-4 text-amber-200/90">
          {converted.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}
      <pre className="mt-2 max-h-40 overflow-auto rounded bg-slate-950 p-2 font-mono text-[11px] text-slate-300">
        {JSON.stringify(converted.polotno, null, 2)}
      </pre>
    </div>
  );
}
