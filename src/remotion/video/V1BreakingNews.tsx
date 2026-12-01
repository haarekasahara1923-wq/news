import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { DevanagariFontGate, MatraSafeText } from "../components/MatraSafeText";
import { BrandHeader } from "../components/BrandChrome";
import type { VideoV1Props } from "../types";

export const V1BreakingNews: React.FC<VideoV1Props> = (props) => {
  const {
    aspectRatio,
    headline,
    tickerText,
    location,
    dateText,
    reporterName,
    showReporterCredit = true,
    videoUrl,
    imageUrl,
    voiceoverUrl,
    mediaLabel = "none",
    brand,
  } = props;

  const frame = useCurrentFrame();
  const { width, durationInFrames } = useVideoConfig();

  const introOpacity = interpolate(frame, [0, 18, 36, 48], [1, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const kenBurnsScale = interpolate(frame, [0, durationInFrames], [1, 1.08], {
    extrapolateRight: "clamp",
  });

  // Scrolling ticker across the bottom
  const tickerTranslate = interpolate(
    frame % 360,
    [0, 360],
    [width, -width * 1.4]
  );

  const isPortrait = aspectRatio === "9:16";

  return (
    <DevanagariFontGate>
      <AbsoluteFill
        style={{
          backgroundColor: "#090d16",
          fontFamily:
            '"Noto Sans Devanagari", "Mukta", "Hind", system-ui, sans-serif',
        }}
      >
        {/* Voiceover Audio if provided */}
        {voiceoverUrl && <Audio src={voiceoverUrl} />}

        {/* Main Media Layer */}
        <AbsoluteFill
          style={{
            padding: isPortrait ? "120px 28px 260px 28px" : "92px 44px 190px 44px",
          }}
        >
          <div
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              borderRadius: 18,
              overflow: "hidden",
              backgroundColor: "#0f172a",
            }}
          >
            {videoUrl ? (
              <OffthreadVideo
                src={videoUrl}
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            ) : imageUrl ? (
              <Img
                src={imageUrl}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${kenBurnsScale})`,
                }}
              />
            ) : (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#64748b",
                  fontSize: 28,
                }}
              >
                GOONJ NEWS VIDEO
              </div>
            )}

            {mediaLabel !== "none" && (
              <div
                style={{
                  position: "absolute",
                  top: 16,
                  right: 16,
                  backgroundColor: "rgba(15,23,42,0.8)",
                  color: "#fff",
                  padding: "6px 14px",
                  borderRadius: 6,
                  fontSize: 18,
                  fontWeight: 600,
                }}
              >
                {mediaLabel === "file_photo" ? "फाइल फोटो" : "प्रतीकात्मक तस्वीर"}
              </div>
            )}
          </div>
        </AbsoluteFill>

        {/* Top Brand Bar */}
        <div
          style={{
            position: "absolute",
            top: isPortrait ? 36 : 20,
            left: 36,
            right: 36,
          }}
        >
          <BrandHeader brand={brand} dateText={dateText} location={location} />
        </div>

        {/* Lower Third Headline + Breaking Band + Ticker */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: isPortrait ? 44 : 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              margin: "0 32px 10px 32px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                padding: "6px 18px",
                borderRadius: 6,
                fontSize: 22,
                fontWeight: 800,
              }}
            >
              BREAKING NEWS • बड़ी ख़बर
            </span>
            {showReporterCredit && reporterName && (
              <span
                style={{
                  backgroundColor: "rgba(15,23,42,0.88)",
                  color: "#f8fafc",
                  padding: "6px 16px",
                  borderRadius: 6,
                  fontSize: 20,
                }}
              >
                रिपोर्ट: {reporterName}
              </span>
            )}
          </div>

          <div
            style={{
              margin: "0 32px 12px 32px",
              backgroundColor: "rgba(29, 78, 216, 0.94)",
              borderLeft: `8px solid ${brand.accentColor}`,
              borderRadius: 12,
              padding: "12px 22px",
            }}
          >
            <MatraSafeText
              text={headline}
              baseFontSize={isPortrait ? 38 : 36}
              maxLines={2}
            />
          </div>

          {/* Scrolling Ticker */}
          <div
            style={{
              backgroundColor: brand.accentColor,
              color: "#ffffff",
              height: 48,
              display: "flex",
              alignItems: "center",
              overflow: "hidden",
              whiteSpace: "nowrap",
              fontSize: 22,
              fontWeight: 700,
            }}
          >
            <div style={{ transform: `translateX(${tickerTranslate}px)` }}>
              {tickerText}
            </div>
          </div>
        </div>

        {/* Animated Alert Intro Overlay (first 1.6s) */}
        {introOpacity > 0 && (
          <AbsoluteFill
            style={{
              opacity: introOpacity,
              backgroundColor: "rgba(15, 23, 42, 0.92)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 16,
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                padding: "14px 40px",
                borderRadius: 12,
                fontSize: 44,
                fontWeight: 800,
              }}
            >
              BREAKING NEWS
            </div>
            <div style={{ color: brand.accentColor, fontSize: 28, fontWeight: 700 }}>
              {brand.channelName} • {brand.tagline || "सच की गूंज"}
            </div>
          </AbsoluteFill>
        )}
      </AbsoluteFill>
    </DevanagariFontGate>
  );
};
