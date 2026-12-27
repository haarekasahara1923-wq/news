"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Camera,
  Check,
  Copy,
  Film,
  Globe,
  KeyRound,
  Newspaper,
  Palette,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  clearLastEditorRoute,
  isEditorSessionAlive,
  loadLastEditorRoute,
  markEditorSessionAlive,
  type LastEditorRoute,
} from "@/lib/editor-session";

interface QuickActionHubProps {
  adminName: string;
  latestProjectId: string | null;
}

export function QuickActionHub({
  adminName,
}: QuickActionHubProps) {
  const router = useRouter();
  const [launching, setLaunching] = useState<"design" | "timeline" | null>(null);
  const [lastRoute, setLastRoute] = useState<LastEditorRoute | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [otpGenerating, setOtpGenerating] = useState(false);
  const [otpCode, setOtpCode] = useState<string | null>(null);
  const [otpCopied, setOtpCopied] = useState(false);

  const generate8hPasscode = async () => {
    setError(null);
    setOtpGenerating(true);
    setOtpCopied(false);
    try {
      const res = await fetch("/api/auth/one-time-passcode", {
        method: "POST",
      });
      const data = (await res.json()) as { code?: string; error?: string };
      if (!res.ok || !data.code) {
        throw new Error(data.error || "Failed to generate 8h access code");
      }
      setOtpCode(data.code);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not generate 8h access code"
      );
    } finally {
      setOtpGenerating(false);
    }
  };

  useEffect(() => {
    const reset = () => setLaunching(null);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  useEffect(() => {
    const saved = loadLastEditorRoute();
    if (saved) {
      if (!isEditorSessionAlive()) {
        markEditorSessionAlive();
        router.replace(saved.url);
        return;
      }
      const timer = window.setTimeout(() => setLastRoute(saved), 0);
      return () => window.clearTimeout(timer);
    }

    // Cross-device sync: if no local route exists on this device, fetch latest work for this login ID
    let cancelled = false;
    fetch("/api/video-projects?mine=1&limit=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            videoProjects?: Array<{
              id: string;
              legacyProjectId?: string | null;
              updatedAt?: string;
              json?: { meta?: { title?: string } };
            }>;
          } | null
        ) => {
          if (cancelled) return;
          const vp = data?.videoProjects?.[0];
          if (!vp?.legacyProjectId) return;
          const title = vp.json?.meta?.title?.trim() || "Video Timeline";
          setLastRoute({
            url: `/editor/${vp.legacyProjectId}/timeline?vp=${vp.id}`,
            label: title,
            savedAt: vp.updatedAt ? Date.parse(vp.updatedAt) : Date.now(),
          });
        }
      )
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [router]);

  const openEditorMode = async (mode: "design" | "timeline") => {
    setError(null);
    setLaunching(mode);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title:
            mode === "design"
              ? "New Flyer / Thumbnail Design"
              : "New Video Timeline Project",
        }),
      });
      const data = (await res.json()) as {
        project?: { id: string };
        id?: string;
        error?: string;
      };
      const targetId = data.project?.id ?? data.id;
      if (!res.ok || !targetId) {
        throw new Error(data.error || "Unable to open studio");
      }
      router.push(
        mode === "timeline"
          ? `/editor/${targetId}/timeline?blank=1`
          : `/editor/${targetId}/${mode}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to open editor");
    } finally {
      setLaunching(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 py-4">
      {/* Clean Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            My Portal Workspace
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            Welcome, {adminName}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a studio below to start creating flyers, videos, AI news, or managing your website.
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button
            type="button"
            disabled={otpGenerating}
            onClick={() => void generate8hPasscode()}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
          >
            <KeyRound className="h-4 w-4" />
            {otpGenerating ? "Generating..." : "Generate 8h One-Time Code"}
          </button>
          {otpCode && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-card px-3 py-2 text-xs shadow-sm">
              <span className="text-muted-foreground">Single-use 8h code:</span>
              <code className="rounded bg-muted px-2 py-0.5 font-mono text-sm font-bold tracking-wider text-emerald-400">
                {otpCode}
              </code>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(otpCode).catch(() => {});
                  setOtpCopied(true);
                  setTimeout(() => setOtpCopied(false), 2000);
                }}
                className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
              >
                {otpCopied ? (
                  <>
                    <Check className="h-3 w-3" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {lastRoute && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5">
            <RotateCcw className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              Resume your previous edit:{" "}
              <strong className="font-semibold text-foreground">
                {lastRoute.label}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push(lastRoute.url)}
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Resume Editing
            </button>
            <button
              type="button"
              aria-label="Dismiss resume banner"
              onClick={() => {
                clearLastEditorRoute();
                setLastRoute(null);
              }}
              className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* 5 Premium Quick Action Buttons */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1. Konva Flyer & Thumbnail Studio */}
        <button
          type="button"
          disabled={launching !== null}
          onClick={() => openEditorMode("design")}
          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-blue-500/30 bg-gradient-to-br from-blue-600/15 via-indigo-600/10 to-card p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-500/60 hover:shadow-lg disabled:opacity-60 cursor-pointer"
        >
          <div>
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white shadow-md">
              <Palette className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-xl font-bold tracking-tight">
              Konva Flyer &amp; Thumbnail
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              फ्लायर (1:1, 4:5, 9:16) व यूट्यूब थंबनेल (16:9) डिज़ाइन और PNG/JPG डाउनलोड करें।
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-blue-500">
            <span>
              {launching === "design" ? "Opening Canvas..." : "Open Canvas Studio"}
            </span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </div>
        </button>

        {/* 2. Video Timeline Editor (Remotion) */}
        <button
          type="button"
          disabled={launching !== null}
          onClick={() => openEditorMode("timeline")}
          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-rose-500/30 bg-gradient-to-br from-rose-600/15 via-orange-600/10 to-card p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-rose-500/60 hover:shadow-lg disabled:opacity-60 cursor-pointer"
        >
          <div>
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-rose-600 text-white shadow-md">
              <Film className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-xl font-bold tracking-tight">
              Video Timeline Editor
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Remotion मल्टी-ट्रैक टाइमलाइन, वॉइस, सबटाइटल, ब्लर व 1080p MP4 रेंडर करें।
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-rose-500">
            <span>
              {launching === "timeline" ? "Opening Timeline..." : "Open Video Timeline"}
            </span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </div>
        </button>

        {/* 3. AI News Editor */}
        <Link
          href="/admin/ai-studio"
          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-purple-500/30 bg-gradient-to-br from-purple-600/15 via-violet-600/10 to-card p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-purple-500/60 hover:shadow-lg"
        >
          <div>
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-purple-600 text-white shadow-md">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-xl font-bold tracking-tight">
              AI News Editor
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              AI से न्यूज़ रीराइट, समरी, ट्रांसलेशन, हेडलाइन व फैक्ट-चेक करें।
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-purple-500">
            <span>Open AI Studio</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </div>
        </Link>

        {/* 4. Website CMS */}
        <Link
          href="/admin/website"
          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-600/15 via-teal-600/10 to-card p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-500/60 hover:shadow-lg"
        >
          <div>
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md">
              <Globe className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-xl font-bold tracking-tight">
              Website CMS
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              पब्लिक वेबसाइट पेजेस, गैलरी, ब्रांडिंग और सोशल मीडिया लिंक्स मैनेज करें।
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-emerald-500">
            <span>Open Website CMS</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </div>
        </Link>

        {/* 5. News Desk & Quick Add */}
        <Link
          href="/admin/news-desk"
          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-600/15 via-slate-600/10 to-card p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-amber-500/60 hover:shadow-lg"
        >
          <div>
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-amber-600 text-white shadow-md">
              <Newspaper className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-xl font-bold tracking-tight">
              News Desk &amp; Projects
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              मेंबर्स से आई खबरें देखें, अप्रूव करें और नए प्रोजेक्ट्स खोलें।
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-amber-500">
            <span>Open News Desk</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </div>
        </Link>

        {/* 6. Record Byte & Video Studio */}
        <Link
          href="/admin/record-studio"
          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-600/15 via-sky-600/10 to-card p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-cyan-500/60 hover:shadow-lg"
        >
          <div>
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-600 text-white shadow-md">
              <Camera className="h-6 w-6" />
            </div>
            <h2 className="mt-5 text-xl font-bold tracking-tight">
              Record Byte &amp; Video
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              मोबाइल/लैपटॉप कैमरा से रियल-टाइम बाइट्स व वीडियो रिकॉर्ड करें, गैलरी में सेव करें या सीधे एडिटर में खोलें।
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-cyan-500">
            <span>Open Camera Recorder</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </div>
        </Link>
      </div>
    </div>
  );
}
