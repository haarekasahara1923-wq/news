import {
  type DesignLayer,
  type DesignRatio,
  type GoonjDesign,
  getDesignDimensions,
} from "./types";

export interface DesignPresetMeta {
  id: string;
  code: string;
  name: string;
  nameHi: string;
  type: "flyer" | "thumbnail";
  supportedRatios: DesignRatio[];
  badge: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  textColor: string;
  layoutVariant: "hero-top" | "split-left" | "full-bleed" | "card-focus";
}

export const FLYER_PRESETS: DesignPresetMeta[] = [
  {
    id: "F1",
    code: "F1",
    name: "Breaking Red",
    nameHi: "ब्रेकिंग रेड",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "ब्रेकिंग न्यूज़",
    bgStart: "#7F1D1D",
    bgEnd: "#0F172A",
    accent: "#EF4444",
    textColor: "#FFFFFF",
    layoutVariant: "hero-top",
  },
  {
    id: "F2",
    code: "F2",
    name: "Dark Bulletin",
    nameHi: "डार्क बुलेटिन",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "मुख्य समाचार",
    bgStart: "#0F172A",
    bgEnd: "#1E293B",
    accent: "#3B82F6",
    textColor: "#FFFFFF",
    layoutVariant: "hero-top",
  },
  {
    id: "F3",
    code: "F3",
    name: "Spotlight Gold",
    nameHi: "स्पॉटलाइट गोल्ड",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "विशेष रिपोर्ट",
    bgStart: "#1E1B4B",
    bgEnd: "#312E81",
    accent: "#F59E0B",
    textColor: "#FFFFFF",
    layoutVariant: "card-focus",
  },
  {
    id: "F4",
    code: "F4",
    name: "Live Alert",
    nameHi: "लाइव अलर्ट",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "LIVE UPDATE",
    bgStart: "#991B1B",
    bgEnd: "#111827",
    accent: "#F97316",
    textColor: "#FFFFFF",
    layoutVariant: "full-bleed",
  },
  {
    id: "F5",
    code: "F5",
    name: "Clean Editorial",
    nameHi: "क्लीन एडिटोरियल",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "संपादकीय",
    bgStart: "#F8FAFC",
    bgEnd: "#E2E8F0",
    accent: "#1D4ED8",
    textColor: "#0F172A",
    layoutVariant: "card-focus",
  },
  {
    id: "F6",
    code: "F6",
    name: "Youth Vibrant",
    nameHi: "यूथ वाइब्रेंट",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "युवा विशेष",
    bgStart: "#4C1D95",
    bgEnd: "#0F172A",
    accent: "#EC4899",
    textColor: "#FFFFFF",
    layoutVariant: "hero-top",
  },
  {
    id: "F7",
    code: "F7",
    name: "Civic Update",
    nameHi: "नागरिक अपडेट",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "जनहित सूचना",
    bgStart: "#064E3B",
    bgEnd: "#0F172A",
    accent: "#10B981",
    textColor: "#FFFFFF",
    layoutVariant: "card-focus",
  },
  {
    id: "F8",
    code: "F8",
    name: "Business & Tech",
    nameHi: "बिज़नेस व टेक",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "टेक व व्यापार",
    bgStart: "#0C4A6E",
    bgEnd: "#090D16",
    accent: "#38BDF8",
    textColor: "#FFFFFF",
    layoutVariant: "split-left",
  },
  {
    id: "F9",
    code: "F9",
    name: "Investigative",
    nameHi: "खोजपरक रिपोर्ट",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "पड़ताल",
    bgStart: "#18181B",
    bgEnd: "#27272A",
    accent: "#EAB308",
    textColor: "#FFFFFF",
    layoutVariant: "full-bleed",
  },
  {
    id: "F10",
    code: "F10",
    name: "Morning Brief",
    nameHi: "मॉर्निंग ब्रीफ",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "सुबह की बड़ी खबरें",
    bgStart: "#1E3A8A",
    bgEnd: "#0F172A",
    accent: "#FB923C",
    textColor: "#FFFFFF",
    layoutVariant: "card-focus",
  },
  {
    id: "F11",
    code: "F11",
    name: "Community Story",
    nameHi: "समुदाय कथा",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "ग्राउंड रिपोर्ट",
    bgStart: "#701A75",
    bgEnd: "#1E1B4B",
    accent: "#F472B6",
    textColor: "#FFFFFF",
    layoutVariant: "hero-top",
  },
  {
    id: "F12",
    code: "F12",
    name: "Special Report",
    nameHi: "स्पेशल कवरेज",
    type: "flyer",
    supportedRatios: ["1:1", "4:5", "9:16"],
    badge: "खास पेशकश",
    bgStart: "#0F172A",
    bgEnd: "#450A0A",
    accent: "#DC2626",
    textColor: "#FFFFFF",
    layoutVariant: "split-left",
  },
];

