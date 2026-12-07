"use client";

import React from "react";
import type {
  ChromaKey,
  ClipMotion,
  FilterPreset,
  TimelineClip,
  TransitionKind,
} from "@/lib/video-timeline/types";
import {
  FILTER_PRESETS,
  MOTION_OPTIONS,
  TRANSITION_OPTIONS,
} from "@/lib/video-timeline/effects";

const selectCls =
  "w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5 border-t border-slate-800 pt-2">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {title}
      </span>
      {children}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-0.5">
      <span className="flex justify-between text-slate-400">
        <span>{label}</span>
        <span className="font-mono text-slate-300">{value.toFixed(2)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full cursor-pointer"
      />
    </label>
  );
}

export function ClipEffectsPanel({
  clip,
  onUpdate,
  bgTolerance,
  onBgToleranceChange,
  onRemoveBackground,
  bgBusy,
}: {
  clip: TimelineClip;
  onUpdate: (patch: Partial<TimelineClip>) => void;
  bgTolerance: number;
  onBgToleranceChange: (v: number) => void;
  onRemoveBackground: () => void;
  bgBusy: boolean;
}) {
  const isMedia = clip.kind === "image" || clip.kind === "video";
  const isVisual = clip.kind !== "audio" && clip.kind !== "subtitle";
  if (!isVisual) return null;

  const hasFilter =
    (clip.filterPreset && clip.filterPreset !== "none") ||
    clip.brightness !== undefined ||
    clip.contrast !== undefined ||
    clip.saturation !== undefined ||
    !!clip.effectBlur;

  return (
    <>
      <Section title="Transitions">
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-slate-400">In</span>
            <select
              value={clip.transitionIn}
              onChange={(e) =>
                onUpdate({ transitionIn: e.target.value as TransitionKind })
              }
              className={selectCls}
            >
              {TRANSITION_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Out</span>
            <select
              value={clip.transitionOut}
              onChange={(e) =>
                onUpdate({ transitionOut: e.target.value as TransitionKind })
              }
              className={selectCls}
            >
              {TRANSITION_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Slider
          label="Transition length (s)"
          value={clip.transitionDurSec ?? 0.5}
          min={0.1}
          max={2}
          step={0.1}
          onChange={(v) => onUpdate({ transitionDurSec: v })}
        />
      </Section>

      <Section title="Motion / Animation">
        <select
          value={clip.motion ?? "none"}
          onChange={(e) => onUpdate({ motion: e.target.value as ClipMotion })}
          className={selectCls}
        >
          {MOTION_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </Section>

      <Section title="Filters & Effects">
        <div className="flex flex-wrap gap-1.5">
          {FILTER_PRESETS.map((p) => {
            const active = (clip.filterPreset ?? "none") === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onUpdate({ filterPreset: p.id as FilterPreset })}
                className={`rounded border px-2 py-1 text-[11px] ${
                  active
                    ? "border-cyan-500 bg-cyan-600/30 text-cyan-200"
                    : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <Slider
          label="Brightness"
          value={clip.brightness ?? 1}
          min={0.2}
          max={2}
          step={0.05}
          onChange={(v) => onUpdate({ brightness: v })}
        />
        <Slider
          label="Contrast"
          value={clip.contrast ?? 1}
          min={0.2}
          max={2}
          step={0.05}
          onChange={(v) => onUpdate({ contrast: v })}
        />
        <Slider
          label="Saturation"
          value={clip.saturation ?? 1}
          min={0}
          max={3}
          step={0.05}
          onChange={(v) => onUpdate({ saturation: v })}
        />
        <Slider
          label="Blur (px)"
          value={clip.effectBlur ?? 0}
          min={0}
          max={20}
          step={0.5}
          onChange={(v) => onUpdate({ effectBlur: v })}
        />
        {hasFilter && (
          <button
            type="button"
            onClick={() =>
              onUpdate({
                filterPreset: "none",
                brightness: undefined,
                contrast: undefined,
                saturation: undefined,
                effectBlur: undefined,
              })
            }
            className="rounded bg-slate-800 px-2 py-1 text-[11px] hover:bg-slate-700"
          >
            Reset effects
          </button>
        )}
      </Section>

      {isMedia && (
        <Section title="Background Remover">
          {clip.kind === "image" && (
            <div className="space-y-1.5 rounded border border-slate-800 bg-slate-950/50 p-2">
              <p className="text-[11px] text-slate-400">
                Removes a plain-colour background (found from the picture edges).
                Not an AI cut-out — busy backgrounds will not come off cleanly.
              </p>
              <Slider
                label="Tolerance"
                value={bgTolerance}
                min={0.03}
                max={0.6}
                step={0.01}
                onChange={onBgToleranceChange}
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={bgBusy}
                  onClick={onRemoveBackground}
                  className="rounded bg-fuchsia-700 px-2.5 py-1.5 font-semibold text-white hover:bg-fuchsia-600 disabled:opacity-50"
                >
                  {bgBusy ? "Removing..." : "Remove Background"}
                </button>
                {clip.originalSourceUrl && (
                  <button
                    type="button"
                    disabled={bgBusy}
                    onClick={() =>
                      onUpdate({
                        sourceUrl: clip.originalSourceUrl ?? clip.sourceUrl,
                        proxyUrl: clip.originalSourceUrl ?? clip.proxyUrl,
                        originalSourceUrl: undefined,
                      })
                    }
                    className="rounded bg-slate-800 px-2.5 py-1.5 hover:bg-slate-700"
                  >
                    Restore original
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="space-y-1.5 rounded border border-slate-800 bg-slate-950/50 p-2">
            <label className="block space-y-1">
              <span className="text-slate-400">
                Chroma Key (green / blue screen) — works on photo &amp; video
              </span>
              <select
                value={clip.chromaKey ?? "none"}
                onChange={(e) =>
                  onUpdate({ chromaKey: e.target.value as ChromaKey })
                }
                className={selectCls}
              >
                <option value="none">Off</option>
                <option value="green">Remove green screen</option>
                <option value="blue">Remove blue screen</option>
              </select>
            </label>
            {clip.chromaKey && clip.chromaKey !== "none" && (
              <Slider
                label="Strength"
                value={clip.chromaStrength ?? 0.5}
                min={0}
                max={1}
                step={0.05}
                onChange={(v) => onUpdate({ chromaStrength: v })}
              />
            )}
          </div>
        </Section>
      )}
    </>
  );
}
