import React from "react";
import { AbsoluteFill } from "remotion";
import { DevanagariFontGate, MatraSafeText } from "../components/MatraSafeText";
import {
  BrandFooter,
  BrandHeader,
  SafeMediaBox,
} from "../components/BrandChrome";
import type { FlyerCode, FlyerProps } from "../types";

interface ThemeMeta {
  badge: string;
  bgGradient: string;
  bandColor: string;
}

function getThemeMeta(code: FlyerCode, primary: string, accent: string): ThemeMeta {
  switch (code) {
    case "F1":
      return {
        badge: "ब्रेकिंग न्यूज़ • BREAKING",
        bgGradient: `linear-gradient(165deg, #0f172a 0%, #1e1b4b 60%, #450a0a 100%)`,
        bandColor: "#dc2626",
      };
    case "F2":
      return {
        badge: "बड़ी ख़बर • TOP STORY",
        bgGradient: `linear-gradient(165deg, #090d16 0%, ${primary} 120%)`,
        bandColor: accent,
      };
    case "F3":
      return {
        badge: "मुख्य बिंदु • KEY POINTS",
        bgGradient: `linear-gradient(165deg, #0f172a 0%, #1e3a8a 100%)`,
        bandColor: accent,
      };
    case "F4":
      return {
        badge: "तस्वीरों में • PHOTO COLLAGE",
        bgGradient: `linear-gradient(165deg, #0f172a 0%, #1e293b 100%)`,
        bandColor: primary,
      };
    case "F5":
      return {
        badge: "बयान • STATEMENT",
        bgGradient: `linear-gradient(165deg, #0f172a 0%, #172554 100%)`,
        bandColor: accent,
      };
    case "F6":
      return {
        badge: "● लाइव अपडेट • LIVE",
        bgGradient: `linear-gradient(165deg, #090d16 0%, #7f1d1d 110%)`,
        bandColor: "#ef4444",
      };
    case "F7":
      return {
        badge: "रोज़गार / परीक्षा अलर्ट • ALERT",
        bgGradient: `linear-gradient(165deg, #064e3b 0%, #0f172a 100%)`,
        bandColor: "#10b981",
      };
    case "F8":
      return {
        badge: "मौसम / ट्रैफ़िक अलर्ट",
        bgGradient: `linear-gradient(165deg, #0c4a6e 0%, #0f172a 100%)`,
        bandColor: "#f59e0b",
      };
    case "F9":
      return {
        badge: "आज की टॉप 5 ख़बरें • TOP 5",
        bgGradient: `linear-gradient(165deg, #1e1b4b 0%, #0f172a 100%)`,
        bandColor: accent,
      };
    case "F10":
      return {
        badge: "विनम्र श्रद्धांजलि • CONDOLENCE",
        bgGradient: `linear-gradient(165deg, #111827 0%, #1f2937 100%)`,
        bandColor: "#64748b",
      };
    case "F11":
      return {
        badge: "हार्दिक शुभकामनाएं • GREETINGS",
        bgGradient: `linear-gradient(165deg, #7c2d12 0%, #1e3a8a 100%)`,
        bandColor: accent,
      };
    case "F12":
      return {
        badge: "पहले और बाद • IMPACT",
        bgGradient: `linear-gradient(165deg, #0f172a 0%, #1e3a8a 100%)`,
        bandColor: accent,
      };
  }
}