export const YOUTUBE_PRESETS: DesignPresetMeta[] = [
  {
    id: "YT1",
    code: "YT1",
    name: "YT Breaking",
    nameHi: "यूट्यूब ब्रेकिंग",
    type: "thumbnail",
    supportedRatios: ["16:9"],
    badge: "BREAKING NEWS",
    bgStart: "#991B1B",
    bgEnd: "#0F172A",
    accent: "#FACC15",
    textColor: "#FFFFFF",
    layoutVariant: "split-left",
  },
  {
    id: "YT2",
    code: "YT2",
    name: "Face + Headline",
    nameHi: "फेस + हेडलाइन",
    type: "thumbnail",
    supportedRatios: ["16:9"],
    badge: "EXCLUSIVE",
    bgStart: "#0F172A",
    bgEnd: "#1D4ED8",
    accent: "#F97316",
    textColor: "#FFFFFF",
    layoutVariant: "split-left",
  },
  {
    id: "YT3",
    code: "YT3",
    name: "Two-Photo Split",
    nameHi: "दो-फोटो स्प्लिट",
    type: "thumbnail",
    supportedRatios: ["16:9"],
    badge: "आमने-सामने",
    bgStart: "#18181B",
    bgEnd: "#312E81",
    accent: "#EF4444",
    textColor: "#FFFFFF",
    layoutVariant: "card-focus",
  },
  {
    id: "YT4",
    code: "YT4",
    name: "Big Text Impact",
    nameHi: "बिग टेक्स्ट",
    type: "thumbnail",
    supportedRatios: ["16:9"],
    badge: "बड़ी खबर",
    bgStart: "#090D16",
    bgEnd: "#1E293B",
    accent: "#22C55E",
    textColor: "#FFFFFF",
    layoutVariant: "full-bleed",
  },
];

export const ALL_DESIGN_PRESETS: DesignPresetMeta[] = [
  ...FLYER_PRESETS,
  ...YOUTUBE_PRESETS,
];

