import React, { useEffect, useRef, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  useCurrentFrame,
  useRemotionEnvironment,
  useVideoConfig,
} from "remotion";
import { DevanagariFontGate, MatraSafeText } from "../components/MatraSafeText";
import type {
  GoonjVideoProject,
  TimelineClip,
} from "../../lib/video-timeline/types";
import {
  clipFilterCss,
  identityEffect,
  liveEffectState,
  mediaBoxStyle,
  motionEffect,
  shapeClipPath,
  sharpenKernel,
  textAnimationEffect,
  textEffectStyle,
  transitionEffect,
  type EffectState,
} from "../../lib/video-timeline/effects";
import {
  removeBackgroundFromUrl,
  removeBackgroundPixels,
  removeChromaKeyPixels,
} from "../../lib/video-timeline/bg-remove";

export interface EditorCompositionProps {
  project: GoonjVideoProject;
  useProxyMedia?: boolean;
  localMediaOverrides?: Record<string, string>;
}

function resolveKeyframeValue(
  clip: TimelineClip,
  localSec: number,
  key: "x" | "y" | "scale" | "opacity",
  fallback: number
): number {
  const pts = clip.keyframes
    .filter((k) => typeof k[key] === "number")
    .sort((a, b) => a.timeSec - b.timeSec);
  if (pts.length === 0) return fallback;
  if (localSec <= pts[0].timeSec) return pts[0][key] ?? fallback;
  if (localSec >= pts[pts.length - 1].timeSec) {
    return pts[pts.length - 1][key] ?? fallback;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (localSec >= a.timeSec && localSec <= b.timeSec) {
      const span = Math.max(0.01, b.timeSec - a.timeSec);
      const t = (localSec - a.timeSec) / span;
      const va = a[key] ?? fallback;
      const vb = b[key] ?? fallback;
      return va + (vb - va) * t;
    }
  }
  return fallback;
}

const ChromaKeyImage: React.FC<{
  src: string;
  keyColor: "green" | "blue";
  strength: number;
  style: React.CSSProperties;
}> = ({ src, keyColor, strength, style }) => {
  const [keyedUrl, setKeyedUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objUrl: string | null = null;
    removeBackgroundFromUrl(src, strength, 1400, keyColor)
      .then((blob) => {
        if (cancelled) return;
        objUrl = URL.createObjectURL(blob);
        setKeyedUrl(objUrl);
      })
      .catch(() => {
        if (!cancelled) setKeyedUrl(null);
      });
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [src, keyColor, strength]);

  return <Img src={keyedUrl ?? src} style={style} />;
};

