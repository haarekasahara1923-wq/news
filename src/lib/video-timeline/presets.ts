import { buildCloudinaryProxyUrl, recomputeProjectDuration } from "./ops";
import {
  type GoonjVideoProject,
  type TimelineClip,
  type TimelineTrack,
  type VideoRatio,
  getVideoDimensions,
} from "./types";

export interface VideoTemplatePresetMeta {
  id: string;
  code: string;
  name: string;
  nameHi: string;
  badge: string;
  accentColor: string;
  background: string;
}

export const VIDEO_TEMPLATE_PRESETS: VideoTemplatePresetMeta[] = [
  { id: "BLANK", code: "Blank", name: "Blank Canvas", nameHi: "खाली कैनवास", badge: "", accentColor: "#DC2626", background: "#090D16" },
  { id: "V1", code: "V1", name: "Breaking News", nameHi: "ब्रेकिंग न्यूज़", badge: "BREAKING NEWS • बड़ी ख़बर", accentColor: "#DC2626", background: "#090D16" },
  { id: "V2", code: "V2", name: "Top Headline", nameHi: "मुख्य समाचार", badge: "TOP HEADLINE • मुख्य समाचार", accentColor: "#1D4ED8", background: "#0B1120" },
  { id: "V3", code: "V3", name: "Ground Report", nameHi: "ग्राउंड रिपोर्ट", badge: "GROUND REPORT • ग्राउंड रिपोर्ट", accentColor: "#F97316", background: "#0F172A" },
  { id: "V4", code: "V4", name: "Byte / Interview", nameHi: "बयान / इंटरव्यू", badge: "BYTE / INTERVIEW • बयान", accentColor: "#0284C7", background: "#090D16" },
  { id: "V5", code: "V5", name: "Photo Story", nameHi: "फ़ोटो स्टोरी", badge: "PHOTO STORY • फ़ोटो स्टोरी", accentColor: "#7C3AED", background: "#0F172A" },
  { id: "V6", code: "V6", name: "Top 5", nameHi: "आज की 5 बड़ी ख़बरें", badge: "TOP 5 • आज की 5 बड़ी ख़बरें", accentColor: "#F97316", background: "#090D16" },
  { id: "V7", code: "V7", name: "City News", nameHi: "शहर की ख़बर", badge: "CITY NEWS • शहर की ख़बर", accentColor: "#0D9488", background: "#0F172A" },
  { id: "V8", code: "V8", name: "Crime / Alert", nameHi: "सतर्कता अलर्ट", badge: "CRIME / ALERT • सतर्कता", accentColor: "#991B1B", background: "#030712" },
  { id: "V9", code: "V9", name: "Politics", nameHi: "राजनीति", badge: "POLITICS • राजनीति", accentColor: "#1E40AF", background: "#0F172A" },
  { id: "V10", code: "V10", name: "Education & Jobs", nameHi: "शिक्षा / रोज़गार", badge: "EDUCATION & JOBS • शिक्षा", accentColor: "#059669", background: "#062C22" },
  { id: "V11", code: "V11", name: "Culture / Event", nameHi: "संस्कृति", badge: "CULTURE / EVENT • संस्कृति", accentColor: "#D97706", background: "#1C1008" },
  { id: "V12", code: "V12", name: "Sports / Weather", nameHi: "खेल / मौसम", badge: "SPORTS / WEATHER • मौसम", accentColor: "#2563EB", background: "#090D16" },
];

export function createDefaultTracks(): TimelineTrack[] {
  return [
    { id: "track-video", name: "Video / Photos", type: "video", locked: false, hidden: false, muted: false, collapsed: false },
    { id: "track-overlay", name: "Overlay / Logo", type: "overlay", locked: false, hidden: false, muted: false, collapsed: false },
    { id: "track-text", name: "Text & Badges", type: "text", locked: false, hidden: false, muted: false, collapsed: false },
    { id: "track-subtitles", name: "Subtitles", type: "subtitles", locked: false, hidden: false, muted: false, collapsed: false },
    { id: "track-blur", name: "Blur Boxes", type: "blur", locked: false, hidden: false, muted: false, collapsed: false },
    { id: "track-voice", name: "Voiceover", type: "audio-voice", locked: false, hidden: false, muted: false, collapsed: false },
    { id: "track-music", name: "Music", type: "audio-music", locked: false, hidden: false, muted: false, collapsed: false },
  ];
}