export function buildDesignFromPreset(
  presetId: string,
  ratio?: DesignRatio
): GoonjDesign {
  const preset =
    ALL_DESIGN_PRESETS.find((p) => p.id === presetId) ?? FLYER_PRESETS[0];
  const targetRatio: DesignRatio =
    ratio && preset.supportedRatios.includes(ratio)
      ? ratio
      : preset.supportedRatios[0];
  const { width, height } = getDesignDimensions(targetRatio);

  const layers: DesignLayer[] = [];

  // Accent top bar
  layers.push({
    id: "accent-bar",
    name: "Accent Bar",
    type: "shape",
    shapeKind: "rect",
    x: 0,
    y: 0,
    width,
    height: 14,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fill: preset.accent,
    strokeWidth: 0,
    cornerRadius: 0,
  });

  if (preset.type === "thumbnail") {
    // 16:9 YouTube Thumbnail layouts
    if (preset.id === "YT3") {
      layers.push(
        {
          id: "photo-1",
          name: "Left Photo",
          type: "image",
          x: 24,
          y: 24,
          width: Math.round(width * 0.46),
          height: height - 200,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          src: "{{photo1}}",
          fitMode: "fill",
          focalPoint: { x: 0.5, y: 0.5 },
          flipX: false,
          flipY: false,
          brightness: 0,
          contrast: 0,
          blurRadius: 0,
          cornerRadius: 14,
        },
        {
          id: "photo-2",
          name: "Right Photo",
          type: "image",
          x: Math.round(width * 0.51),
          y: 24,
          width: Math.round(width * 0.46),
          height: height - 200,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          src: "{{photo2}}",
          fitMode: "fill",
          focalPoint: { x: 0.5, y: 0.5 },
          flipX: false,
          flipY: false,
          brightness: 0,
          contrast: 0,
          blurRadius: 0,
          cornerRadius: 14,
        }
      );
    } else if (preset.id !== "YT4") {
      layers.push({
        id: "photo-1",
        name: "Subject Photo",
        type: "image",
        x: Math.round(width * 0.52),
        y: 36,
        width: Math.round(width * 0.44),
        height: height - 72,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        src: "{{photo1}}",
        fitMode: "fill",
        focalPoint: { x: 0.5, y: 0.5 },
        flipX: false,
        flipY: false,
        brightness: 0,
        contrast: 0,
        blurRadius: 0,
        cornerRadius: 18,
      });
    }

    layers.push(
      {
        id: "badge-1",
        name: "YT Badge",
        type: "badge",
        x: 44,
        y: 44,
        width: 260,
        height: 54,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: preset.badge,
        fill: preset.accent,
        textColor: preset.id === "YT1" ? "#0F172A" : "#FFFFFF",
        fontSize: 26,
        cornerRadius: 8,
      },
      {
        id: "headline-1",
        name: "Headline",
        type: "text",
        x: 44,
        y: preset.id === "YT3" ? height - 156 : 130,
        width:
          preset.id === "YT3" || preset.id === "YT4"
            ? width - 88
            : Math.round(width * 0.45),
        height: preset.id === "YT3" ? 130 : 380,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: "{{headline}}",
        fontFamily: "Noto Sans Devanagari",
        fontSize: preset.id === "YT4" ? 72 : 56,
        fontWeight: "800",
        fill: preset.textColor,
        align: "left",
        lineHeight: 1.38,
        letterSpacing: 0,
        padding: 6,
        autoFit: true,
        minFontSize: 28,
      },
      {
        id: "meta-1",
        name: "Location & Channel",
        type: "text",
        x: 44,
        y: height - 66,
        width: Math.round(width * 0.48),
        height: 44,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: "📍 {{location}} • {{date}}",
        fontFamily: "Noto Sans Devanagari",
        fontSize: 24,
        fontWeight: "600",
        fill: "#E2E8F0",
        align: "left",
        lineHeight: 1.35,
        letterSpacing: 0,
        padding: 4,
        autoFit: true,
        minFontSize: 16,
      }
    );
  } else {
    // Flyer presets (1:1, 4:5, 9:16)
    const photoHeight =
      preset.layoutVariant === "full-bleed"
        ? Math.round(height * 0.56)
        : Math.round(height * 0.44);

    layers.push(
      {
        id: "photo-1",
        name: "News Photo",
        type: "image",
        x: 48,
        y: 112,
        width: width - 96,
        height: photoHeight,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        src: "{{photo1}}",
        fitMode: "fill",
        focalPoint: { x: 0.5, y: 0.5 },
        flipX: false,
        flipY: false,
        brightness: 0,
        contrast: 0,
        blurRadius: 0,
        cornerRadius: 16,
      },
      {
        id: "badge-1",
        name: "Category Badge",
        type: "badge",
        x: 48,
        y: 40,
        width: 280,
        height: 52,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: preset.badge,
        fill: preset.accent,
        textColor: "#FFFFFF",
        fontSize: 24,
        cornerRadius: 8,
      },
      {
        id: "headline-1",
        name: "Headline",
        type: "text",
        x: 48,
        y: 132 + photoHeight,
        width: width - 96,
        height: Math.round(height * 0.22),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: "{{headline}}",
        fontFamily: "Noto Sans Devanagari",
        fontSize: targetRatio === "9:16" ? 50 : 44,
        fontWeight: "800",
        fill: preset.textColor,
        align: "left",
        lineHeight: 1.4,
        letterSpacing: 0,
        padding: 6,
        autoFit: true,
        minFontSize: 22,
      },
      {
        id: "subhead-1",
        name: "Subheadline",
        type: "text",
        x: 48,
        y: 132 + photoHeight + Math.round(height * 0.21),
        width: width - 96,
        height: 80,
        rotation: 0,
        opacity: 0.9,
        visible: true,
        locked: false,
        text: "{{subhead}}",
        fontFamily: "Noto Sans Devanagari",
        fontSize: 26,
        fontWeight: "500",
        fill: preset.id === "F5" ? "#334155" : "#CBD5E1",
        align: "left",
        lineHeight: 1.4,
        letterSpacing: 0,
        padding: 4,
        autoFit: true,
        minFontSize: 16,
      },
      {
        id: "meta-1",
        name: "Location & Reporter",
        type: "text",
        x: 48,
        y: height - 118,
        width: width - 96,
        height: 40,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: "📍 {{location}}  •  {{date}}  •  रिपोर्ट: {{reporter}}",
        fontFamily: "Noto Sans Devanagari",
        fontSize: 21,
        fontWeight: "600",
        fill: preset.id === "F5" ? "#475569" : "#94A3B8",
        align: "left",
        lineHeight: 1.35,
        letterSpacing: 0,
        padding: 4,
        autoFit: true,
        minFontSize: 14,
      },
      {
        id: "footer-strip",
        name: "Bottom Red Strip (Editable)",
        type: "badge",
        x: 0,
        y: height - 64,
        width,
        height: 64,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        text: "ताज़ा और विश्वसनीय खबरों के लिए जुड़े रहें",
        fill: preset.accent,
        textColor: "#FFFFFF",
        fontSize: 26,
        cornerRadius: 0,
      }
    );
  }

  return {
    version: 1,
    type: preset.type,
    ratio: targetRatio,
    width,
    height,
    background: {
      type: "gradient",
      color: preset.bgStart,
      gradientStart: preset.bgStart,
      gradientEnd: preset.bgEnd,
    },
    layers,
  };
}