const ChromaKeyVideo: React.FC<{
  src: string;
  timeSec: number;
  keyColor: "auto" | "green" | "blue";
  strength: number;
  style: React.CSSProperties;
  volume?: number;
  startFrom?: number;
  playbackRate?: number;
}> = ({ src, timeSec, keyColor, strength, style, volume = 0, startFrom = 0, playbackRate = 1 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [corsFailed, setCorsFailed] = useState(false);
  const { isRendering } = useRemotionEnvironment();
  const lastTargetRef = useRef<number | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
  const keyOptsRef = useRef({ keyColor, strength });
  const prevMaskRef = useRef<{
    w: number;
    h: number;
    alpha: Uint8Array;
    luma: Uint8Array;
  } | null>(null);

  useEffect(() => {
    keyOptsRef.current = { keyColor, strength };
  }, [keyColor, strength]);

  // Live preview rAF loop: plays <video> natively instead of seeking 30x/sec
  useEffect(() => {
    if (isRendering || corsFailed) return;
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;

    let rafId = 0;
    let disposed = false;
    let lastDrawMs = 0;

    const drawCurrent = () => {
      if (disposed || v.readyState < 2) return;
      const vw = v.videoWidth || 640;
      const vh = v.videoHeight || 360;
      // Use 360px max in live preview for smooth 25fps mobile playback (960px is used for MP4 export)
      const scale = Math.min(1, 360 / Math.max(vw, vh));
      const w = Math.max(2, Math.round(vw * scale));
      const h = Math.max(2, Math.round(vh * scale));
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, w, h);
      try {
        const imgData = ctx.getImageData(0, 0, w, h);
        const { keyColor: kc, strength: st } = keyOptsRef.current;
        if (kc === "auto") {
          removeBackgroundPixels(
            imgData.data,
            w,
            h,
            Math.min(0.95, Math.max(0.1, st))
          );
        } else {
          removeChromaKeyPixels(imgData.data, kc, st, w, h);
        }

        // Temporal alpha stabilization: prevent H.264 frame-to-frame noise from blinking patches
        const totalPx = w * h;
        const d = imgData.data;
        const prev = prevMaskRef.current;
        if (prev && prev.w === w && prev.h === h) {
          for (let idx = 0; idx < totalPx; idx++) {
            const off = idx * 4;
            const lum = Math.round(
              0.299 * d[off] + 0.587 * d[off + 1] + 0.114 * d[off + 2]
            );
            const a = d[off + 3];
            if (Math.abs(lum - prev.luma[idx]) <= 10) {
              const pa = prev.alpha[idx];
              if (pa <= 16 && a > 20) {
                d[off + 3] = Math.round(pa * 0.75 + a * 0.25);
                if (d[off + 3] <= 48) d[off + 3] = 0;
              } else if (pa >= 200 && a <= 20) {
                d[off + 3] = Math.round(pa * 0.65 + a * 0.35);
              }
            }
            prev.luma[idx] = lum;
            prev.alpha[idx] = d[off + 3];
          }
        } else {
          const alpha = new Uint8Array(totalPx);
          const luma = new Uint8Array(totalPx);
          for (let idx = 0; idx < totalPx; idx++) {
            const off = idx * 4;
            luma[idx] = Math.round(
              0.299 * d[off] + 0.587 * d[off + 1] + 0.114 * d[off + 2]
            );
            alpha[idx] = d[off + 3];
          }
          prevMaskRef.current = { w, h, alpha, luma };
        }

        ctx.putImageData(imgData, 0, 0);
      } catch {
        setCorsFailed(true);
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      if (!v.paused && !v.ended && now - lastDrawMs >= 38) {
        lastDrawMs = now;
        drawCurrent();
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const onFrameEvent = () => drawCurrent();
    v.addEventListener("seeked", onFrameEvent);
    v.addEventListener("loadeddata", onFrameEvent);
    if (v.readyState >= 2) drawCurrent();
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      v.removeEventListener("seeked", onFrameEvent);
      v.removeEventListener("loadeddata", onFrameEvent);
      if (pauseTimerRef.current !== null) {
        window.clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = null;
      }
    };
  }, [src, keyColor, strength, corsFailed, isRendering]);

  // Sync video time / play-pause state during live preview
  useEffect(() => {
    if (isRendering || corsFailed) return;
    const v = videoRef.current;
    if (!v) return;

    const target = Math.max(0, timeSec);
    const prevTarget = lastTargetRef.current;
    lastTargetRef.current = target;

    const advancing =
      prevTarget !== null && Math.abs(target - prevTarget) > 0.001;

    if (advancing) {
      if (Math.abs(v.currentTime - target) > 0.45) {
        v.currentTime = target;
      }
      const rate = Math.max(0.25, Math.min(4, playbackRate));
      if (Math.abs(v.playbackRate - rate) > 0.02) {
        v.playbackRate = rate;
      }
      if (v.paused && !v.ended) {
        v.play().catch(() => {});
      }
      if (pauseTimerRef.current !== null) {
        window.clearTimeout(pauseTimerRef.current);
      }
      pauseTimerRef.current = window.setTimeout(() => {
        if (!v.paused) v.pause();
      }, 180);
    } else {
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - target) > 0.04) {
        v.currentTime = target;
      }
    }
  }, [timeSec, playbackRate, corsFailed, isRendering]);

  // Deterministic frame-by-frame seek during server MP4 export
  useEffect(() => {
    if (!isRendering || corsFailed) return;
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;

    let done = false;
    const handle = delayRender("ChromaKeyVideo frame seek");
    const finish = () => {
      if (done) return;
      done = true;
      continueRender(handle);
    };

    const drawFrame = () => {
      const vw = v.videoWidth || 640;
      const vh = v.videoHeight || 360;
      const scale = Math.min(1, 960 / Math.max(vw, vh));
      const w = Math.max(2, Math.round(vw * scale));
      const h = Math.max(2, Math.round(vh * scale));
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        finish();
        return;
      }
      ctx.drawImage(v, 0, 0, w, h);
      try {
        const imgData = ctx.getImageData(0, 0, w, h);
        if (keyColor === "auto") {
          removeBackgroundPixels(
            imgData.data,
            w,
            h,
            Math.min(0.95, Math.max(0.1, strength))
          );
        } else {
          removeChromaKeyPixels(imgData.data, keyColor, strength, w, h);
        }
        ctx.putImageData(imgData, 0, 0);
      } catch {
        setCorsFailed(true);
      }
      finish();
    };

    const target = Math.max(0, timeSec);
    if (Math.abs(v.currentTime - target) > 0.015) {
      v.currentTime = target;
    } else if (v.readyState >= 2) {
      drawFrame();
    }
    const onSeeked = () => drawFrame();
    const safetyTimer = window.setTimeout(finish, 2500);
    v.addEventListener("seeked", onSeeked);
    v.addEventListener("loadeddata", onSeeked);
    return () => {
      window.clearTimeout(safetyTimer);
      v.removeEventListener("seeked", onSeeked);
      v.removeEventListener("loadeddata", onSeeked);
      finish();
    };
  }, [src, timeSec, keyColor, strength, corsFailed, isRendering]);

  if (corsFailed) {
    return (
      <OffthreadVideo
        src={src}
        startFrom={startFrom}
        playbackRate={playbackRate}
        volume={0}
        style={style}
      />
    );
  }

  return (
    <>
      <video
        ref={videoRef}
        src={src}
        crossOrigin="anonymous"
        muted
        playsInline
        preload="auto"
        style={{ display: "none" }}
      />
      <canvas ref={canvasRef} style={style} />
      {volume > 0 && (
        <Audio
          src={src}
          startFrom={startFrom}
          volume={volume}
          playbackRate={playbackRate}
        />
      )}
    </>
  );
};

