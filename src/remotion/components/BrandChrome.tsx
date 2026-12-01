import React from "react";
import { Img } from "remotion";
import type { BrandProps } from "../types";

export const SafeMediaBox: React.FC<{
  imageUrl?: string;
  fitMode?: "fit" | "fill";
  mediaLabel?: "none" | "file_photo" | "symbolic";
  borderRadius?: number;
}> = ({ imageUrl, fitMode = "fit", mediaLabel = "none", borderRadius = 16 }) => {
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        borderRadius,
        backgroundColor: "#0f172a",
      }}
    >
      {imageUrl ? (
        fitMode === "fit" ? (
          <>
            <Img
              src={imageUrl}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter: "blur(22px) brightness(0.55)",
                transform: "scale(1.12)",
              }}
            />
            <Img
              src={imageUrl}
              style={{
                position: "relative",
                width: "100%",
                height: "100%",
                objectFit: "contain",
              }}
            />
          </>
        ) : (
          <Img
            src={imageUrl}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        )
      ) : (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#94a3b8",
            fontSize: 24,
            fontFamily: '"Noto Sans Devanagari", sans-serif',
          }}
        >
          GOONJ NEWS MEDIA
        </div>
      )}

      {mediaLabel !== "none" && (
        <div
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            backgroundColor: "rgba(15, 23, 42, 0.82)",
            color: "#f8fafc",
            padding: "6px 14px",
            borderRadius: 6,
            fontSize: 18,
            fontWeight: 600,
            fontFamily: '"Noto Sans Devanagari", sans-serif',
          }}
        >
          {mediaLabel === "file_photo" ? "फाइल फोटो" : "प्रतीकात्मक तस्वीर"}
        </div>
      )}
    </div>
  );
};

export const BrandHeader: React.FC<{
  brand: BrandProps;
  dateText?: string;
  location?: string;
}> = ({ brand, dateText, location }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      width: "100%",
      gap: 16,
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 12,
          backgroundColor: brand.primaryColor,
          color: "#ffffff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 800,
          fontSize: 26,
        }}
      >
        G
      </div>
      <div>
        <div
          style={{
            fontSize: 28,
            fontWeight: 800,
            color: "#ffffff",
            lineHeight: 1.2,
          }}
        >
          {brand.channelName}
        </div>
        {brand.tagline && (
          <div style={{ fontSize: 15, color: "#cbd5e1", lineHeight: 1.3 }}>
            {brand.tagline}
          </div>
        )}
      </div>
    </div>

    <div style={{ textAlign: "right", fontSize: 18, color: "#e2e8f0" }}>
      {location && (
        <div style={{ fontWeight: 700, color: brand.accentColor }}>
          📍 {location}
        </div>
      )}
      {dateText && <div>{dateText}</div>}
    </div>
  </div>
);

export const BrandFooter: React.FC<{
  brand: BrandProps;
  reporterName?: string;
  showReporterCredit?: boolean;
  sponsorText?: string;
}> = ({ brand, reporterName, showReporterCredit, sponsorText }) => (
  <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 8 }}>
    {sponsorText && (
      <div
        style={{
          backgroundColor: "#f8fafc",
          color: "#0f172a",
          borderRadius: 8,
          padding: "6px 14px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: 18,
          fontWeight: 600,
        }}
      >
        <span
          style={{
            backgroundColor: brand.accentColor,
            color: "#ffffff",
            padding: "2px 8px",
            borderRadius: 4,
            fontSize: 14,
            fontWeight: 700,
          }}
        >
          विज्ञापन
        </span>
        <span>{sponsorText}</span>
      </div>
    )}

    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        fontSize: 18,
        color: "#cbd5e1",
        borderTop: "1px solid rgba(255,255,255,0.16)",
        paddingTop: 10,
      }}
    >
      <span>
        {showReporterCredit && reporterName
          ? `रिपोर्ट: ${reporterName}`
          : brand.website || brand.socialHandle || "@goonjnews"}
      </span>
      <span>{brand.phones || brand.socialHandle || "@goonjnews"}</span>
    </div>
  </div>
);