export const FlyerTemplate: React.FC<FlyerProps> = (props) => {
  const {
    templateCode,
    aspectRatio,
    headline,
    subheadline,
    points = [],
    quote,
    speakerName,
    speakerRole,
    location,
    dateText,
    reporterName,
    showReporterCredit = true,
    imageUrl,
    secondaryImageUrl,
    fitMode = "fit",
    mediaLabel = "none",
    sponsorText,
    brand,
  } = props;

  const meta = getThemeMeta(templateCode, brand.primaryColor, brand.accentColor);
  const isTall = aspectRatio === "9:16";
  const isFourFive = aspectRatio === "4:5";
  const safePad = isTall ? "72px 48px 96px 48px" : "44px 44px 44px 44px";

  const isTwoPhoto = templateCode === "F4" || templateCode === "F12";
  const isPointsCard =
    templateCode === "F3" || templateCode === "F7" || templateCode === "F9";
  const isQuote = templateCode === "F5";

  return (
    <DevanagariFontGate>
      <AbsoluteFill
        style={{
          background: meta.bgGradient,
          padding: safePad,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: isTall ? 24 : 18,
          fontFamily:
            '"Noto Sans Devanagari", "Mukta", "Hind", system-ui, sans-serif',
        }}
      >
        <BrandHeader brand={brand} dateText={dateText} location={location} />

        {/* Category / Template Band */}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              backgroundColor: meta.bandColor,
              color: "#ffffff",
              padding: "8px 20px",
              borderRadius: 8,
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: 0.4,
            }}
          >
            {meta.badge}
          </div>
        </div>

        {/* Main Content Zone (adapts cleanly per ratio & template) */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: 18,
            minHeight: 0,
          }}
        >
          {isQuote ? (
            <div
              style={{
                flex: 1,
                backgroundColor: "rgba(255,255,255,0.08)",
                borderLeft: `8px solid ${brand.accentColor}`,
                borderRadius: 16,
                padding: 32,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 20,
              }}
            >
              <MatraSafeText
                text={`“${quote || headline}”`}
                baseFontSize={isTall ? 46 : 40}
                maxLines={5}
              />
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                {imageUrl && (
                  <div style={{ width: 96, height: 96, flexShrink: 0 }}>
                    <SafeMediaBox
                      imageUrl={imageUrl}
                      fitMode="fill"
                      borderRadius={48}
                    />
                  </div>
                )}
                <div>
                  <MatraSafeText
                    text={speakerName || headline}
                    baseFontSize={30}
                    color={brand.accentColor}
                    maxLines={1}
                  />
                  {speakerRole && (
                    <MatraSafeText
                      text={speakerRole}
                      baseFontSize={22}
                      fontWeight={500}
                      color="#cbd5e1"
                      maxLines={1}
                    />
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Media Window */}
              <div
                style={{
                  height: isTall ? 680 : isFourFive ? 520 : 390,
                  display: "grid",
                  gridTemplateColumns: isTwoPhoto ? "1fr 1fr" : "1fr",
                  gap: 14,
                }}
              >
                <SafeMediaBox
                  imageUrl={imageUrl}
                  fitMode={fitMode}
                  mediaLabel={mediaLabel}
                />
                {isTwoPhoto && (
                  <SafeMediaBox
                    imageUrl={secondaryImageUrl || imageUrl}
                    fitMode={fitMode}
                    mediaLabel={mediaLabel}
                  />
                )}
              </div>

              {/* Headline */}
              <MatraSafeText
                text={headline}
                baseFontSize={templateCode === "F2" ? 52 : isTall ? 46 : 40}
                maxLines={3}
              />

              {subheadline && (
                <MatraSafeText
                  text={subheadline}
                  baseFontSize={26}
                  fontWeight={500}
                  color="#cbd5e1"
                  maxLines={2}
                />
              )}

              {/* Points list for F3 / F7 / F9 */}
              {isPointsCard && points.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    backgroundColor: "rgba(15, 23, 42, 0.65)",
                    borderRadius: 14,
                    padding: "16px 20px",
                  }}
                >
                  {points.slice(0, 5).map((pt, idx) => (
                    <div
                      key={idx}
                      style={{ display: "flex", alignItems: "flex-start", gap: 12 }}
                    >
                      <span
                        style={{
                          backgroundColor: meta.bandColor,
                          color: "#ffffff",
                          borderRadius: 6,
                          padding: "2px 10px",
                          fontSize: 20,
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <MatraSafeText
                        text={pt}
                        baseFontSize={24}
                        fontWeight={600}
                        maxLines={2}
                      />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <BrandFooter
          brand={brand}
          reporterName={reporterName}
          showReporterCredit={showReporterCredit}
          sponsorText={sponsorText}
        />
      </AbsoluteFill>
    </DevanagariFontGate>
  );
};
