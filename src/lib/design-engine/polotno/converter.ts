import {
  type DesignLayer,
  type GoonjDesign,
  goonjDesignSchema,
} from "../types";

export interface PolotnoElement {
  id: string;
  type: "text" | "image" | "figure" | "svg";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  opacity?: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  fill?: string;
  align?: "left" | "center" | "right";
  lineHeight?: number;
  src?: string;
  subType?: string;
  cornerRadius?: number;
}

export interface PolotnoStoreJson {
  width: number;
  height: number;
  fonts: Array<{ fontFamily: string }>;
  pages: Array<{
    id: string;
    background: string;
    children: PolotnoElement[];
  }>;
}

export function isPolotnoTrialEnabled(): boolean {
  const flag = process.env.NEXT_PUBLIC_ENABLE_POLOTNO_TRIAL === "true";
  const key = Boolean(process.env.NEXT_PUBLIC_POLOTNO_KEY?.trim());
  const vercelEnv = process.env.VERCEL_ENV;
  const isProd = vercelEnv === "production";
  return flag && key && !isProd;
}

export function goonjDesignToPolotnoJson(design: GoonjDesign): {
  polotno: PolotnoStoreJson;
  warnings: string[];
} {
  const warnings: string[] = [];
  const children: PolotnoElement[] = [];

  for (const layer of design.layers) {
    if (layer.type === "text") {
      children.push({
        id: layer.id,
        type: "text",
        x: layer.x,
        y: layer.y,
        width: layer.width,
        height: layer.height,
        rotation: layer.rotation,
        opacity: layer.opacity,
        text: layer.text,
        fontSize: layer.fontSize,
        fontFamily: layer.fontFamily,
        fill: layer.fill,
        align: layer.align,
        lineHeight: layer.lineHeight,
      });
    } else if (layer.type === "image") {
      children.push({
        id: layer.id,
        type: "image",
        x: layer.x,
        y: layer.y,
        width: layer.width,
        height: layer.height,
        rotation: layer.rotation,
        opacity: layer.opacity,
        src: layer.src,
        cornerRadius: layer.cornerRadius,
      });
    } else if (layer.type === "shape") {
      children.push({
        id: layer.id,
        type: "figure",
        subType: layer.shapeKind,
        x: layer.x,
        y: layer.y,
        width: layer.width,
        height: layer.height,
        rotation: layer.rotation,
        opacity: layer.opacity,
        fill: layer.fill,
      });
    } else if (layer.type === "badge") {
      warnings.push(
        `Badge "${layer.name}" converted to separate rectangle + text elements in Polotno.`
      );
      children.push({
        id: `${layer.id}-bg`,
        type: "figure",
        subType: "rect",
        x: layer.x,
        y: layer.y,
        width: layer.width,
        height: layer.height,
        fill: layer.fill,
      });
      children.push({
        id: `${layer.id}-txt`,
        type: "text",
        x: layer.x,
        y: layer.y,
        width: layer.width,
        height: layer.height,
        text: layer.text,
        fontSize: layer.fontSize,
        fontFamily: "Noto Sans Devanagari",
        fill: layer.textColor,
        align: "center",
      });
    } else if (layer.type === "qr") {
      warnings.push(
        `QR layer "${layer.name}" (${layer.url}) is a Goonj native QR node; Polotno preview omits dynamic QR.`
      );
    }
  }

  return {
    polotno: {
      width: design.width,
      height: design.height,
      fonts: [{ fontFamily: "Noto Sans Devanagari" }, { fontFamily: "Mukta" }],
      pages: [
        {
          id: "page-1",
          background: design.background.gradientStart ?? design.background.color,
          children,
        },
      ],
    },
    warnings,
  };
}

export function polotnoJsonToGoonjDesign(polotno: PolotnoStoreJson): {
  design: GoonjDesign;
  warnings: string[];
} {
  const warnings: string[] = [];
  const page = polotno.pages[0];
  const layers: DesignLayer[] = [];

  for (const el of page?.children ?? []) {
    if (el.type === "text") {
      layers.push({
        id: el.id,
        name: "Text",
        type: "text",
        x: el.x,
        y: el.y,
        width: Math.max(20, el.width),
        height: Math.max(20, el.height),
        rotation: el.rotation ?? 0,
        opacity: el.opacity ?? 1,
        visible: true,
        locked: false,
        text: el.text ?? "",
        fontFamily: el.fontFamily ?? "Noto Sans Devanagari",
        fontSize: el.fontSize ?? 36,
        fontWeight: "700",
        fill: el.fill ?? "#FFFFFF",
        align: el.align ?? "left",
        lineHeight: el.lineHeight ?? 1.4,
        letterSpacing: 0,
        padding: 8,
        autoFit: true,
        minFontSize: 18,
      });
    } else if (el.type === "image" && el.src) {
      layers.push({
        id: el.id,
        name: "Image",
        type: "image",
        x: el.x,
        y: el.y,
        width: Math.max(20, el.width),
        height: Math.max(20, el.height),
        rotation: el.rotation ?? 0,
        opacity: el.opacity ?? 1,
        visible: true,
        locked: false,
        src: el.src,
        fitMode: "fill",
        focalPoint: { x: 0.5, y: 0.5 },
        flipX: false,
        flipY: false,
        brightness: 0,
        contrast: 0,
        blurRadius: 0,
        cornerRadius: el.cornerRadius ?? 0,
      });
    } else if (el.type === "figure") {
      layers.push({
        id: el.id,
        name: "Shape",
        type: "shape",
        shapeKind: "rect",
        x: el.x,
        y: el.y,
        width: Math.max(20, el.width),
        height: Math.max(20, el.height),
        rotation: el.rotation ?? 0,
        opacity: el.opacity ?? 1,
        visible: true,
        locked: false,
        fill: el.fill ?? "#1D4ED8",
        strokeWidth: 0,
        cornerRadius: 0,
      });
    } else {
      warnings.push(`Unsupported Polotno element type "${el.type}" skipped.`);
    }
  }

  const ratio =
    polotno.width === 1280 && polotno.height === 720
      ? "16:9"
      : polotno.height === 1350
      ? "4:5"
      : polotno.height === 1920
      ? "9:16"
      : "1:1";

  const candidate: GoonjDesign = goonjDesignSchema.parse({
    version: 1,
    type: ratio === "16:9" ? "thumbnail" : "flyer",
    ratio,
    width: polotno.width,
    height: polotno.height,
    background: {
      type: "solid",
      color: page?.background ?? "#0F172A",
    },
    layers,
  });

  return { design: candidate, warnings };
}