export function buildStarterVideoProject(options: {
  templateId?: string;
  ratio?: VideoRatio;
  title?: string;
  headline?: string;
  tickerText?: string;
  location?: string;
  reporter?: string;
  channelName?: string;
  logoUrl?: string;
}): GoonjVideoProject {
  const preset =
    VIDEO_TEMPLATE_PRESETS.find((p) => p.id === options.templateId) ??
    VIDEO_TEMPLATE_PRESETS.find((p) => p.id === "V1") ??
    VIDEO_TEMPLATE_PRESETS[0];
  const ratio: VideoRatio = options.ratio ?? "9:16";
  const dims = getVideoDimensions(ratio);
  const isBlank = preset.id === "BLANK";
  const headline =
    options.headline ||
    options.title ||
    "जयपुर में भारी बारिश के बाद प्रशासन अलर्ट, प्रमुख मार्गों पर यातायात प्रभावित";

  const clips: TimelineClip[] = isBlank
    ? []
    : [
        {
          id: "channel-1",
          trackId: "track-text",
          kind: "badge",
          name: "Channel Name (Goonj)",
          startSec: 0,
          durationSec: 15,
          sourceUrl: "",
          proxyUrl: "",
          cloudinaryPublicId: "",
          trimInSec: 0,
          trimOutSec: 0,
          speed: 1,
          volume: 1,
          fadeInSec: 0,
          fadeOutSec: 0,
          autoDucking: false,
          fitMode: "fill",
          focalPoint: { x: 0.5, y: 0.5 },
          transform: {
            x: Math.max(24, dims.width - 216),
            y: 24,
            width: 188,
            height: 46,
            scale: 1,
            rotation: 0,
            opacity: 1,
          },
          keyframes: [],
          transitionIn: "fade",
          transitionOut: "none",
          text: options.channelName || "Goonj",
          fontFamily: "Noto Sans Devanagari",
          fontSize: 22,
          fill: "#FFFFFF",
          bgColor: "rgba(9, 13, 22, 0.78)",
          align: "center",
          textAnimation: "none",
          mediaLabel: "none",
          blurRadius: 18,
          locked: false,
          hidden: false,
        },
        {
          id: "badge-1",
          trackId: "track-text",
          kind: "badge",
          name: "Template Badge",
          startSec: 0,
          durationSec: 15,
          sourceUrl: "",
          proxyUrl: "",
          cloudinaryPublicId: "",
          trimInSec: 0,
          trimOutSec: 0,
          speed: 1,
          volume: 1,
          fadeInSec: 0,
          fadeOutSec: 0,
          autoDucking: false,
          fitMode: "fill",
          focalPoint: { x: 0.5, y: 0.5 },
          transform: {
            x: 44,
            y: 80,
            width: Math.min(540, dims.width - 88),
            height: 54,
            scale: 1,
            rotation: 0,
            opacity: 1,
          },
          keyframes: [],
          transitionIn: "fade",
          transitionOut: "none",
          text: preset.badge,
          fontFamily: "Noto Sans Devanagari",
          fontSize: 24,
          fill: "#FFFFFF",
          bgColor: preset.accentColor,
          align: "center",
          textAnimation: "pop",
          mediaLabel: "none",
          blurRadius: 18,
          locked: false,
          hidden: false,
        },
        {
          id: "headline-1",
          trackId: "track-text",
          kind: "text",
          name: "Main Headline",
          startSec: 0,
          durationSec: 15,
          sourceUrl: "",
          proxyUrl: "",
          cloudinaryPublicId: "",
          trimInSec: 0,
          trimOutSec: 0,
          speed: 1,
          volume: 1,
          fadeInSec: 0,
          fadeOutSec: 0,
          autoDucking: false,
          fitMode: "fill",
          focalPoint: { x: 0.5, y: 0.5 },
          transform: {
            x: 44,
            y: ratio === "9:16" ? 1320 : dims.height - 260,
            width: dims.width - 88,
            height: 170,
            scale: 1,
            rotation: 0,
            opacity: 1,
          },
          keyframes: [],
          transitionIn: "slide",
          transitionOut: "none",
          text: headline,
          fontFamily: "Noto Sans Devanagari",
          fontSize: ratio === "9:16" ? 44 : 40,
          fill: "#FFFFFF",
          bgColor: "rgba(9, 13, 22, 0.78)",
          align: "left",
          textAnimation: "slide",
          mediaLabel: "none",
          blurRadius: 18,
          locked: false,
          hidden: false,
        },
      ];

  return recomputeProjectDuration({
    meta: {
      version: 1,
      title: options.title || (isBlank ? "Blank Video" : headline.slice(0, 80)),
      ratio,
      fps: 30,
      durationSec: isBlank ? 1 : 15,
      background: preset.background,
      brandSnapshotId: null,
      newsId: null,
      templateId: preset.id,
      burnInSubtitles: true,
      tickerText: isBlank
        ? ""
        : options.tickerText ??
          "ताज़ा और विश्वसनीय खबरों के लिए गूंज न्यूज़ से जुड़ें",
      location: isBlank ? "" : (options.location ?? "जयपुर"),
      reporter: isBlank ? "" : (options.reporter ?? "गूंज डेस्क"),
      accentColor: preset.accentColor,
      channelName: "",
      logoUrl: options.logoUrl || "",
    },
    tracks: createDefaultTracks(),
    clips,
    markers: [],
  });
}