export function resizeDesignToRatio(
  design: GoonjDesign,
  targetRatio: DesignRatio
): GoonjDesign {
  const { width: nextW, height: nextH } = getDesignDimensions(targetRatio);
  const scaleX = nextW / design.width;
  const scaleY = nextH / design.height;
  const fontScale = Math.min(scaleX, scaleY);

  return {
    ...design,
    ratio: targetRatio,
    type: targetRatio === "16:9" ? "thumbnail" : "flyer",
    width: nextW,
    height: nextH,
    layers: design.layers.map((layer) => {
      const scaledBase = {
        ...layer,
        x: Math.round(layer.x * scaleX),
        y: Math.round(layer.y * scaleY),
        width: Math.max(20, Math.round(layer.width * scaleX)),
        height: Math.max(14, Math.round(layer.height * scaleY)),
      };
      if (scaledBase.type === "text") {
        return {
          ...scaledBase,
          fontSize: Math.max(
            scaledBase.minFontSize,
            Math.round(scaledBase.fontSize * Math.max(0.75, Math.min(1.25, fontScale)))
          ),
        };
      }
      if (scaledBase.type === "badge") {
        return {
          ...scaledBase,
          fontSize: Math.max(
            14,
            Math.round(scaledBase.fontSize * Math.max(0.75, Math.min(1.25, fontScale)))
          ),
        };
      }
      return scaledBase;
    }),
  };
}