const ClipVisualInner: React.FC<{
  clip: TimelineClip;
  useProxyMedia: boolean;
  trackMuted?: boolean;
  localMediaOverrides?: Record<string, string>;
}> = ({ clip, useProxyMedia, trackMuted = false, localMediaOverrides }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localSec = frame / fps;

  const x = resolveKeyframeValue(clip, localSec, "x", clip.transform.x);
  const y = resolveKeyframeValue(clip, localSec, "y", clip.transform.y);
  const scale = resolveKeyframeValue(clip, localSec, "scale", clip.transform.scale);
  let opacity = resolveKeyframeValue(
    clip,
    localSec,
    "opacity",
    clip.transform.opacity
  );

  // Transition / Fade In & Out
  if (clip.transitionIn === "fade" || clip.fadeInSec > 0) {
    const fadeDur = Math.max(0.25, clip.fadeInSec || 0.35);
    opacity *= interpolate(localSec, [0, fadeDur], [0, 1], {
      extrapolateRight: "clamp",
    });
  }
  if (clip.transitionOut === "fade" || clip.fadeOutSec > 0) {
    const fadeDur = Math.max(0.25, clip.fadeOutSec || 0.35);
    opacity *= interpolate(
      localSec,
      [Math.max(0, clip.durationSec - fadeDur), clip.durationSec],
      [1, 0],
      { extrapolateLeft: "clamp" }
    );
  }

  const mediaUrl =
    (useProxyMedia && clip.sourceUrl && localMediaOverrides?.[clip.sourceUrl]) ||
    (useProxyMedia && clip.proxyUrl ? clip.proxyUrl : clip.sourceUrl);
  const flipCss = [
    clip.flipH ? "scaleX(-1)" : "",
    clip.flipV ? "scaleY(-1)" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const boxStyle = mediaBoxStyle(clip);

  const renderOverlays = () => (
    <>
      {clip.vignette && clip.vignette > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background: `radial-gradient(circle, transparent 42%, rgba(0,0,0,${(
              clip.vignette * 0.85
            ).toFixed(2)}) 100%)`,
          }}
        />
      ) : null}
      {clip.grain && clip.grain > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            opacity: clip.grain * 0.35,
            backgroundImage:
              "radial-gradient(rgba(255,255,255,0.45) 1px, transparent 0), radial-gradient(rgba(0,0,0,0.45) 1px, transparent 0)",
            backgroundSize: "6px 6px",
            backgroundPosition: "0 0, 3px 3px",
          }}
        />
      ) : null}
    </>
  );

  if (clip.kind === "image" && mediaUrl) {
    return (
      <div
        style={{
          position: "absolute",
          left: Math.round(x),
          top: Math.round(y),
          width: Math.round(clip.transform.width),
          height: Math.round(clip.transform.height),
          opacity,
          transform: `scale(${scale}) rotate(${clip.transform.rotation}deg) ${flipCss}`.trim(),
          overflow: "hidden",
          ...boxStyle,
        }}
      >
        {clip.fitMode === "fit" && clip.blurFill && (
          <Img
            src={mediaUrl}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: "blur(24px) brightness(0.75)",
              transform: "scale(1.12)",
            }}
          />
        )}
        {clip.chromaKey && clip.chromaKey !== "none" ? (
          <ChromaKeyImage
            src={mediaUrl}
            keyColor={clip.chromaKey === "blue" ? "blue" : "green"}
            strength={clip.chromaStrength ?? 0.5}
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              objectFit: clip.fitMode === "fit" ? "contain" : "cover",
              objectPosition: `${clip.focalPoint.x * 100}% ${clip.focalPoint.y * 100}%`,
            }}
          />
        ) : (
          <Img
            src={mediaUrl}
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              objectFit: clip.fitMode === "fit" ? "contain" : "cover",
              objectPosition: `${clip.focalPoint.x * 100}% ${clip.focalPoint.y * 100}%`,
            }}
          />
        )}
        {renderOverlays()}
        {clip.mediaLabel !== "none" && (
          <div
            style={{
              position: "absolute",
              top: 16,
              right: 16,
              backgroundColor: "rgba(9, 13, 22, 0.78)",
              color: "#FFFFFF",
              fontSize: 20,
              fontWeight: 700,
              padding: "6px 12px",
              borderRadius: 6,
            }}
          >
            {clip.mediaLabel === "file_photo" ? "फाइल फोटो" : "प्रतीकात्मक तस्वीर"}
          </div>
        )}
      </div>
    );
  }

  if (clip.kind === "video" && mediaUrl) {
    return (
      <div
        style={{
          position: "absolute",
          left: Math.round(x),
          top: Math.round(y),
          width: Math.round(clip.transform.width),
          height: Math.round(clip.transform.height),
          opacity,
          transform: `scale(${scale}) rotate(${clip.transform.rotation}deg) ${flipCss}`.trim(),
          overflow: "hidden",
          ...boxStyle,
        }}
      >
        {clip.fitMode === "fit" && clip.blurFill && (
          <OffthreadVideo
            src={mediaUrl}
            startFrom={Math.round(clip.trimInSec * fps)}
            playbackRate={clip.freeze ? 0.0001 : clip.speed}
            volume={0}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: "blur(24px) brightness(0.75)",
              transform: "scale(1.12)",
            }}
          />
        )}
        {clip.chromaKey && clip.chromaKey !== "none" ? (
          <ChromaKeyVideo
            src={mediaUrl}
            timeSec={clip.trimInSec + (clip.freeze ? 0 : localSec * clip.speed)}
            keyColor={
              clip.chromaKey === "blue"
                ? "blue"
                : clip.chromaKey === "auto"
                  ? "auto"
                  : "green"
            }
            strength={clip.chromaStrength ?? 0.5}
            volume={trackMuted || clip.freeze ? 0 : clip.volume}
            startFrom={Math.round(clip.trimInSec * fps)}
            playbackRate={clip.freeze ? 0.0001 : clip.speed}
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              objectFit: clip.fitMode === "fit" ? "contain" : "cover",
            }}
          />
        ) : (
          <OffthreadVideo
            src={mediaUrl}
            startFrom={Math.round(clip.trimInSec * fps)}
            playbackRate={clip.freeze ? 0.0001 : clip.speed}
            volume={trackMuted || clip.freeze ? 0 : clip.volume}
            muted={trackMuted || clip.freeze || clip.volume === 0}
            pauseWhenBuffering={false}
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              objectFit: clip.fitMode === "fit" ? "contain" : "cover",
            }}
          />
        )}
        {renderOverlays()}
      </div>
    );
  }

  if (clip.kind === "shape") {
    const st = clip.shapeType ?? "rect";
    if (st === "line") {
      return (
        <div
          style={{
            position: "absolute",
            left: x,
            top: y + clip.transform.height / 2 - Math.max(4, clip.borderWidth ?? 8) / 2,
            width: clip.transform.width,
            height: Math.max(4, clip.borderWidth ?? 8),
            opacity,
            backgroundColor: clip.fill || "#EF4444",
            borderRadius: 999,
            transform: `scale(${scale}) rotate(${clip.transform.rotation}deg)`,
          }}
        />
      );
    }
    const shapeClip = shapeClipPath(st);
    const fx = Math.round((clip.focalPoint?.x ?? 0.5) * 100);
    const fy = Math.round((clip.focalPoint?.y ?? 0.5) * 100);
    const shapeTextAlign = clip.align || "center";
    return (
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          width: clip.transform.width,
          height: clip.transform.height,
          opacity,
          backgroundColor: clip.fill || "#EF4444",
          clipPath: shapeClip,
          overflow: "hidden",
          borderRadius:
            !shapeClip && st === "rect" ? clip.cornerRadius ?? 12 : undefined,
          border:
            !shapeClip && clip.borderWidth && clip.borderWidth > 0
              ? `${clip.borderWidth}px solid ${clip.borderColor || "#FFFFFF"}`
              : undefined,
          transform: `scale(${scale}) rotate(${clip.transform.rotation}deg)`,
        }}
      >
        {clip.sourceUrl ? (
          <Img
            src={clip.sourceUrl}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: `${fx}% ${fy}%`,
              display: "block",
            }}
          />
        ) : null}
        {clip.text ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent:
                shapeTextAlign === "left"
                  ? "flex-start"
                  : shapeTextAlign === "right"
                    ? "flex-end"
                    : "center",
              padding: 12,
              textAlign: shapeTextAlign,
              color: clip.bgColor || "#FFFFFF",
              fontSize: clip.fontSize || 28,
              fontFamily: clip.fontFamily || "Noto Sans Devanagari",
              fontWeight: clip.fontWeight || "700",
              lineHeight: 1.25,
              wordBreak: "break-word",
              whiteSpace: "pre-wrap",
              textShadow: clip.sourceUrl
                ? "0 2px 6px rgba(0,0,0,0.85)"
                : undefined,
            }}
          >
            {clip.text}
          </div>
        ) : null}
      </div>
    );
  }

  if (clip.kind === "badge") {
    return (
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          width: clip.transform.width,
          height: clip.transform.height,
          opacity,
          backgroundColor:
            clip.bgColor === "transparent"
              ? "transparent"
              : clip.bgColor || "#DC2626",
          color: clip.fill || "#FFFFFF",
          borderRadius: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: `"${clip.fontFamily || "Noto Sans Devanagari"}", "Noto Sans Devanagari", sans-serif`,
          fontSize: clip.fontSize,
          fontWeight: clip.fontWeight ? Number(clip.fontWeight) : 800,
          fontStyle: clip.fontStyle === "italic" ? "italic" : "normal",
          textDecoration: clip.textDecoration === "underline" ? "underline" : "none",
          ...textEffectStyle(clip.textEffect, clip.fill || "#FFFFFF"),
          transform: `scale(${scale}) rotate(${clip.transform.rotation}deg)`,
          padding: "0 14px",
        }}
      >
        {clip.text}
      </div>
    );
  }

  if (clip.kind === "text") {
    const displayedText =
      clip.textAnimation === "typewriter"
        ? clip.text.slice(
            0,
            Math.max(
              1,
              Math.floor((localSec / Math.max(0.5, clip.durationSec * 0.6)) * clip.text.length)
            )
          )
        : clip.text;

    return (
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          width: clip.transform.width,
          minHeight: clip.transform.height,
          opacity,
          backgroundColor: clip.bgColor || "transparent",
          borderRadius: clip.bgColor ? 12 : 0,
          padding: clip.bgColor ? "12px 16px" : 0,
          textAlign: clip.align,
          transform: `scale(${scale}) rotate(${clip.transform.rotation}deg)`,
        }}
      >
        <MatraSafeText
          text={displayedText}
          baseFontSize={clip.fontSize}
          color={clip.fill}
          fontWeight={clip.fontWeight ? Number(clip.fontWeight) : 700}
          textAlign={clip.align || "left"}
          maxLines={4}
          style={{
            fontFamily: `"${clip.fontFamily || "Noto Sans Devanagari"}", "Noto Sans Devanagari", sans-serif`,
            fontStyle: clip.fontStyle === "italic" ? "italic" : "normal",
            textDecoration: clip.textDecoration === "underline" ? "underline" : "none",
            ...textEffectStyle(clip.textEffect, clip.fill),
          }}
        />
      </div>
    );
  }

  if (clip.kind === "blur") {
    return (
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          width: clip.transform.width,
          height: clip.transform.height,
          backdropFilter: `blur(${clip.blurRadius}px)`,
          WebkitBackdropFilter: `blur(${clip.blurRadius}px)`,
          backgroundColor: "rgba(15, 23, 42, 0.25)",
          borderRadius: 12,
        }}
      />
    );
  }

  return null;
};