export function reframeVideoProject(
  project: GoonjVideoProject,
  targetRatio: VideoRatio
): GoonjVideoProject {
  const prevDims = getVideoDimensions(project.meta.ratio);
  const nextDims = getVideoDimensions(targetRatio);
  const scaleX = nextDims.width / prevDims.width;
  const scaleY = nextDims.height / prevDims.height;

  return {
    ...project,
    meta: {
      ...project.meta,
      ratio: targetRatio,
    },
    clips: project.clips.map((c) => {
      if (c.kind === "video" || c.kind === "image") {
        return {
          ...c,
          transform: {
            ...c.transform,
            x: 0,
            y: 0,
            width: nextDims.width,
            height: nextDims.height,
          },
        };
      }
      return {
        ...c,
        transform: {
          ...c.transform,
          x: Math.round(c.transform.x * scaleX),
          y: Math.round(c.transform.y * scaleY),
          width: Math.max(80, Math.round(c.transform.width * scaleX)),
          height: Math.max(36, Math.round(c.transform.height * scaleY)),
        },
      };
    }),
  };
}

export interface LegacySceneInput {
  id: string;
  kind?: string | null;
  playbackUrl?: string | null;
  originalUrl?: string | null;
  fileName?: string | null;
  durationSec?: number | string | null;
  trimStartSec?: number | string | null;
  fitMode?: string | null;
  originalVolume?: number | string | null;
  mediaLabel?: string | null;
  caption?: string | null;
}

