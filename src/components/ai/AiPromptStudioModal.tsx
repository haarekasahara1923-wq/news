"use client";

import React, { useEffect, useRef, useState } from "react";
import { FileText, Link2, Mic, MicOff, Plus, Sparkles, Wand2, X } from "lucide-react";

interface AttachedPromptFile {
  name: string;
  mimeType: string;
  dataUrl?: string;
  textContent?: string;
}

export interface AiStudioResult {
  headline: string;
  subhead: string;
  script: string;
  ticker: string;
  bullets: string[];
  fetchedUrl?: string | null;
}

export interface AiStudioAction {
  id: string;
  label: string;
  variant?: "primary" | "secondary" | "emerald";
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function AiPromptStudioModal({
  open,
  title = "AI News Studio",
  subtitle = "Write a prompt, paste news/article link, or speak with Mic",
  actions,
  onClose,
  onApply,
}: {
  open: boolean;
  title?: string;
  subtitle?: string;
  actions: AiStudioAction[];
  onClose: () => void;
  onApply: (actionId: string, result: AiStudioResult) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [url, setUrl] = useState("");
  const [language, setLanguage] = useState<"hi" | "hinglish" | "en">("hi");
  const [tone, setTone] = useState<"serious" | "neutral" | "energetic">("serious");
  const [voiceLang, setVoiceLang] = useState<"hi-IN" | "en-IN">("hi-IN");
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiStudioResult | null>(null);
  const [attachment, setAttachment] = useState<AttachedPromptFile | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    if (!open && recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
    }
    return () => {
      if (recRef.current) {
        try {
          recRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [open]);

  if (!open) return null;

  const toggleVoiceMic = () => {
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError("Voice typing (Mic) is not supported in this browser. Please use Chrome/Android or type your prompt.");
      return;
    }

    setError(null);
    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const transcript = event.results[i]?.[0]?.transcript?.trim();
        if (transcript) parts.push(transcript);
      }
      const spoken = parts.join(" ").trim();
      if (spoken) {
        setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
      }
    };
    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error && ev.error !== "aborted") {
        setError(`Mic error: ${ev.error}. Check microphone permission.`);
      }
    };
    rec.onend = () => {
      setListening(false);
    };

    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      setError("Could not start microphone.");
    }
  };

  const handleAttachFile = async (file: File) => {
    setError(null);
    if (file.type.startsWith("image/")) {
      if (file.size > 5 * 1024 * 1024) {
        setError("Attached image must be under 5 MB.");
        return;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Failed to read image"));
        reader.readAsDataURL(file);
      });
      setAttachment({
        name: file.name,
        mimeType: file.type || "image/jpeg",
        dataUrl,
      });
      return;
    }

    try {
      const txt = await file.text();
      setAttachment({
        name: file.name,
        mimeType: file.type || "text/plain",
        textContent: txt.slice(0, 15000),
      });
    } catch {
      setError("Could not read attached file.");
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim() && !url.trim() && !attachment) {
      setError("Enter a prompt, attach an image/file (+), paste a link, or speak using the Mic.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          url: url.trim(),
          language,
          tone,
          attachment,
        }),
      });
      const data = (await res.json()) as { result?: AiStudioResult; error?: string };
      if (!res.ok || !data.result) {
        setError(data.error || "AI generation failed");
        return;
      }
      setResult(data.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-3 sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-xs text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">
              <Sparkles className="h-4 w-4 text-violet-400" />
              {title}
            </h2>
            <p className="text-[11px] text-slate-400">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
            aria-label="Close AI Studio"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {/* Prompt + Voice Mic */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-slate-300">
                Prompt / Copied News Text
              </span>
              <div className="flex items-center gap-1.5">
                <label
                  className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600"
                  title="Attach Image or Text File (+)"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Attach</span>
                  <input
                    type="file"
                    accept="image/*,.txt,.md,.csv,.srt,.vtt,.json"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleAttachFile(f);
                      e.target.value = "";
                    }}
                  />
                </label>
                <select
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as "hi-IN" | "en-IN")}
                  className="rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-[11px] text-slate-200"
                  title="Voice Mic Language"
                >
                  <option value="hi-IN">Mic: Hindi</option>
                  <option value="en-IN">Mic: English</option>
                </select>
                <button
                  type="button"
                  onClick={toggleVoiceMic}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold text-white ${
                    listening
                      ? "animate-pulse bg-rose-600 hover:bg-rose-500"
                      : "bg-violet-600 hover:bg-violet-500"
                  }`}
                >
                  {listening ? (
                    <>
                      <MicOff className="h-3.5 w-3.5" />
                      Stop Mic
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" />
                      Voice Prompt (Mic)
                    </>
                  )}
                </button>
              </div>
            </div>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Yahan prompt likhein, kisi news ko paste karein, + Attach se image/file lagayein, ya Mic dabakar bolkar batayein..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
            />
            {attachment && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-700/50 bg-emerald-950/30 px-2.5 py-1.5">
                <div className="flex min-w-0 items-center gap-2">
                  {attachment.dataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={attachment.dataUrl}
                      alt={attachment.name}
                      className="h-8 w-8 rounded object-cover"
                    />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0 text-emerald-400" />
                  )}
                  <span className="truncate text-[11px] text-emerald-200">
                    Attached: {attachment.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
                  title="Remove attachment"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          {/* News Article Link */}
          <label className="block space-y-1">
            <span className="flex items-center gap-1 font-medium text-slate-300">
              <Link2 className="h-3.5 w-3.5 text-sky-400" />
              News Link / URL (Optional)
            </span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/news-article..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </label>

          {/* Language & Tone + Generate */}
          <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1">
              <span className="block text-[11px] text-slate-400">Output Language</span>
              <select
                value={language}
                onChange={(e) =>
                  setLanguage(e.target.value as "hi" | "hinglish" | "en")
                }
                className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-white"
              >
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="hinglish">Hinglish</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-slate-400">Tone</span>
              <select
                value={tone}
                onChange={(e) =>
                  setTone(e.target.value as "serious" | "neutral" | "energetic")
                }
                className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-white"
              >
                <option value="serious">Breaking / Serious</option>
                <option value="neutral">Neutral / Factual</option>
                <option value="energetic">Energetic / Social</option>
              </select>
            </label>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 font-semibold text-white hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {loading ? "Generating..." : "Generate News Content"}
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-700/60 bg-rose-950/60 px-3 py-2 text-[11px] text-rose-200">
              {error}
            </div>
          )}

          {/* Generated Result Preview & Apply */}
          {result && (
            <div className="space-y-2.5 rounded-xl border border-violet-500/40 bg-slate-950/80 p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-violet-300">
                  Generated Content (Editable before inserting)
                </span>
                {result.fetchedUrl && (
                  <span className="max-w-[240px] truncate text-[10px] text-emerald-400">
                    Fetched: {result.fetchedUrl}
                  </span>
                )}
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">Headline</span>
                <input
                  type="text"
                  value={result.headline}
                  onChange={(e) =>
                    setResult({ ...result, headline: e.target.value })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">Subhead / Summary</span>
                <input
                  type="text"
                  value={result.subhead}
                  onChange={(e) =>
                    setResult({ ...result, subhead: e.target.value })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">News Script / Body</span>
                <textarea
                  rows={3}
                  value={result.script}
                  onChange={(e) =>
                    setResult({ ...result, script: e.target.value })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-900 p-2 text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">Breaking Ticker</span>
                <input
                  type="text"
                  value={result.ticker}
                  onChange={(e) =>
                    setResult({ ...result, ticker: e.target.value })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              <div className="flex flex-wrap gap-2 pt-1">
                {actions.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onApply(act.id, result)}
                    className={`rounded-lg px-3 py-1.5 font-semibold text-white ${
                      act.variant === "emerald"
                        ? "bg-emerald-600 hover:bg-emerald-500"
                        : act.variant === "secondary"
                        ? "bg-slate-700 hover:bg-slate-600"
                        : "bg-blue-600 hover:bg-blue-500"
                    }`}
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