function combineEffects(list: EffectState[]): EffectState {
  const out = identityEffect();
  for (const e of list) {
    out.opacity *= e.opacity;
    out.tx += e.tx;
    out.ty += e.ty;
    out.scale *= e.scale;
    out.rotate += e.rotate;
    out.rotateY += e.rotateY;
    out.blur += e.blur;
    out.reveal = Math.min(out.reveal, e.reveal);
  }
  return out;
}

/**
 * Wraps a clip with transitions (in/out), motion, text entrance animation,
 * colour filters / effects and optional chroma-key background removal.
 */
const ClipVisual: React.FC<{
  clip: TimelineClip;
  useProxyMedia: boolean;
  trackMuted?: boolean;
  localMediaOverrides?: Record<string, string>;
}> = ({ clip, useProxyMedia, trackMuted = false, localMediaOverrides }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const localSec = frame / fps;

  // Backdrop-filter based blur boxes must not sit inside a filtered/faded group.
  if (clip.kind === "blur") {
    return <ClipVisualInner clip={clip} useProxyMedia={useProxyMedia} />;
  }

  const size = { width, height };
  const tDur = Math.max(
    0.05,
    Math.min(clip.transitionDurSec ?? 0.5, clip.durationSec * 0.45)
  );
  const inP =
    clip.transitionIn && clip.transitionIn !== "none"
      ? Math.min(1, localSec / tDur)
      : 1;
  const outP =
    clip.transitionOut && clip.transitionOut !== "none"
      ? Math.min(1, Math.max(0, clip.durationSec - localSec) / tDur)
      : 1;
  const isTextual =
    clip.kind === "text" ||
    clip.kind === "badge" ||
    (clip.kind === "shape" && Boolean(clip.text));
  const useTextAnim =
    isTextual && (!clip.transitionIn || clip.transitionIn === "none");

  const fx = combineEffects([
    transitionEffect(clip.transitionIn, inP, size),
    transitionEffect(clip.transitionOut, outP, size),
    motionEffect(clip.motion, localSec, clip.durationSec, size),
    useTextAnim ? textAnimationEffect(clip.textAnimation, localSec) : identityEffect(),
  ]);

  const shId = `sh-${clip.id}`;
  const useSharpen = !!clip.sharpen && clip.sharpen > 0;
  const live = liveEffectState(clip.liveEffect, localSec, frame);

  const filters = [
    clipFilterCss(clip),
    live.filter,
    fx.blur > 0 ? `blur(${fx.blur.toFixed(1)}px)` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const t = clip.transform;
  const transformCss = [
    `translate3d(${(fx.tx + live.tx).toFixed(2)}px, ${(fx.ty + live.ty).toFixed(2)}px, 0)`,
    fx.rotateY ? `perspective(1200px) rotateY(${fx.rotateY.toFixed(2)}deg)` : "",
    `scale(${fx.scale.toFixed(4)})`,
    fx.rotate ? `rotate(${fx.rotate.toFixed(2)}deg)` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const clipPath =
    fx.reveal < 1
      ? `inset(${Math.max(0, t.y)}px ${Math.max(
          0,
          width - (t.x + t.width) + (1 - fx.reveal) * t.width
        )}px ${Math.max(0, height - (t.y + t.height))}px ${Math.max(0, t.x)}px)`
      : undefined;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        willChange: "transform, opacity",
        opacity: fx.opacity * live.opacityMul,
        transform: transformCss,
        transformOrigin: `${t.x + t.width / 2}px ${t.y + t.height / 2}px`,
        filter: filters || undefined,
        clipPath,
        mixBlendMode:
          clip.blendMode && clip.blendMode !== "normal"
            ? (clip.blendMode as React.CSSProperties["mixBlendMode"])
            : undefined,
      }}
    >
      {useSharpen && (
        <svg width="0" height="0" style={{ position: "absolute" }}>
          <filter id={shId}>
            <feConvolveMatrix
              order="3"
              kernelMatrix={sharpenKernel(clip.sharpen ?? 0)}
              preserveAlpha="true"
            />
          </filter>
        </svg>
      )}
      <ClipVisualInner
        clip={clip}
        useProxyMedia={useProxyMedia}
        trackMuted={trackMuted}
        localMediaOverrides={localMediaOverrides}
      />
      {live.scanlines && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            backgroundImage:
              "repeating-linear-gradient(to bottom, rgba(0,0,0,0.22) 0px, rgba(0,0,0,0.22) 2px, transparent 2px, transparent 5px)",
          }}
        />
      )}
    </div>
  );
};

