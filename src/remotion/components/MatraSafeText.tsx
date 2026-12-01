import React, { useEffect, useState } from "react";
import { continueRender, delayRender } from "remotion";

const DEVANAGARI_FONT_CSS =
  "https://fonts.googleapis.com/css2?family=Hind:wght@500;600;700&family=Mukta:wght@500;700;800&family=Noto+Sans+Devanagari:wght@400;600;700;800&display=swap";

/**
 * Ensures Devanagari fonts (Noto Sans Devanagari, Mukta, Hind) are loaded
 * before Remotion renders a frame in Chromium.
 */
export const DevanagariFontGate: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [handle] = useState(() => delayRender("Loading Devanagari fonts"));

  useEffect(() => {
    let cancelled = false;
    const existing = document.querySelector(
      `link[href="${DEVANAGARI_FONT_CSS}"]`
    );
    if (!existing) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = DEVANAGARI_FONT_CSS;
      document.head.appendChild(link);
    }

    const done = () => {
      if (!cancelled) continueRender(handle);
    };

    if (document.fonts?.ready) {
      Promise.race([
        document.fonts.ready,
        new Promise((r) => setTimeout(r, 3000)),
      ]).then(done);
    } else {
      done();
    }

    return () => {
      cancelled = true;
    };
  }, [handle]);

  return <>{children}</>;
};

interface MatraSafeTextProps {
  text: string;
  baseFontSize: number;
  minFontSize?: number;
  maxCharsBeforeScale?: number;
  color?: string;
  fontWeight?: number;
  textAlign?: "left" | "center" | "right";
  maxLines?: number;
  style?: React.CSSProperties;
}

/**
 * Auto-fits Hindi/English text with generous line-height and vertical padding
 * so Devanagari matras (ि, ी, ु, ू, े, ै) never clip.
 */
export const MatraSafeText: React.FC<MatraSafeTextProps> = ({
  text,
  baseFontSize,
  minFontSize = 22,
  maxCharsBeforeScale = 45,
  color = "#FFFFFF",
  fontWeight = 700,
  textAlign = "left",
  maxLines = 3,
  style,
}) => {
  const len = text.trim().length;
  const scaleFactor =
    len > maxCharsBeforeScale
      ? Math.max(0.58, maxCharsBeforeScale / len)
      : 1;
  const computedSize = Math.max(minFontSize, Math.round(baseFontSize * scaleFactor));

  return (
    <div
      style={{
        fontFamily:
          '"Noto Sans Devanagari", "Mukta", "Hind", system-ui, sans-serif',
        fontSize: computedSize,
        fontWeight,
        color,
        textAlign,
        lineHeight: 1.42,
        paddingTop: "0.14em",
        paddingBottom: "0.14em",
        wordBreak: "break-word",
        display: "-webkit-box",
        WebkitLineClamp: maxLines,
        WebkitBoxOrient: "vertical",
        overflow: "hidden",
        ...style,
      }}
    >
      {text}
    </div>
  );
};
