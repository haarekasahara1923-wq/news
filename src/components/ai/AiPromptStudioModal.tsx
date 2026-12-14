"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  FileText,
  Hash,
  Link2,
  Mic,
  MicOff,
  Plus,
  ScrollText,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";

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

interface AiScriptResult {
  headline: string;
  anchorIntro: string;
  spokenScript: string;
  screenText: string;
  outro: string;
  fetchedUrl?: string | null;
}

interface AiHashtagsResult {
  hashtags: string[];
  keywords: string[];
  socialCaption: string;
  fetchedUrl?: string | null;
}

function getDefaultDateDay(): string {
  try {
    return new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return "";
  }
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
  const [showScriptForm, setShowScriptForm] = useState(false);
  const [scriptDateDay, setScriptDateDay] = useState<string>(() => getDefaultDateDay());
  const [scriptLocation, setScriptLocation] = useState("");
  const [scriptFormat, setScriptFormat] = useState<
    "bulletin" | "ground_report" | "reel_60s" | "explainer"
  >("bulletin");
  const [scriptReporter, setScriptReporter] = useState("");
  const [scriptContent, setScriptContent] = useState("");
  const [scriptQuote, setScriptQuote] = useState("");
  const [scriptLoading, setScriptLoading] = useState(false);
  const [scriptResult, setScriptResult] = useState<AiScriptResult | null>(null);
  const [hashtagsLoading, setHashtagsLoading] = useState(false);
  const [hashtagsResult, setHashtagsResult] = useState<AiHashtagsResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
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

  const copyText = async (key: string, text: string) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      setError("Could not copy to clipboard.");
    }
  };

  const handleOpenScriptForm = () => {
    setError(null);
    if (!scriptContent.trim() && prompt.trim()) {
      setScriptContent(prompt.trim());
    }
    setShowScriptForm((prev) => !prev);
  };

  const handleGenerateScript = async () => {
    const contentToUse = (scriptContent || prompt).trim();
    if (!contentToUse && !url.trim() && !attachment) {
      setError("Please enter news content/facts, attach an image/file, or paste a news link.");
      return;
    }
    setScriptLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "script",
          prompt: prompt.trim(),
          url: url.trim(),
          language,
          tone,
          scriptDetails: {
            dateDay: scriptDateDay.trim(),
            location: scriptLocation.trim(),
            format: scriptFormat,
            reporterName: scriptReporter.trim(),
            content: contentToUse,
            quote: scriptQuote.trim(),
          },
          attachment,
        }),
      });
      const data = (await res.json()) as {
        scriptResult?: AiScriptResult;
        error?: string;
      };
      if (!res.ok || !data.scriptResult) {
        setError(data.error || "Script generation failed");
        return;
      }
      setScriptResult(data.scriptResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setScriptLoading(false);
    }
  };

  const handleGenerateHashtags = async () => {
    const contentToUse = (prompt || scriptContent).trim();
    if (!contentToUse && !url.trim() && !attachment) {
      setError("Enter news prompt/content first to generate hashtags and keywords.");
      return;
    }
    setHashtagsLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "hashtags",
          prompt: contentToUse,
          url: url.trim(),
          language,
          tone,
          attachment,
        }),
      });
      const data = (await res.json()) as {
        hashtagsResult?: AiHashtagsResult;
        error?: string;
      };
      if (!res.ok || !data.hashtagsResult) {
        setError(data.error || "Hashtag & keyword generation failed");
        return;
      }
      setHashtagsResult(data.hashtagsResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setHashtagsLoading(false);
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
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleOpenScriptForm}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 font-semibold transition ${
                  showScriptForm
                    ? "border-amber-400 bg-amber-600/30 text-amber-200"
                    : "border-amber-500/50 bg-amber-600/20 text-amber-300 hover:bg-amber-600/30"
                }`}
              >
                <ScrollText className="h-3.5 w-3.5" />
                AI Script Writer
              </button>
              <button
                type="button"
                onClick={handleGenerateHashtags}
                disabled={hashtagsLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-600/20 px-3 py-2 font-semibold text-sky-300 hover:bg-sky-600/30 disabled:opacity-50"
              >
                <Hash className="h-3.5 w-3.5" />
                {hashtagsLoading ? "Generating..." : "Hashtags & Keywords"}
              </button>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 font-semibold text-white hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50"
              >
                <Wand2 className="h-3.5 w-3.5" />
                {loading ? "Generating..." : "Generate News Content"}
              </button>
            </div>
          </div>

          {/* AI Script Writer Editable Form */}
          {showScriptForm && (
            <div className="space-y-2.5 rounded-xl border border-amber-500/40 bg-slate-950/90 p-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-amber-300">
                  <ScrollText className="h-3.5 w-3.5" />
                  AI Script Writer — News Details Form (Editable)
                </span>
                <button
                  type="button"
                  onClick={() => setShowScriptForm(false)}
                  className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                >
                  Hide
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-400">
                    Date &amp; Day of News
                  </span>
                  <input
                    type="text"
                    value={scriptDateDay}
                    onChange={(e) => setScriptDateDay(e.target.value)}
                    placeholder="e.g. 14 December 2026, Monday"
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white focus:border-amber-500 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-400">
                    Place / Location
                  </span>
                  <input
                    type="text"
                    value={scriptLocation}
                    onChange={(e) => setScriptLocation(e.target.value)}
                    placeholder="e.g. Jaipur, Rajasthan / Sector 14"
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white focus:border-amber-500 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-400">
                    Script Format
                  </span>
                  <select
                    value={scriptFormat}
                    onChange={(e) =>
                      setScriptFormat(
                        e.target.value as
                          | "bulletin"
                          | "ground_report"
                          | "reel_60s"
                          | "explainer"
                      )
                    }
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white focus:border-amber-500 focus:outline-none"
                  >
                    <option value="bulletin">Breaking News / Studio Bulletin</option>
                    <option value="ground_report">Ground Report (PTC + Visuals)</option>
                    <option value="reel_60s">60-Second Reel / Short</option>
                    <option value="explainer">Anchor Explainer</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-slate-400">
                    Reporter / Anchor / Channel (Optional)
                  </span>
                  <input
                    type="text"
                    value={scriptReporter}
                    onChange={(e) => setScriptReporter(e.target.value)}
                    placeholder="e.g. Rahul Sharma / My Portal"
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white focus:border-amber-500 focus:outline-none"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">
                  News Content / Key Facts (Kya hua hai?)
                </span>
                <textarea
                  rows={3}
                  value={scriptContent}
                  onChange={(e) => setScriptContent(e.target.value)}
                  placeholder="Yahan news ki main jankari likhein (kya hua, kab hua, kaun shamil tha, kya action liya gaya)..."
                  className="w-full rounded border border-slate-700 bg-slate-900 p-2 text-white focus:border-amber-500 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">
                  Official Quote / Byte (Optional)
                </span>
                <input
                  type="text"
                  value={scriptQuote}
                  onChange={(e) => setScriptQuote(e.target.value)}
                  placeholder="e.g. SP ne bataya ki jaanch jaari hai..."
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white focus:border-amber-500 focus:outline-none"
                />
              </label>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleGenerateScript}
                  disabled={scriptLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-1.5 font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                >
                  <ScrollText className="h-3.5 w-3.5" />
                  {scriptLoading ? "Writing Script..." : "Generate News Script"}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-700/60 bg-rose-950/60 px-3 py-2 text-[11px] text-rose-200">
              {error}
            </div>
          )}

          {/* Generated Script Writer Output */}
          {scriptResult && (
            <div className="space-y-2.5 rounded-xl border border-amber-500/40 bg-slate-950/85 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-amber-300">
                  <ScrollText className="h-3.5 w-3.5" />
                  AI News Script (Kya Bolna Hai &amp; Kya Likhna Hai)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "spoken-script",
                        [
                          scriptResult.anchorIntro,
                          scriptResult.spokenScript,
                          scriptResult.outro,
                        ]
                          .filter(Boolean)
                          .join("\n\n")
                      )
                    }
                    className="inline-flex items-center gap-1 rounded bg-amber-600/30 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-600/50"
                  >
                    {copiedKey === "spoken-script" ? (
                      <>
                        <Check className="h-3 w-3" /> Copied Spoken
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy Kya Bolna Hai
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        "screen-text",
                        [scriptResult.headline, scriptResult.screenText]
                          .filter(Boolean)
                          .join("\n\n")
                      )
                    }
                    className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    {copiedKey === "screen-text" ? (
                      <>
                        <Check className="h-3 w-3" /> Copied Text
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy Kya Likhna Hai
                      </>
                    )}
                  </button>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">
                  Headline (Kya Likhna Hai)
                </span>
                <input
                  type="text"
                  value={scriptResult.headline}
                  onChange={(e) =>
                    setScriptResult({ ...scriptResult, headline: e.target.value })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-amber-300/90">
                  1. Anchor Intro / Opening Hook (Kya Bolna Hai)
                </span>
                <textarea
                  rows={2}
                  value={scriptResult.anchorIntro}
                  onChange={(e) =>
                    setScriptResult({
                      ...scriptResult,
                      anchorIntro: e.target.value,
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-900 p-2 text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-amber-300/90">
                  2. Full Spoken / Teleprompter Script (Kya Bolna Hai)
                </span>
                <textarea
                  rows={4}
                  value={scriptResult.spokenScript}
                  onChange={(e) =>
                    setScriptResult({
                      ...scriptResult,
                      spokenScript: e.target.value,
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-900 p-2 text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-sky-300/90">
                  3. Screen Text / Lower-Third / Ticker (Kya Likhna Hai)
                </span>
                <textarea
                  rows={3}
                  value={scriptResult.screenText}
                  onChange={(e) =>
                    setScriptResult({
                      ...scriptResult,
                      screenText: e.target.value,
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-900 p-2 text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-amber-300/90">
                  4. Closing / Sign-off (Kya Bolna Hai)
                </span>
                <input
                  type="text"
                  value={scriptResult.outro}
                  onChange={(e) =>
                    setScriptResult({ ...scriptResult, outro: e.target.value })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>

              {actions.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {actions.map((act) => (
                    <button
                      key={`script-${act.id}`}
                      type="button"
                      onClick={() =>
                        onApply(act.id, {
                          headline: scriptResult.headline,
                          subhead: [scriptLocation, scriptDateDay]
                            .filter(Boolean)
                            .join(" • "),
                          script: [
                            scriptResult.anchorIntro,
                            scriptResult.spokenScript,
                            scriptResult.outro,
                          ]
                            .filter(Boolean)
                            .join("\n\n"),
                          ticker: scriptResult.screenText,
                          bullets: [],
                          fetchedUrl: scriptResult.fetchedUrl,
                        })
                      }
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
              )}
            </div>
          )}

          {/* Generated Hashtags & Keywords */}
          {hashtagsResult && (
            <div className="space-y-2.5 rounded-xl border border-sky-500/40 bg-slate-950/85 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-sky-300">
                  <Hash className="h-3.5 w-3.5" />
                  Hashtags &amp; SEO Keywords
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      copyText("hashtags", hashtagsResult.hashtags.join(" "))
                    }
                    className="inline-flex items-center gap-1 rounded bg-sky-600/30 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-600/50"
                  >
                    {copiedKey === "hashtags" ? (
                      <>
                        <Check className="h-3 w-3" /> Copied Hashtags
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy All Hashtags
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyText("keywords", hashtagsResult.keywords.join(", "))
                    }
                    className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    {copiedKey === "keywords" ? (
                      <>
                        <Check className="h-3 w-3" /> Copied Keywords
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy All Keywords
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-slate-400">
                  Hashtags (Tap to copy individual or use Copy All)
                </span>
                <div className="flex flex-wrap gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 p-2">
                  {hashtagsResult.hashtags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => copyText(`tag-${tag}`, tag)}
                      className="rounded-full border border-sky-500/40 bg-sky-950/60 px-2.5 py-0.5 text-[11px] text-sky-200 hover:bg-sky-800/60"
                      title="Click to copy hashtag"
                    >
                      {copiedKey === `tag-${tag}` ? `✓ ${tag}` : tag}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-slate-400">
                  SEO Keywords / Tags (Comma separated)
                </span>
                <textarea
                  rows={2}
                  value={hashtagsResult.keywords.join(", ")}
                  onChange={(e) =>
                    setHashtagsResult({
                      ...hashtagsResult,
                      keywords: e.target.value
                        .split(",")
                        .map((k) => k.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded border border-slate-700 bg-slate-900 p-2 text-slate-100"
                />
              </div>

              {hashtagsResult.socialCaption && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      Ready Social Caption
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          "caption-tags",
                          `${hashtagsResult.socialCaption}\n\n${hashtagsResult.hashtags.join(" ")}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded bg-emerald-700/40 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-700/60"
                    >
                      {copiedKey === "caption-tags" ? (
                        <>
                          <Check className="h-3 w-3" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy Caption + Hashtags
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={hashtagsResult.socialCaption}
                    onChange={(e) =>
                      setHashtagsResult({
                        ...hashtagsResult,
                        socialCaption: e.target.value,
                      })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-900 p-2 text-slate-100"
                  />
                </div>
              )}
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