export const EditorComposition: React.FC<EditorCompositionProps> = ({
  project,
  useProxyMedia = false,
  localMediaOverrides,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const currentSec = frame / fps;

  const trackMap = new Map(project.tracks.map((t) => [t.id, t]));
  const visibleClips = project.clips.filter((c) => {
    const tr = trackMap.get(c.trackId);
    return !c.hidden && !tr?.hidden;
  });

  const mediaClips = visibleClips.filter(
    (c) =>
      (c.kind === "video" || c.kind === "image") &&
      !c.trackId.startsWith("track-overlay")
  );
  const pipOverlayMediaClips = visibleClips.filter(
    (c) =>
      (c.kind === "video" || c.kind === "image") &&
      c.trackId.startsWith("track-overlay")
  );
  const overlayClips = visibleClips.filter(
    (c) => c.kind === "badge" || c.kind === "text" || c.kind === "shape"
  );
  const blurClips = visibleClips.filter((c) => c.kind === "blur");
  const subtitleClips = visibleClips.filter((c) => c.kind === "subtitle");
  const audioClips = visibleClips.filter((c) => c.kind === "audio");

  const activeVoice = audioClips.some(
    (c) =>
      trackMap.get(c.trackId)?.type === "audio-voice" &&
      !trackMap.get(c.trackId)?.muted &&
      currentSec >= c.startSec &&
      currentSec <= c.startSec + c.durationSec
  );

  const activeSubs = subtitleClips.filter(
    (s) =>
      frame >= Math.round(s.startSec * fps) &&
      frame < Math.round((s.startSec + s.durationSec) * fps)
  );

  const tickerTranslate = interpolate(
    frame % 420,
    [0, 420],
    [width, -width * 1.5]
  );

  return (
    <DevanagariFontGate>
      <AbsoluteFill
        style={{
          backgroundColor: project.meta.background || "#090D16",
          fontFamily:
            '"Noto Sans Devanagari", "Mukta", "Hind", system-ui, sans-serif',
        }}
      >
        {project.meta.backgroundImage && (
          <Img
            src={project.meta.backgroundImage}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        )}
        {/* Audio tracks */}
        {audioClips.map((clip) => {
          const track = trackMap.get(clip.trackId);
          if (!clip.sourceUrl) return null;
          const duckFactor =
            clip.autoDucking && activeVoice ? 0.35 : 1;
          const localSec = Math.max(0, currentSec - clip.startSec);
          const fadeInMul =
            clip.fadeInSec > 0
              ? Math.min(1, localSec / clip.fadeInSec)
              : 1;
          const fadeOutMul =
            clip.fadeOutSec > 0
              ? Math.min(1, Math.max(0, clip.durationSec - localSec) / clip.fadeOutSec)
              : 1;
          const effectiveVolume = track?.muted
            ? 0
            : clip.volume * duckFactor * fadeInMul * fadeOutMul;
          return (
            <Sequence
              key={clip.id}
              from={Math.round(clip.startSec * fps)}
              durationInFrames={Math.max(1, Math.round(clip.durationSec * fps))}
            >
              <Audio
                src={clip.sourceUrl}
                startFrom={Math.round(clip.trimInSec * fps)}
                volume={effectiveVolume}
                playbackRate={clip.speed}
              />
            </Sequence>
          );
        })}

        {/* Visual Media Clips */}
        {mediaClips.map((clip) => (
          <Sequence
            key={clip.id}
            from={Math.round(clip.startSec * fps)}
            durationInFrames={Math.max(1, Math.round(clip.durationSec * fps))}
          >
            <ClipVisual
              clip={clip}
              useProxyMedia={useProxyMedia}
              trackMuted={!!trackMap.get(clip.trackId)?.muted}
              localMediaOverrides={localMediaOverrides}
            />
          </Sequence>
        ))}

        {/* Overlay / PiP Image & Video Clips */}
        {pipOverlayMediaClips.map((clip) => (
          <Sequence
            key={clip.id}
            from={Math.round(clip.startSec * fps)}
            durationInFrames={Math.max(1, Math.round(clip.durationSec * fps))}
            premountFor={30}
          >
            <ClipVisual
              clip={clip}
              useProxyMedia={useProxyMedia}
              trackMuted={!!trackMap.get(clip.trackId)?.muted}
              localMediaOverrides={localMediaOverrides}
            />
          </Sequence>
        ))}

        {/* Blur Boxes */}
        {blurClips.map((clip) => (
          <Sequence
            key={clip.id}
            from={Math.round(clip.startSec * fps)}
            durationInFrames={Math.max(1, Math.round(clip.durationSec * fps))}
          >
            <ClipVisual clip={clip} useProxyMedia={useProxyMedia} />
          </Sequence>
        ))}

        {/* Text, Badges & Overlays */}
        {overlayClips.map((clip) => (
          <Sequence
            key={clip.id}
            from={Math.round(clip.startSec * fps)}
            durationInFrames={Math.max(1, Math.round(clip.durationSec * fps))}
          >
            <ClipVisual clip={clip} useProxyMedia={useProxyMedia} />
          </Sequence>
        ))}

        {/* Burned-in Subtitles */}
        {activeSubs.map((activeSub) =>
          activeSub.text ? (
            <div
              key={activeSub.id}
              style={{
                position: "absolute",
                left: Math.round(
                  activeSub.transform?.width ? activeSub.transform.x : 48
                ),
                top: Math.round(
                  activeSub.transform?.width
                    ? activeSub.transform.y
                    : height - 180
                ),
                width: Math.round(activeSub.transform?.width || width - 96),
                minHeight: Math.round(activeSub.transform?.height || 64),
                backgroundColor:
                  !activeSub.bgColor || activeSub.bgColor === "transparent"
                    ? "transparent"
                    : activeSub.bgColor,
                borderRadius:
                  activeSub.bgColor && activeSub.bgColor !== "transparent"
                    ? 10
                    : 0,
                padding:
                  activeSub.bgColor && activeSub.bgColor !== "transparent"
                    ? "10px 18px"
                    : 0,
                textAlign: activeSub.align || "center",
                transform: `scale(${activeSub.transform?.scale ?? 1}) rotate(${activeSub.transform?.rotation ?? 0}deg)`,
              }}
            >
              <MatraSafeText
                text={activeSub.text}
                baseFontSize={activeSub.fontSize || 32}
                color={activeSub.fill || "#FFFFFF"}
                fontWeight={
                  activeSub.fontWeight ? Number(activeSub.fontWeight) : 700
                }
                textAlign={activeSub.align || "center"}
                maxLines={3}
                style={{
                  fontFamily: `"${activeSub.fontFamily || "Noto Sans Devanagari"}", "Noto Sans Devanagari", sans-serif`,
                  fontStyle:
                    activeSub.fontStyle === "italic" ? "italic" : "normal",
                  textDecoration:
                    activeSub.textDecoration === "underline"
                      ? "underline"
                      : "none",
                  ...textEffectStyle(
                    activeSub.textEffect,
                    activeSub.fill || "#FFFFFF"
                  ),
                }}
              />
            </div>
          ) : null
        )}

        {/* News Ticker Strip */}
        {project.meta.tickerText && (
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: 64,
              backgroundColor: project.meta.accentColor || "#DC2626",
              display: "flex",
              alignItems: "center",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                whiteSpace: "nowrap",
                color: "#FFFFFF",
                fontSize: 26,
                fontWeight: 700,
                transform: `translateX(${tickerTranslate}px)`,
              }}
            >
              {project.meta.tickerText}
            </div>
          </div>
        )}

        {/* Top-Right Channel Pill (only shown when explicitly set in meta) */}
        {project.meta.channelName ? (
          <div
            style={{
              position: "absolute",
              top: 24,
              right: 28,
              backgroundColor: "rgba(9, 13, 22, 0.72)",
              color: "#FFFFFF",
              padding: "8px 16px",
              borderRadius: 999,
              fontSize: 22,
              fontWeight: 700,
              border: `2px solid ${project.meta.accentColor || "#DC2626"}`,
            }}
          >
            {project.meta.channelName}
          </div>
        ) : null}

        {/* Location / Reporter */}
        {project.meta.location && height > 720 && (
          <div
            style={{
              position: "absolute",
              bottom: 72,
              left: 28,
              color: "#CBD5E1",
              fontSize: 20,
              fontWeight: 600,
            }}
          >
            📍 {project.meta.location} • {project.meta.reporter}
          </div>
        )}
      </AbsoluteFill>
    </DevanagariFontGate>
  );
};
