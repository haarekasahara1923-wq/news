import React from "react";
import { AbsoluteFill } from "remotion";
import { DevanagariFontGate, MatraSafeText } from "../components/MatraSafeText";
import { SafeMediaBox } from "../components/BrandChrome";
import type { BrandProps } from "../types";

export interface YtThumbnailProps {
  headline: string;
  badgeText?: string;
  imageUrl?: string;
  brand: BrandProps;
}

export const YtThumbnail: React.FC<YtThumbnailProps> = ({
  headline,
  badgeText = "बड़ी ख़बर",
  imageUrl,
  brand,
}) => {
  return (
    <DevanagariFontGate>
      <AbsoluteFill
        style={{
          background: `linear-gradient(115deg, #090d16 0%, ${brand.primaryColor} 140%)`,
          padding: 40,
          display: "grid",
          gridTemplateColumns: "1.1fr 1fr",
          gap: 32,
          alignItems: "center",
          fontFamily:
            '"Noto Sans Devanagari", "Mukta", "Hind", system-ui, sans-serif',
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 20,
            justifyContent: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span
              style={{
                backgroundColor: "#dc2626",
                color: "#ffffff",
                padding: "8px 20px",
                borderRadius: 8,
                fontSize: 28,
                fontWeight: 800,
              }}
            >
              {badgeText}
            </span>
            <span
              style={{
                color: brand.accentColor,
                fontSize: 28,
                fontWeight: 800,
              }}
            >
              {brand.channelName}
            </span>
          </div>

          <MatraSafeText
            text={headline}
            baseFontSize={62}
            minFontSize={36}
            maxCharsBeforeScale={32}
            maxLines={3}
          />
        </div>

        <div style={{ height: "100%", width: "100%" }}>
          <SafeMediaBox imageUrl={imageUrl} fitMode="fill" borderRadius={22} />
        </div>
      </AbsoluteFill>
    </DevanagariFontGate>
  );
};