export function migrateLegacyProjectToTimeline(options: {
  project: {
    id: string;
    title: string;
    textData?: Record<string, unknown> | null;
    blurKeyframes?: Array<Record<string, unknown>> | null;
  };
  scenes: LegacySceneInput[];
  proxyWidth?: number;
}): GoonjVideoProject {
  const td = options.project.textData ?? {};
  const ratio: VideoRatio =
    td.aspectRatio === "16:9" || td.aspectRatio === "1:1" ? td.aspectRatio : "9:16";
  const templateId =
    typeof td.templateCode === "string" && td.templateCode.startsWith("V")
      ? td.templateCode
      : "V1";
  const dims = getVideoDimensions(ratio);
  const proxyWidth = options.proxyWidth ?? 720;

  const base = buildStarterVideoProject({
    templateId,
    ratio,
    title: options.project.title,
    headline:
      typeof td.headline === "string" ? td.headline : options.project.title,
    tickerText: typeof td.tickerText === "string" ? td.tickerText : undefined,
    location: typeof td.location === "string" ? td.location : undefined,
    reporter: typeof td.reporterName === "string" ? td.reporterName : undefined,
  });

  const clips: TimelineClip[] = [...base.clips];

  // Convert legacy scenes into sequential video/image clips on track-video
  let cursor = 0;
  for (const s of options.scenes) {
    const dur = Math.max(1, Number(s.durationSec ?? 5) || 5);
    const url = s.playbackUrl || s.originalUrl || "";
    if (!url) continue;
    clips.push({
      id: `scene-${s.id}`,
      trackId: "track-video",
      kind: s.kind === "video" ? "video" : "image",
      name: s.fileName || "Scene",
      startSec: Number(cursor.toFixed(2)),
      durationSec: dur,
      sourceUrl: url,
      proxyUrl: buildCloudinaryProxyUrl(url, proxyWidth),
      cloudinaryPublicId: "",
      trimInSec: Number(s.trimStartSec ?? 0) || 0,
      trimOutSec: 0,
      speed: 1,
      volume: Number(s.originalVolume ?? 0.8) || 0.8,
      fadeInSec: 0.3,
      fadeOutSec: 0.3,
      autoDucking: false,
      fitMode: s.fitMode === "fit" ? "fit" : "fill",
      focalPoint: { x: 0.5, y: 0.5 },
      transform: {
        x: 0,
        y: 0,
        width: dims.width,
        height: dims.height,
        scale: 1,
        rotation: 0,
        opacity: 1,
      },
      keyframes: [],
      transitionIn: "fade",
      transitionOut: "none",
      text: s.caption || "",
      fontFamily: "Noto Sans Devanagari",
      fontSize: 32,
      fill: "#FFFFFF",
      bgColor: "",
      align: "left",
      textAnimation: "fade",
      mediaLabel:
        s.mediaLabel === "file_photo" || s.mediaLabel === "symbolic"
          ? s.mediaLabel
          : "none",
      blurRadius: 18,
      locked: false,
      hidden: false,
    });
    cursor += dur;
  }

  // Voiceover
  if (typeof td.voiceoverUrl === "string" && td.voiceoverUrl) {
    clips.push({
      id: "voice-1",
      trackId: "track-voice",
      kind: "audio",
      name: "Voiceover",
      startSec: 0,
      durationSec: Math.max(5, cursor || 15),
      sourceUrl: td.voiceoverUrl,
      proxyUrl: td.voiceoverUrl,
      cloudinaryPublicId: "",
      trimInSec: 0,
      trimOutSec: 0,
      speed: 1,
      volume: 1,
      fadeInSec: 0,
      fadeOutSec: 0,
      autoDucking: false,
      fitMode: "fill",
      focalPoint: { x: 0.5, y: 0.5 },
      transform: { x: 0, y: 0, width: 100, height: 40, scale: 1, rotation: 0, opacity: 1 },
      keyframes: [],
      transitionIn: "none",
      transitionOut: "none",
      text: "",
      fontFamily: "Noto Sans Devanagari",
      fontSize: 24,
      fill: "#FFFFFF",
      bgColor: "",
      align: "left",
      textAnimation: "none",
      mediaLabel: "none",
      blurRadius: 18,
      locked: false,
      hidden: false,
    });
  }

  // Music
  if (typeof td.musicUrl === "string" && td.musicUrl) {
    clips.push({
      id: "music-1",
      trackId: "track-music",
      kind: "audio",
      name: "Background Music",
      startSec: 0,
      durationSec: Math.max(5, cursor || 15),
      sourceUrl: td.musicUrl,
      proxyUrl: td.musicUrl,
      cloudinaryPublicId: "",
      trimInSec: 0,
      trimOutSec: 0,
      speed: 1,
      volume: typeof td.musicVolume === "number" ? td.musicVolume : 0.2,
      fadeInSec: 0.5,
      fadeOutSec: 1,
      autoDucking: true,
      fitMode: "fill",
      focalPoint: { x: 0.5, y: 0.5 },
      transform: { x: 0, y: 0, width: 100, height: 40, scale: 1, rotation: 0, opacity: 1 },
      keyframes: [],
      transitionIn: "none",
      transitionOut: "none",
      text: "",
      fontFamily: "Noto Sans Devanagari",
      fontSize: 24,
      fill: "#FFFFFF",
      bgColor: "",
      align: "left",
      textAnimation: "none",
      mediaLabel: "none",
      blurRadius: 18,
      locked: false,
      hidden: false,
    });
  }

  // Subtitles
  if (Array.isArray(td.subtitles)) {
    (td.subtitles as Array<{ startSec?: number; endSec?: number; text?: string }>).forEach(
      (sub, idx) => {
        const start = Number(sub.startSec ?? 0);
        const end = Number(sub.endSec ?? start + 2);
        if (!sub.text) return;
        clips.push({
          id: `sub-${idx + 1}`,
          trackId: "track-subtitles",
          kind: "subtitle",
          name: `Sub ${idx + 1}`,
          startSec: Math.max(0, start),
          durationSec: Math.max(0.5, end - start),
          sourceUrl: "",
          proxyUrl: "",
          cloudinaryPublicId: "",
          trimInSec: 0,
          trimOutSec: 0,
          speed: 1,
          volume: 1,
          fadeInSec: 0,
          fadeOutSec: 0,
          autoDucking: false,
          fitMode: "fill",
          focalPoint: { x: 0.5, y: 0.5 },
          transform: {
            x: 64,
            y: dims.height - 190,
            width: dims.width - 128,
            height: 84,
            scale: 1,
            rotation: 0,
            opacity: 1,
          },
          keyframes: [],
          transitionIn: "none",
          transitionOut: "none",
          text: sub.text,
          fontFamily: "Noto Sans Devanagari",
          fontSize: 34,
          fill: "#FFFFFF",
          bgColor: "rgba(0,0,0,0.75)",
          align: "center",
          textAnimation: "none",
          mediaLabel: "none",
          blurRadius: 18,
          locked: false,
          hidden: false,
        });
      }
    );
  }

  // Blur boxes
  if (Array.isArray(options.project.blurKeyframes)) {
    options.project.blurKeyframes.forEach((b, idx) => {
      const start = Number(b.startSec ?? 0);
      const end = Number(b.endSec ?? start + 3);
      clips.push({
        id: `blur-${idx + 1}`,
        trackId: "track-blur",
        kind: "blur",
        name: `Blur ${idx + 1}`,
        startSec: Math.max(0, start),
        durationSec: Math.max(0.5, end - start),
        sourceUrl: "",
        proxyUrl: "",
        cloudinaryPublicId: "",
        trimInSec: 0,
        trimOutSec: 0,
        speed: 1,
        volume: 1,
        fadeInSec: 0,
        fadeOutSec: 0,
        autoDucking: false,
        fitMode: "fill",
        focalPoint: { x: 0.5, y: 0.5 },
        transform: {
          x: Math.round((Number(b.xPct ?? 25) / 100) * dims.width),
          y: Math.round((Number(b.yPct ?? 25) / 100) * dims.height),
          width: Math.max(60, Math.round((Number(b.wPct ?? 20) / 100) * dims.width)),
          height: Math.max(60, Math.round((Number(b.hPct ?? 20) / 100) * dims.height)),
          scale: 1,
          rotation: 0,
          opacity: 1,
        },
        keyframes: [],
        transitionIn: "none",
        transitionOut: "none",
        text: "",
        fontFamily: "Noto Sans Devanagari",
        fontSize: 20,
        fill: "#FFFFFF",
        bgColor: "",
        align: "left",
        textAnimation: "none",
        mediaLabel: "none",
        blurRadius: 20,
        locked: false,
        hidden: false,
      });
    });
  }

  // Stretch initial text/badge clips to cover full migrated video duration
  const totalDur = Math.max(5, cursor || 15);
  const adjustedClips = clips.map((c) =>
    c.id === "badge-1" || c.id === "headline-1"
      ? { ...c, durationSec: totalDur }
      : c
  );

  return recomputeProjectDuration({
    ...base,
    clips: adjustedClips,
  });
}
