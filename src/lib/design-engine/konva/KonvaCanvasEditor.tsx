"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type Konva from "konva";
import QRCode from "qrcode";
import {
  Arrow,
  Circle,
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Rect,
  RegularPolygon,
  Stage,
  Star,
  Text,
  Transformer,
} from "react-konva";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowUp,
  CloudUpload,
  Crop,
  Copy,
  Download,
  Eye,
  EyeOff,
  Film,
  Grid,
  GripVertical,
  Hand,
  Image as ImageIcon,
  ImagePlus,
  Keyboard,
  Languages,
  Layers,
  LayoutTemplate,
  Lock,
  MousePointer2,
  Palette,
  QrCode,
  Redo2,
  Replace,
  Save,
  Shapes,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Wand2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  AiPromptStudioModal,
  type AiStudioResult,
} from "@/components/ai/AiPromptStudioModal";
import { ColorDropperButton } from "@/components/shared/ColorDropperButton";
import { ShortcutsModal } from "@/components/shared/ShortcutsModal";
import {
  DEFAULT_DESIGN_SHORTCUTS,
  type ShortcutActionId,
  type ShortcutBinding,
  loadShortcuts,
  matchesShortcut,
  saveShortcuts,
} from "@/lib/shortcuts";
import {
  type BadgeLayer,
  type DesignLayer,
  type DesignRatio,
  type GoonjDesign,
  type ImageLayer,
  type QrLayer,
  type ShapeLayer,
  type TextLayer,
  bindDesignPlaceholders,
  goonjDesignSchema,
} from "@/lib/design-engine/types";
import { loadEditorDraft, saveEditorDraft } from "@/lib/editor-session";

interface DesignEditorDraft {
  design: GoonjDesign;
  selectedId?: string | null;
  zoom?: number;
  stagePos?: { x: number; y: number };
  savedAt?: number;
}
import {
  FLYER_PRESETS,
  YOUTUBE_PRESETS,
  buildDesignFromPreset,
  resizeDesignToRatio,
} from "@/lib/design-engine/presets";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import {
  removeBackgroundFromUrl,
  type BgRemoveMode,
} from "@/lib/video-timeline/bg-remove";
import { buildStarterVideoProject } from "@/lib/video-timeline/presets";
import { recomputeProjectDuration } from "@/lib/video-timeline/ops";
import type { TimelineClip, VideoRatio } from "@/lib/video-timeline/types";

const DEFAULT_FONTS = [
  "Noto Sans Devanagari",
  "Mukta",
  "Hind",
  "Rozha One",
  "Kalam",
  "Yatra One",
  "Teko",
  "Tiro Devanagari Hindi",
  "Laila",
  "Poppins",
  "Montserrat",
  "Playfair Display",
  "Inter",
];

function injectAndLoadGoogleFont(fontName: string) {
  if (typeof document === "undefined") return;
  const clean = fontName.trim();
  if (!clean) return;
  const id = `gfont-${clean.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  if (!document.getElementById(id)) {
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(clean)}:wght@400;600;700;800&display=swap`;
    document.head.appendChild(link);
  }
  if ("fonts" in document) {
    document.fonts.load(`700 32px "${clean}"`).catch(() => undefined);
  }
}

const BADGE_PRESETS = [
  "ब्रेकिंग न्यूज़",
  "LIVE",
  "फाइल फोटो",
  "प्रतीकात्मक तस्वीर",
  "विज्ञापन",
];

const MAX_HISTORY = 60;
const SAFE_MARGIN = 48;

function useCorsImage(src: string): HTMLImageElement | null {
  const [loaded, setLoaded] = useState<{
    src: string;
    img: HTMLImageElement;
  } | null>(null);

  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!cancelled) setLoaded({ src, img });
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  return loaded && loaded.src === src ? loaded.img : null;
}

function useQrImage(
  url: string,
  fgColor: string,
  bgColor: string
): HTMLImageElement | null {
  const key = `${url}|${fgColor}|${bgColor}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    img: HTMLImageElement;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(url || "https://goonjnews.in", {
      margin: 1,
      width: 256,
      color: { dark: fgColor || "#0F172A", light: bgColor || "#FFFFFF" },
    })
      .then((dataUrl) => {
        if (cancelled) return;
        const img = new window.Image();
        img.onload = () => {
          if (!cancelled) setLoaded({ key, img });
        };
        img.src = dataUrl;
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [key, url, fgColor, bgColor]);

  return loaded && loaded.key === key ? loaded.img : null;
}

function CanvasImageNode({
  layer,
  isSelected,
  onSelect,
  onChange,
}: {
  layer: ImageLayer;
  isSelected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<ImageLayer>) => void;
}) {
  const img = useCorsImage(layer.src);

  const cropObj =
    img && layer.crop
      ? {
          x: Math.round(img.naturalWidth * layer.crop.xPct),
          y: Math.round(img.naturalHeight * layer.crop.yPct),
          width: Math.max(10, Math.round(img.naturalWidth * layer.crop.wPct)),
          height: Math.max(10, Math.round(img.naturalHeight * layer.crop.hPct)),
        }
      : undefined;

  return (
    <KonvaImage
      id={layer.id}
      image={img ?? undefined}
      crop={cropObj}
      x={layer.x}
      y={layer.y}
      width={layer.width}
      height={layer.height}
      rotation={layer.rotation}
      opacity={layer.opacity}
      visible={layer.visible}
      draggable={!layer.locked}
      cornerRadius={layer.cornerRadius}
      scaleX={layer.flipX ? -1 : 1}
      scaleY={layer.flipY ? -1 : 1}
      offsetX={layer.flipX ? layer.width : 0}
      offsetY={layer.flipY ? layer.height : 0}
      onClick={onSelect}
      onTap={onSelect}
      onDragEnd={(e) => {
        onChange({ x: Math.round(e.target.x()), y: Math.round(e.target.y()) });
      }}
      onTransformEnd={(e) => {
        const node = e.target;
        const scaleX = Math.abs(node.scaleX());
        const scaleY = Math.abs(node.scaleY());
        node.scaleX(layer.flipX ? -1 : 1);
        node.scaleY(layer.flipY ? -1 : 1);
        onChange({
          x: Math.round(node.x()),
          y: Math.round(node.y()),
          width: Math.max(20, Math.round(node.width() * scaleX)),
          height: Math.max(20, Math.round(node.height() * scaleY)),
          rotation: Math.round(node.rotation()),
        });
      }}
      stroke={layer.strokeWidth ? layer.stroke ?? "#FFFFFF" : isSelected ? "#38BDF8" : undefined}
      strokeWidth={layer.strokeWidth ? layer.strokeWidth : isSelected ? 1 : 0}
    />
  );
}

function CanvasShapeNode({
  layer,
  draggable,
  onSelect,
  onDragMove,
  onDragEnd,
  onChange,
}: {
  layer: ShapeLayer;
  draggable: boolean;
  onSelect: () => void;
  onDragMove: (e: Konva.KonvaEventObject<DragEvent>) => void;
  onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => void;
  onChange: (patch: Partial<ShapeLayer>) => void;
}) {
  const fillImg = useCorsImage(layer.fillImageUrl ?? "");
  const w = layer.width;
  const h = layer.height;
  const r = Math.min(w, h) / 2;

  if (layer.fillImageUrl && fillImg) {
    const scale = layer.fillImageScale ?? 1;
    const offX = layer.fillImageOffsetX ?? 0;
    const offY = layer.fillImageOffsetY ?? 0;
    const imgW = fillImg.naturalWidth || w;
    const imgH = fillImg.naturalHeight || h;
    const imgAspect = imgW / imgH;
    const boxAspect = w / h;
    const baseW = imgAspect > boxAspect ? h * imgAspect : w;
    const baseH = imgAspect > boxAspect ? h : w / imgAspect;
    const drawW = baseW * scale;
    const drawH = baseH * scale;
    const drawX = (w - drawW) / 2 + offX;
    const drawY = (h - drawH) / 2 + offY;

    return (
      <Group
        id={layer.id}
        x={layer.x}
        y={layer.y}
        width={w}
        height={h}
        rotation={layer.rotation}
        opacity={layer.opacity}
        draggable={draggable}
        onClick={onSelect}
        onTap={onSelect}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onTransformEnd={(e) => {
          const node = e.target;
          const sx = node.scaleX();
          const sy = node.scaleY();
          node.scaleX(1);
          node.scaleY(1);
          onChange({
            x: Math.round(node.x()),
            y: Math.round(node.y()),
            width: Math.max(20, Math.round(w * sx)),
            height: Math.max(20, Math.round(h * sy)),
            rotation: Math.round(node.rotation()),
          });
        }}
        clipFunc={(ctx) => {
          ctx.beginPath();
          if (layer.shapeKind === "circle") {
            ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
          } else if (layer.shapeKind === "triangle") {
            ctx.moveTo(w / 2, 0);
            ctx.lineTo(w, h);
            ctx.lineTo(0, h);
            ctx.closePath();
          } else if (layer.shapeKind === "diamond") {
            ctx.moveTo(w / 2, 0);
            ctx.lineTo(w, h / 2);
            ctx.lineTo(w / 2, h);
            ctx.lineTo(0, h / 2);
            ctx.closePath();
          } else if (layer.shapeKind === "pill") {
            const rad = Math.min(w, h) / 2;
            ctx.roundRect(0, 0, w, h, rad);
          } else {
            ctx.roundRect(0, 0, w, h, layer.cornerRadius || 0);
          }
        }}
      >
        <KonvaImage
          image={fillImg}
          x={drawX}
          y={drawY}
          width={drawW}
          height={drawH}
        />
        {(layer.strokeWidth ?? 0) > 0 && (
          <Rect
            width={w}
            height={h}
            stroke={layer.stroke ?? "#FFFFFF"}
            strokeWidth={layer.strokeWidth}
            cornerRadius={
              layer.shapeKind === "circle" || layer.shapeKind === "pill"
                ? r
                : layer.cornerRadius
            }
            listening={false}
          />
        )}
      </Group>
    );
  }

  const common = {
    id: layer.id,
    x: layer.x,
    y: layer.y,
    rotation: layer.rotation,
    opacity: layer.opacity,
    draggable,
    fill: layer.fill,
    stroke: layer.stroke,
    strokeWidth: layer.strokeWidth,
    onClick: onSelect,
    onTap: onSelect,
    onDragMove,
    onDragEnd,
  };

  if (layer.shapeKind === "circle") {
    return <Circle {...common} x={layer.x + r} y={layer.y + r} radius={r} />;
  }
  if (layer.shapeKind === "triangle") {
    return (
      <RegularPolygon
        {...common}
        x={layer.x + r}
        y={layer.y + r}
        sides={3}
        radius={r}
      />
    );
  }
  if (layer.shapeKind === "diamond") {
    return (
      <RegularPolygon
        {...common}
        x={layer.x + r}
        y={layer.y + r}
        sides={4}
        radius={r}
      />
    );
  }
  if (layer.shapeKind === "hexagon") {
    return (
      <RegularPolygon
        {...common}
        x={layer.x + r}
        y={layer.y + r}
        sides={6}
        radius={r}
      />
    );
  }
  if (layer.shapeKind === "star") {
    return (
      <Star
        {...common}
        x={layer.x + r}
        y={layer.y + r}
        numPoints={5}
        innerRadius={r / 2}
        outerRadius={r}
      />
    );
  }
  if (layer.shapeKind === "arrow") {
    return (
      <Arrow
        {...common}
        points={[0, 0, w, 0]}
        pointerLength={18}
        pointerWidth={18}
      />
    );
  }
  if (layer.shapeKind === "line") {
    return (
      <Line
        {...common}
        points={[0, 0, w, 0]}
        stroke={layer.fill}
        strokeWidth={Math.max(4, layer.strokeWidth || 6)}
      />
    );
  }

  return (
    <Rect
      {...common}
      width={w}
      height={h}
      cornerRadius={layer.shapeKind === "pill" ? Math.min(w, h) / 2 : layer.cornerRadius}
      onTransformEnd={(e) => {
        const node = e.target;
        const sx = node.scaleX();
        const sy = node.scaleY();
        node.scaleX(1);
        node.scaleY(1);
        onChange({
          x: Math.round(node.x()),
          y: Math.round(node.y()),
          width: Math.max(16, Math.round(node.width() * sx)),
          height: Math.max(16, Math.round(node.height() * sy)),
          rotation: Math.round(node.rotation()),
        });
      }}
    />
  );
}

function CanvasQrNode({
  layer,
  onSelect,
  onChange,
}: {
  layer: QrLayer;
  onSelect: () => void;
  onChange: (patch: Partial<QrLayer>) => void;
}) {
  const img = useQrImage(layer.url, layer.fgColor, layer.bgColor);

  return (
    <KonvaImage
      id={layer.id}
      image={img ?? undefined}
      x={layer.x}
      y={layer.y}
      width={layer.width}
      height={layer.height}
      rotation={layer.rotation}
      opacity={layer.opacity}
      visible={layer.visible}
      draggable={!layer.locked}
      cornerRadius={8}
      onClick={onSelect}
      onTap={onSelect}
      onDragEnd={(e) =>
        onChange({ x: Math.round(e.target.x()), y: Math.round(e.target.y()) })
      }
      onTransformEnd={(e) => {
        const node = e.target;
        const sx = Math.abs(node.scaleX());
        const sy = Math.abs(node.scaleY());
        node.scaleX(1);
        node.scaleY(1);
        const side = Math.max(60, Math.round(Math.max(node.width() * sx, node.height() * sy)));
        onChange({
          x: Math.round(node.x()),
          y: Math.round(node.y()),
          width: side,
          height: side,
          rotation: Math.round(node.rotation()),
        });
      }}
    />
  );
}

function CanvasBackgroundImage({
  src,
  width,
  height,
  opacity,
}: {
  src: string;
  width: number;
  height: number;
  opacity: number;
}) {
  const img = useCorsImage(src);
  if (!img) return null;
  return (
    <KonvaImage
      image={img}
      x={0}
      y={0}
      width={width}
      height={height}
      opacity={opacity}
      listening={false}
    />
  );
}

interface BrandKitData {
  channelName?: string;
  tagline?: string;
  logoLightUrl?: string | null;
  logoDarkUrl?: string | null;
  watermarkUrl?: string | null;
  primaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
  website?: string;
  socialHandles?: Record<string, string>;
}

interface GalleryItemData {
  id: string;
  title: string;
  kind: string;
  mediaUrl: string;
}

export interface SavedDesignSummary {
  id: string;
  type: string;
  ratio: string;
  updatedAt: string;
}

export interface KonvaCanvasEditorProps {
  projectId?: string;
  designId: string;
  initialDesign: GoonjDesign;
  newsBindings?: Record<string, string | undefined>;
  savingState: "idle" | "saving" | "saved" | "error";
  savedDesigns?: SavedDesignSummary[];
  onSelectSavedDesign?: (id: string) => void;
  onSaveAsNewFlyer?: (design: GoonjDesign) => Promise<void>;
  onDeleteDesigns?: (ids: string[]) => Promise<void>;
  onAutosave: (design: GoonjDesign) => void;
  onSaveVersion: (design: GoonjDesign) => Promise<void>;
}

interface CustomTemplateItem {
  id: string;
  name: string;
  design: GoonjDesign;
}

const CUSTOM_TEMPLATES_KEY = "myportal:customFlyerTemplates";

export default function KonvaCanvasEditor({
  projectId,
  designId,
  initialDesign,
  newsBindings = {},
  savingState,
  savedDesigns = [],
  onSelectSavedDesign,
  onSaveAsNewFlyer,
  onDeleteDesigns,
  onAutosave,
  onSaveVersion,
}: KonvaCanvasEditorProps) {
  const router = useRouter();
  const [design, setDesign] = useState<GoonjDesign>(initialDesign);
  const [history, setHistory] = useState<GoonjDesign[]>([initialDesign]);
  const [historyIdx, setHistoryIdx] = useState<number>(0);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialDesign.layers[0]?.id ?? null
  );
  const [toolMode, setToolMode] = useState<"select" | "pan">("select");
  const [leftTab, setLeftTab] = useState<
    "elements" | "layers" | "templates" | "brand" | "gallery"
  >("elements");
  const [mobileSubTab, setMobileSubTab] = useState<
    "inspector" | "elements" | "layers" | "templates" | "brand" | "gallery"
  >("inspector");
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);
  const [showAiStudio, setShowAiStudio] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [shortcuts, setShortcuts] = useState<ShortcutBinding[]>(() =>
    loadShortcuts("myportal:designShortcuts", DEFAULT_DESIGN_SHORTCUTS)
  );
  const [showMoreTools, setShowMoreTools] = useState(false);
  const [showCropPanel, setShowCropPanel] = useState(false);
  const [bgTolerance, setBgTolerance] = useState(0.2);
  const [bgBusy, setBgBusy] = useState(false);
  const [origImgSrcMap, setOrigImgSrcMap] = useState<Record<string, string>>({});
  const [selectedSavedIds, setSelectedSavedIds] = useState<string[]>([]);
  const [deletingSaved, setDeletingSaved] = useState(false);
  const [makingVideo, setMakingVideo] = useState(false);
  const [customTemplates, setCustomTemplates] = useState<CustomTemplateItem[]>(
    () => {
      if (typeof window === "undefined") return [];
      try {
        const raw = window.localStorage.getItem(CUSTOM_TEMPLATES_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as CustomTemplateItem[];
          return Array.isArray(parsed) ? parsed : [];
        }
      } catch {
        /* ignore */
      }
      return [];
    }
  );
  const [customTemplateName, setCustomTemplateName] = useState("");
  const [customFonts, setCustomFonts] = useState<string[]>(DEFAULT_FONTS);
  const [newFontInput, setNewFontInput] = useState("");
  const pinchDistRef = useRef<number | null>(null);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [snapGuideX, setSnapGuideX] = useState<number | null>(null);
  const [snapGuideY, setSnapGuideY] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number>(0.52);
  const [stagePos, setStagePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<false | "png" | "jpg" | "cloud">(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const [brandKit, setBrandKit] = useState<BrandKitData | null>(null);
  const [galleryItems, setGalleryItems] = useState<GalleryItemData[]>([]);
  const [aiSuggestion, setAiSuggestion] = useState<{
    layerId: string;
    text: string;
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const maxExportRatio = useMemo(() => {
    const raw = Number(process.env.NEXT_PUBLIC_DESIGN_MAX_EXPORT_PIXEL_RATIO ?? "2");
    return Number.isFinite(raw) ? Math.min(3, Math.max(1, raw)) : 2;
  }, []);

  const fitToScreen = useCallback(
    (w = design.width, h = design.height) => {
      const el = containerRef.current;
      if (!el) return;
      const pad = 16;
      const availW = Math.max(280, el.clientWidth - pad);
      const availH = Math.max(300, el.clientHeight - pad);
      const nextZoom = Math.min(availW / w, availH / h, 1.25);
      setZoom(Number(nextZoom.toFixed(2)));
      setStagePos({ x: 0, y: 0 });
    },
    [design.width, design.height]
  );

  useEffect(() => {
    fitToScreen();
  }, [fitToScreen]);

  // Preload Devanagari fonts
  useEffect(() => {
    if (typeof document === "undefined" || !("fonts" in document)) return;
    for (const font of DEFAULT_FONTS.slice(0, 4)) {
      document.fonts.load(`700 32px "${font}"`).catch(() => undefined);
    }
  }, []);

  // Lazy-load Brand Kit & Gallery
  useEffect(() => {
    fetch("/api/admin/branding")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.branding) setBrandKit(d.branding as BrandKitData);
      })
      .catch(() => undefined);

    fetch("/api/admin/gallery")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.items)) {
          setGalleryItems(
            (d.items as GalleryItemData[]).filter((i) => i.kind === "image")
          );
        }
      })
      .catch(() => undefined);
  }, []);

  // Attach Konva Transformer
  useEffect(() => {
    const tr = transformerRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;

    if (!selectedId || toolMode === "pan") {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }

    const layer = design.layers.find((l) => l.id === selectedId);
    if (!layer || layer.locked || !layer.visible) {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }

    if (showCropPanel && layer.type === "image") {
      const cropNode = stage.findOne("#crop-handle-box");
      if (cropNode) {
        tr.nodes([cropNode]);
        tr.getLayer()?.batchDraw();
        return;
      }
    }

    const node = stage.findOne(`#${selectedId}`);
    if (node) {
      tr.nodes([node]);
      tr.getLayer()?.batchDraw();
    } else {
      tr.nodes([]);
    }
  }, [selectedId, design.layers, toolMode, showCropPanel]);

  const historyRef = useRef<GoonjDesign[]>([initialDesign]);
  const historyIdxRef = useRef<number>(0);
  const designRef = useRef<GoonjDesign>(initialDesign);

  useEffect(() => {
    designRef.current = design;
  }, [design]);

  const commitDesign = useCallback(
    (updater: (prev: GoonjDesign) => GoonjDesign) => {
      const next = updater(designRef.current);
      designRef.current = next;
      setDesign(next);

      const sliced = historyRef.current.slice(0, historyIdxRef.current + 1);
      const pushed = [...sliced, next].slice(-MAX_HISTORY);
      historyRef.current = pushed;
      historyIdxRef.current = pushed.length - 1;
      setHistory(pushed);
      setHistoryIdx(pushed.length - 1);

      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(() => {
        onAutosave(next);
      }, 900);

      saveEditorDraft<DesignEditorDraft>(
        `goonj-design-draft-${designId || projectId}`,
        {
          design: next,
          selectedId,
          zoom,
          stagePos,
          savedAt: Date.now(),
        }
      );
    },
    [designId, onAutosave, projectId, selectedId, stagePos, zoom]
  );

  useEffect(() => {
    const draftKey = `goonj-design-draft-${designId || projectId}`;
    const draft = loadEditorDraft<DesignEditorDraft>(draftKey);
    if (!draft?.design) return;
    const parsed = goonjDesignSchema.safeParse(draft.design);
    if (!parsed.success) return;
    const timer = window.setTimeout(() => {
      designRef.current = parsed.data;
      setDesign(parsed.data);
      historyRef.current = [parsed.data];
      historyIdxRef.current = 0;
      setHistory([parsed.data]);
      setHistoryIdx(0);
      if (draft.selectedId) {
        setSelectedId(draft.selectedId);
      }
      if (
        typeof draft.zoom === "number" &&
        Number.isFinite(draft.zoom) &&
        draft.zoom > 0.05
      ) {
        setZoom(draft.zoom);
      }
      if (
        draft.stagePos &&
        Number.isFinite(draft.stagePos.x) &&
        Number.isFinite(draft.stagePos.y)
      ) {
        setStagePos(draft.stagePos);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [designId, projectId]);

  useEffect(() => {
    const draftKey = `goonj-design-draft-${designId || projectId}`;
    const persistNow = () => {
      saveEditorDraft<DesignEditorDraft>(draftKey, {
        design: designRef.current,
        selectedId,
        zoom,
        stagePos,
        savedAt: Date.now(),
      });
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
        onAutosave(designRef.current);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") persistNow();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", persistNow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", persistNow);
    };
  }, [designId, onAutosave, projectId, selectedId, stagePos, zoom]);

  const canUndo = historyIdx > 0;
  const canRedo = historyIdx < history.length - 1;

  const undo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    const nextIdx = historyIdxRef.current - 1;
    const snap = historyRef.current[nextIdx];
    if (!snap) return;
    historyIdxRef.current = nextIdx;
    designRef.current = snap;
    setHistoryIdx(nextIdx);
    setDesign(snap);
    onAutosave(snap);
  }, [onAutosave]);

  const redo = useCallback(() => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    const nextIdx = historyIdxRef.current + 1;
    const snap = historyRef.current[nextIdx];
    if (!snap) return;
    historyIdxRef.current = nextIdx;
    designRef.current = snap;
    setHistoryIdx(nextIdx);
    setDesign(snap);
    onAutosave(snap);
  }, [onAutosave]);

  const updateLayer = useCallback(
    (id: string, patch: Partial<DesignLayer>) => {
      commitDesign((prev) => ({
        ...prev,
        layers: prev.layers.map((layer) =>
          layer.id === id ? ({ ...layer, ...patch } as DesignLayer) : layer
        ),
      }));
    },
    [commitDesign]
  );

  const deleteLayer = useCallback(
    (id: string) => {
      commitDesign((prev) => ({
        ...prev,
        layers: prev.layers.filter((l) => l.id !== id),
      }));
      if (selectedId === id) setSelectedId(null);
    },
    [commitDesign, selectedId]
  );

  const duplicateLayer = useCallback(
    (id: string) => {
      const target = design.layers.find((l) => l.id === id);
      if (!target) return;
      const copy: DesignLayer = {
        ...target,
        id: `${target.type}-${Date.now().toString(36)}`,
        name: `${target.name} Copy`,
        x: target.x + 24,
        y: target.y + 24,
      };
      commitDesign((prev) => ({
        ...prev,
        layers: [...prev.layers, copy],
      }));
      setSelectedId(copy.id);
    },
    [design.layers, commitDesign]
  );

  const moveLayerOrder = useCallback(
    (id: string, dir: "up" | "down") => {
      commitDesign((prev) => {
        const idx = prev.layers.findIndex((l) => l.id === id);
        if (idx === -1) return prev;
        const swapWith = dir === "up" ? idx + 1 : idx - 1;
        if (swapWith < 0 || swapWith >= prev.layers.length) return prev;
        const copy = [...prev.layers];
        [copy[idx], copy[swapWith]] = [copy[swapWith], copy[idx]];
        return { ...prev, layers: copy };
      });
    },
    [commitDesign]
  );

  const alignLayer = (
    id: string,
    mode: "left" | "centerH" | "right" | "top" | "centerV" | "bottom"
  ) => {
    const l = design.layers.find((item) => item.id === id);
    if (!l) return;
    if (mode === "left") updateLayer(id, { x: SAFE_MARGIN });
    if (mode === "centerH")
      updateLayer(id, { x: Math.round((design.width - l.width) / 2) });
    if (mode === "right")
      updateLayer(id, { x: Math.max(0, design.width - l.width - SAFE_MARGIN) });
    if (mode === "top") updateLayer(id, { y: SAFE_MARGIN });
    if (mode === "centerV")
      updateLayer(id, { y: Math.round((design.height - l.height) / 2) });
    if (mode === "bottom")
      updateLayer(id, { y: Math.max(0, design.height - l.height - SAFE_MARGIN) });
  };

  // Snap-to-guides during drag
  const handleNodeDragMove = (
    e: Konva.KonvaEventObject<DragEvent>,
    layerWidth: number,
    layerHeight: number
  ) => {
    if (!showGuides) return;
    const node = e.target;
    const threshold = 10;
    const centerX = design.width / 2;
    const centerY = design.height / 2;
    const nodeCenterX = node.x() + layerWidth / 2;
    const nodeCenterY = node.y() + layerHeight / 2;

    let guideX: number | null = null;
    let guideY: number | null = null;

    if (Math.abs(nodeCenterX - centerX) < threshold) {
      node.x(centerX - layerWidth / 2);
      guideX = centerX;
    } else if (Math.abs(node.x() - SAFE_MARGIN) < threshold) {
      node.x(SAFE_MARGIN);
      guideX = SAFE_MARGIN;
    }

    if (Math.abs(nodeCenterY - centerY) < threshold) {
      node.y(centerY - layerHeight / 2);
      guideY = centerY;
    } else if (Math.abs(node.y() - SAFE_MARGIN) < threshold) {
      node.y(SAFE_MARGIN);
      guideY = SAFE_MARGIN;
    }

    setSnapGuideX(guideX);
    setSnapGuideY(guideY);
  };

  useEffect(() => {
    const shortcutMap = new Map<ShortcutActionId, string>(
      shortcuts.map((s) => [s.id, s.combo])
    );
    const match = (e: KeyboardEvent, id: ShortcutActionId) => {
      const combo = shortcutMap.get(id);
      return combo ? matchesShortcut(e, combo) : false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isEditingInput =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (match(e, "undo")) {
        if (isEditingInput) return;
        e.preventDefault();
        undo();
      } else if (match(e, "redo")) {
        if (isEditingInput) return;
        e.preventDefault();
        redo();
      } else if (
        (match(e, "bold") || match(e, "italic") || match(e, "underline")) &&
        selectedId
      ) {
        const sel = designRef.current.layers.find((l) => l.id === selectedId);
        if (sel && sel.type === "text") {
          e.preventDefault();
          if (match(e, "bold")) {
            updateLayer(sel.id, {
              fontWeight: Number(sel.fontWeight) >= 700 ? "400" : "700",
            });
          } else if (match(e, "italic")) {
            updateLayer(sel.id, {
              fontStyle: sel.fontStyle === "italic" ? "normal" : "italic",
            });
          } else if (match(e, "underline")) {
            updateLayer(sel.id, {
              textDecoration: sel.textDecoration === "underline" ? "" : "underline",
            });
          }
        }
      } else if (match(e, "duplicate") && selectedId && !isEditingInput) {
        e.preventDefault();
        duplicateLayer(selectedId);
      } else if (
        !isEditingInput &&
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedId
      ) {
        e.preventDefault();
        deleteLayer(selectedId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcuts, undo, redo, selectedId, deleteLayer, duplicateLayer, updateLayer]);

  const addTextLayer = () => {
    const id = `text-${Date.now().toString(36)}`;
    const newLayer: TextLayer = {
      id,
      name: "Text",
      type: "text",
      x: Math.round(design.width * 0.1),
      y: Math.round(design.height * 0.4),
      width: Math.round(design.width * 0.8),
      height: 110,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      text: "यहाँ मुख्य समाचार लिखें",
      fontFamily: "Noto Sans Devanagari",
      fontSize: 44,
      fontWeight: "700",
      fill: "#FFFFFF",
      align: "left",
      lineHeight: 1.4,
      letterSpacing: 0,
      padding: 8,
      autoFit: true,
      minFontSize: 20,
    };
    commitDesign((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedId(id);
  };

  const addImageFromUrl = (url: string, name = "Image") => {
    const id = `image-${Date.now().toString(36)}`;
    const newLayer: ImageLayer = {
      id,
      name: name.slice(0, 24),
      type: "image",
      x: 80,
      y: 120,
      width: Math.round(design.width * 0.6),
      height: Math.round(design.height * 0.4),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      src: url,
      fitMode: "fill",
      focalPoint: { x: 0.5, y: 0.5 },
      flipX: false,
      flipY: false,
      brightness: 0,
      contrast: 0,
      blurRadius: 0,
      cornerRadius: 12,
    };
    commitDesign((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedId(id);
  };

  const addShapeLayer = (shapeKind: ShapeLayer["shapeKind"]) => {
    const id = `shape-${Date.now().toString(36)}`;
    const newLayer: ShapeLayer = {
      id,
      name: `Shape (${shapeKind})`,
      type: "shape",
      shapeKind,
      x: Math.round(design.width * 0.25),
      y: Math.round(design.height * 0.25),
      width: 220,
      height: 160,
      rotation: 0,
      opacity: 0.9,
      visible: true,
      locked: false,
      fill: brandKit?.primaryColor ?? "#1D4ED8",
      strokeWidth: 0,
      cornerRadius: shapeKind === "rect" ? 16 : 0,
    };
    commitDesign((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedId(id);
  };

  const addBadgeLayer = (text = "ब्रेकिंग न्यूज़") => {
    const id = `badge-${Date.now().toString(36)}`;
    const newLayer: BadgeLayer = {
      id,
      name: text,
      type: "badge",
      x: SAFE_MARGIN,
      y: SAFE_MARGIN,
      width: 280,
      height: 52,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      text,
      fill: text === "विज्ञापन" ? "#475569" : "#DC2626",
      textColor: "#FFFFFF",
      fontSize: 22,
      cornerRadius: 8,
    };
    commitDesign((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedId(id);
  };

  const addQrLayer = () => {
    const id = `qr-${Date.now().toString(36)}`;
    const newLayer: QrLayer = {
      id,
      name: "QR Code",
      type: "qr",
      x: design.width - 180,
      y: design.height - 180,
      width: 132,
      height: 132,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      url: brandKit?.website || "https://goonjnews.in",
      fgColor: "#0F172A",
      bgColor: "#FFFFFF",
    };
    commitDesign((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    setSelectedId(id);
  };

  const handleImageUpload = async (file: File) => {
    setUploadingImage(true);
    setStatusNote("Uploading image...");
    try {
      const uploaded = await uploadFileToCloudinary({ file });
      addImageFromUrl(uploaded.secureUrl, file.name);
      setStatusNote("Image added to canvas");
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleRemoveImageBg = async (
    layer: ImageLayer,
    mode: BgRemoveMode
  ) => {
    setBgBusy(true);
    setStatusNote(
      mode === "auto"
        ? "Removing plain background..."
        : `Removing ${mode} screen...`
    );
    try {
      const origUrl = origImgSrcMap[layer.id] ?? layer.src;
      const blob = await removeBackgroundFromUrl(
        origUrl,
        bgTolerance,
        1800,
        mode
      );
      const file = new File([blob], `cutout-${Date.now()}.png`, {
        type: "image/png",
      });
      const uploaded = await uploadFileToCloudinary({ file });
      setOrigImgSrcMap((prev) => ({ ...prev, [layer.id]: origUrl }));
      updateLayer(layer.id, { src: uploaded.secureUrl });
      setStatusNote("Background removed — click Restore to undo");
    } catch (err) {
      setStatusNote(
        err instanceof Error ? err.message : "Background removal failed"
      );
    } finally {
      setBgBusy(false);
    }
  };

  const handleReplaceImage = async (file: File, targetLayerId: string) => {
    setUploadingImage(true);
    setStatusNote("Replacing image...");
    try {
      const uploaded = await uploadFileToCloudinary({ file });
      updateLayer(targetLayerId, {
        src: uploaded.secureUrl,
        name: file.name.slice(0, 24),
      });
      setStatusNote("Image replaced");
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : "Image replace failed");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleBackgroundImageUpload = async (file: File) => {
    setUploadingImage(true);
    setStatusNote("Uploading background image...");
    try {
      const uploaded = await uploadFileToCloudinary({ file });
      commitDesign((prev) => ({
        ...prev,
        background: {
          ...prev.background,
          type: "image",
          imageUrl: uploaded.secureUrl,
          imageOpacity: prev.background.imageOpacity ?? 1,
        },
      }));
      setStatusNote("Background image applied");
    } catch (err) {
      setStatusNote(
        err instanceof Error ? err.message : "Background upload failed"
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleShapeImageUpload = async (file: File, targetShapeId: string) => {
    setUploadingImage(true);
    setStatusNote("Inserting image into shape...");
    try {
      const uploaded = await uploadFileToCloudinary({ file });
      updateLayer(targetShapeId, {
        fillImageUrl: uploaded.secureUrl,
        fillImageScale: 1,
        fillImageOffsetX: 0,
        fillImageOffsetY: 0,
      });
      setStatusNote("Image clipped inside shape");
    } catch (err) {
      setStatusNote(
        err instanceof Error ? err.message : "Shape image upload failed"
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const reorderLayersById = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    commitDesign((prev) => {
      const fromIdx = prev.layers.findIndex((l) => l.id === fromId);
      const toIdx = prev.layers.findIndex((l) => l.id === toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const copy = [...prev.layers];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return { ...prev, layers: copy };
    });
  };

  const applyPreset = (presetId: string) => {
    const raw = buildDesignFromPreset(presetId, design.ratio);
    const bound = bindDesignPlaceholders(raw, {
      headline: newsBindings.headline || "ताज़ा समाचार अपडेट",
      subhead: newsBindings.subhead || "पूरी रिपोर्ट देखें गूंज न्यूज़ पर",
      location: newsBindings.location || "जयपुर",
      date: newsBindings.date || new Date().toLocaleDateString("hi-IN"),
      reporter: newsBindings.reporter || "गूंज डेस्क",
      photo1: newsBindings.photo1,
      photo2: newsBindings.photo2 || newsBindings.photo1,
    });
    // Remove unresolved {{photo}} image layers if project has no photo yet
    const cleaned: GoonjDesign = {
      ...bound,
      layers: bound.layers.filter(
        (l) => !(l.type === "image" && l.src.includes("{{"))
      ),
    };
    commitDesign(() => cleaned);
    fitToScreen(cleaned.width, cleaned.height);
    setStatusNote(`Applied preset ${presetId}`);
  };

  const handleResizeRatio = (ratio: DesignRatio) => {
    const resized = resizeDesignToRatio(design, ratio);
    commitDesign(() => resized);
    fitToScreen(resized.width, resized.height);
    setStatusNote(`Resized to ${ratio} (${resized.width}×${resized.height})`);
  };

  const renderStageDataUrl = async (format: "png" | "jpg"): Promise<string | null> => {
    const stage = stageRef.current;
    if (!stage) return null;
    if (typeof document !== "undefined" && "fonts" in document) {
      await document.fonts.ready;
    }

    const prevSelected = selectedId;
    setSelectedId(null);
    transformerRef.current?.nodes([]);
    transformerRef.current?.getLayer()?.batchDraw();

    const prevScaleX = stage.scaleX();
    const prevScaleY = stage.scaleY();
    const prevX = stage.x();
    const prevY = stage.y();
    const prevWidth = stage.width();
    const prevHeight = stage.height();

    stage.scale({ x: 1, y: 1 });
    stage.position({ x: 0, y: 0 });
    stage.size({ width: design.width, height: design.height });
    stage.batchDraw();

    const dataUrl = stage.toDataURL({
      mimeType: format === "jpg" ? "image/jpeg" : "image/png",
      quality: format === "jpg" ? 0.94 : 1,
      pixelRatio: maxExportRatio,
    });

    stage.scale({ x: prevScaleX, y: prevScaleY });
    stage.position({ x: prevX, y: prevY });
    stage.size({ width: prevWidth, height: prevHeight });
    stage.batchDraw();
    setSelectedId(prevSelected);

    return dataUrl;
  };

  const handleExport = async (format: "png" | "jpg") => {
    setExporting(format);
    setStatusNote(`Exporting ${format.toUpperCase()}...`);
    try {
      const dataUrl = await renderStageDataUrl(format);
      if (!dataUrl) return;
      const slug = (newsBindings.headline || "design")
        .slice(0, 24)
        .replace(/[^a-zA-Z0-9\u0900-\u097F]+/g, "-");
      const dateStr = new Date().toISOString().slice(0, 10);
      const link = document.createElement("a");
      link.download = `goonj_${dateStr}_${slug}_${design.ratio.replace(":", "x")}.${format}`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setStatusNote(
        `Downloaded ${format.toUpperCase()} (${design.width * maxExportRatio}×${design.height * maxExportRatio})`
      );
    } catch (err) {
      setStatusNote(
        err instanceof Error
          ? `Export failed: ${err.message}`
          : "Export failed (check CORS on external images)"
      );
    } finally {
      setExporting(false);
    }
  };

  const handleCloudExport = async () => {
    setExporting("cloud");
    setStatusNote("Checking safety & saving to Cloudinary...");
    try {
      const dataUrl = await renderStageDataUrl("png");
      if (!dataUrl) return;
      const res = await fetch(`/api/designs/${designId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataUrl,
          format: "png",
          width: design.width * maxExportRatio,
          height: design.height * maxExportRatio,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        export?: { cloudinaryUrl: string };
      };
      if (!res.ok) {
        setStatusNote(json.error || "Cloud export failed");
        return;
      }
      setStatusNote("Saved export to Cloudinary & Audit Log");
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : "Cloud export failed");
    } finally {
      setExporting(false);
    }
  };

  const handleAiText = async (
    layer: TextLayer,
    mode: "rewrite" | "translate" = "rewrite",
    language: "hi" | "en" = "hi"
  ) => {
    if (!layer.text.trim() || layer.text.trim().length < 3) {
      setStatusNote("Enter at least 3 characters first");
      return;
    }
    setAiLoading(true);
    setStatusNote(
      mode === "translate"
        ? `Translating to ${language === "en" ? "English" : "Hindi"}...`
        : "Rewriting with AI..."
    );
    try {
      const res = await fetch("/api/ai/alter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          text: layer.text,
          language,
          tone: "serious",
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        headline?: string;
        alteredText?: string;
        summary?: string;
        result?: {
          headline?: string;
          alteredText?: string;
          summary?: string;
        };
      };
      if (!res.ok) {
        setStatusNote(data.error || "AI request failed");
        return;
      }
      const payload = data.result ?? data;
      const resultText =
        mode === "translate"
          ? payload.alteredText || payload.headline || payload.summary || layer.text
          : payload.headline || payload.alteredText || layer.text;
      setAiSuggestion({
        layerId: layer.id,
        text: resultText,
      });
      setStatusNote(
        mode === "translate"
          ? "Translation ready — tap Accept below"
          : "AI suggestion ready"
      );
    } catch {
      setStatusNote("AI request failed");
    } finally {
      setAiLoading(false);
    }
  };

  const selectedLayer = useMemo(
    () => design.layers.find((l) => l.id === selectedId) ?? null,
    [design.layers, selectedId]
  );

  const handleSaveCustomTemplate = () => {
    const label =
      customTemplateName.trim() ||
      `Template ${customTemplates.length + 1} (${design.ratio})`;
    const item: CustomTemplateItem = {
      id: `tpl-${Date.now().toString(36)}`,
      name: label,
      design: JSON.parse(JSON.stringify(design)) as GoonjDesign,
    };
    const next = [item, ...customTemplates].slice(0, 30);
    setCustomTemplates(next);
    setCustomTemplateName("");
    try {
      window.localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    setStatusNote(`Saved custom template "${label}"`);
  };

  const handleDeleteCustomTemplate = (tplId: string) => {
    const next = customTemplates.filter((t) => t.id !== tplId);
    setCustomTemplates(next);
    try {
      window.localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const handleSendToVideoEditor = async (overrideRatio?: VideoRatio) => {
    setMakingVideo(true);
    setStatusNote("Converting design to Video Timeline...");
    try {
      let targetLegacyId = projectId;
      if (!targetLegacyId) {
        const pr = await fetch("/api/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "Canva Video Project" }),
        });
        const pd = (await pr.json()) as { project?: { id: string }; id?: string };
        targetLegacyId = pd.project?.id ?? pd.id;
      }
      if (!targetLegacyId) throw new Error("Could not create project");

      const ratio: VideoRatio =
        overrideRatio ??
        (design.ratio === "16:9"
          ? "16:9"
          : design.ratio === "1:1"
          ? "1:1"
          : design.width > design.height
          ? "16:9"
          : "9:16");

      const base = buildStarterVideoProject({ ratio, title: "Animated Design Video" });
      const clips: TimelineClip[] = [];
      for (const l of design.layers) {
        if (!l.visible) continue;
        if (l.type === "image" && l.src && !l.src.includes("{{")) {
          clips.push({
            id: `vid-img-${l.id}`,
            trackId: "track-overlay",
            kind: "image",
            name: l.name || "Image",
            startSec: 0,
            durationSec: 5,
            sourceUrl: l.src,
            proxyUrl: l.src,
            cloudinaryPublicId: "",
            trimInSec: 0,
            trimOutSec: 0,
            speed: 1,
            volume: 1,
            fadeInSec: 0.3,
            fadeOutSec: 0,
            autoDucking: false,
            fitMode: l.fitMode === "fit" ? "fit" : "fill",
            focalPoint: l.focalPoint ?? { x: 0.5, y: 0.5 },
            transform: {
              x: Math.round(l.x),
              y: Math.round(l.y),
              width: Math.round(l.width),
              height: Math.round(l.height),
              scale: 1,
              rotation: Math.round(l.rotation),
              opacity: l.opacity ?? 1,
            },
            keyframes: [],
            transitionIn: "fade",
            transitionOut: "none",
            text: "",
            fontFamily: "Noto Sans Devanagari",
            fontSize: 36,
            fill: "#FFFFFF",
            bgColor: "",
            align: "left",
            textAnimation: "none",
            mediaLabel: "none",
            blurRadius: 18,
            locked: false,
            hidden: false,
          });
        } else if (l.type === "text" || l.type === "badge") {
          clips.push({
            id: `vid-txt-${l.id}`,
            trackId: "track-text",
            kind: l.type === "badge" ? "badge" : "text",
            name: l.name || "Text",
            startSec: 0,
            durationSec: 5,
            sourceUrl: "",
            proxyUrl: "",
            cloudinaryPublicId: "",
            trimInSec: 0,
            trimOutSec: 0,
            speed: 1,
            volume: 1,
            fadeInSec: 0.2,
            fadeOutSec: 0,
            autoDucking: false,
            fitMode: "fill",
            focalPoint: { x: 0.5, y: 0.5 },
            transform: {
              x: Math.round(l.x),
              y: Math.round(l.y),
              width: Math.round(l.width),
              height: Math.round(l.height),
              scale: 1,
              rotation: Math.round(l.rotation),
              opacity: l.opacity ?? 1,
            },
            keyframes: [],
            transitionIn: "none",
            transitionOut: "none",
            text: l.text,
            fontFamily: l.type === "text" ? l.fontFamily : "Noto Sans Devanagari",
            fontSize: Math.round(l.fontSize),
            fill: l.type === "text" ? l.fill : l.textColor,
            bgColor: l.type === "badge" ? l.fill : "",
            align: l.type === "text" ? l.align : "center",
            textAnimation: "fade",
            mediaLabel: "none",
            blurRadius: 18,
            locked: false,
            hidden: false,
          });
        } else if (l.type === "shape") {
          clips.push({
            id: `vid-shp-${l.id}`,
            trackId: "track-overlay",
            kind: "shape",
            name: l.name || "Shape",
            startSec: 0,
            durationSec: 5,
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
              x: Math.round(l.x),
              y: Math.round(l.y),
              width: Math.round(l.width),
              height: Math.round(l.height),
              scale: 1,
              rotation: Math.round(l.rotation),
              opacity: l.opacity ?? 1,
            },
            keyframes: [],
            transitionIn: "none",
            transitionOut: "none",
            text: "",
            fontFamily: "Noto Sans Devanagari",
            fontSize: 36,
            fill: l.fill,
            bgColor: "",
            align: "center",
            textAnimation: "none",
            mediaLabel: "none",
            blurRadius: 18,
            locked: false,
            hidden: false,
            shapeType: l.shapeKind === "circle" ? "circle" : l.shapeKind === "star" ? "star" : l.shapeKind === "triangle" ? "triangle" : l.shapeKind === "arrow" ? "arrow" : l.shapeKind === "line" ? "line" : "rect",
          });
        }
      }

      const videoProj = recomputeProjectDuration({
        ...base,
        meta: {
          ...base.meta,
          background: design.background.color || "#090D16",
          backgroundImage:
            design.background.type === "image" ? design.background.imageUrl : undefined,
          tickerText: "",
          location: "",
        },
        clips,
      });

      const res = await fetch("/api/video-projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legacyProjectId: targetLegacyId,
          ratio,
          json: videoProj,
        }),
      });
      if (!res.ok) throw new Error("Could not create video timeline");
      router.push(`/editor/${targetLegacyId}/timeline`);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : "Failed to open Video Editor");
      setMakingVideo(false);
    }
  };

  const editingTextLayer = useMemo(
    () =>
      design.layers.find(
        (l): l is TextLayer | BadgeLayer =>
          l.id === editingTextId && (l.type === "text" || l.type === "badge")
      ) ?? null,
    [design.layers, editingTextId]
  );

  return (
    <div className="flex min-h-[calc(100vh-44px)] lg:h-[calc(100vh-44px)] flex-col bg-slate-950 text-slate-100">
      {/* Compact Single-Row Scrollable Top Toolbar */}
      <div className="border-b border-slate-800 bg-slate-900 px-2 py-1.5">
        <div className="flex items-center justify-between gap-1.5 overflow-x-auto whitespace-nowrap">
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setToolMode("select")}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${
                toolMode === "select"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <MousePointer2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Select</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode("pan")}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium ${
                toolMode === "pan"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Hand className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Pan</span>
            </button>

            <button
              type="button"
              onClick={addTextLayer}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Type className="h-3.5 w-3.5 text-sky-400" />
              + Text
            </button>

            <label className="relative inline-flex cursor-pointer items-center gap-1 rounded bg-slate-800 px-2 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700">
              <ImagePlus className="h-3.5 w-3.5 text-emerald-400" />
              <span>{uploadingImage ? "..." : "+ Image"}</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                disabled={uploadingImage}
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImageUpload(f);
                  e.target.value = "";
                }}
              />
            </label>

            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  addShapeLayer(e.target.value as ShapeLayer["shapeKind"]);
                  e.target.value = "";
                }
              }}
              className="rounded border border-slate-700 bg-slate-800 px-1.5 py-1 text-xs text-slate-200"
              aria-label="Add shape or clip-art"
            >
              <option value="" disabled>
                + Shape
              </option>
              <option value="rect">Rectangle</option>
              <option value="circle">Circle</option>
              <option value="pill">Pill / Capsule</option>
              <option value="triangle">Triangle</option>
              <option value="diamond">Diamond</option>
              <option value="hexagon">Hexagon</option>
              <option value="star">Star</option>
              <option value="arrow">Arrow</option>
              <option value="line">Line</option>
            </select>

            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              className="rounded bg-slate-800 p-1 text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              className="rounded bg-slate-800 p-1 text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setShowMoreTools((v) => !v)}
              className={`rounded px-2 py-1 text-xs font-medium ${
                showMoreTools
                  ? "bg-sky-700 text-white"
                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              {showMoreTools ? "Tools ▲" : "Tools ▾"}
            </button>

            <button
              type="button"
              disabled={!!exporting}
              onClick={() => handleExport("png")}
              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              PNG
            </button>
            <button
              type="button"
              disabled={!!exporting}
              onClick={() => handleExport("jpg")}
              className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              JPG
            </button>
            <button
              type="button"
              onClick={() => setShowShortcutsModal(true)}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
              title="Setup & Edit Keyboard Shortcuts"
            >
              <Keyboard className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">Shortcuts</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAiStudio(true)}
              className="inline-flex items-center gap-1 rounded bg-gradient-to-r from-violet-600 to-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
              title="AI News Studio (Prompt, Link & Voice Mic)"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Studio
            </button>
            <button
              type="button"
              disabled={makingVideo}
              onClick={() => handleSendToVideoEditor()}
              className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              title="Animate this design & open Video Timeline Editor"
            >
              <Film className="h-3.5 w-3.5" />
              {makingVideo ? "Opening..." : "Make Video"}
            </button>
          </div>
        </div>

        {/* Collapsible Secondary Tools Row */}
        {showMoreTools && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-slate-800 pt-1.5 text-xs">
            <button
              type="button"
              onClick={() => setShowGuides((g) => !g)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 ${
                showGuides
                  ? "bg-sky-900/60 text-sky-300 ring-1 ring-sky-700"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
              Guides
            </button>

            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  addBadgeLayer(e.target.value);
                  e.target.value = "";
                }
              }}
              className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200"
              aria-label="Add badge"
            >
              <option value="" disabled>
                + Badge
              </option>
              {BADGE_PRESETS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={addQrLayer}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
            >
              <QrCode className="h-3.5 w-3.5 text-purple-400" />
              + QR
            </button>

            <select
              value={design.ratio}
              onChange={(e) => handleResizeRatio(e.target.value as DesignRatio)}
              className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-100"
              aria-label="Resize canvas aspect ratio"
            >
              <option value="1:1">1:1 (1080×1080)</option>
              <option value="4:5">4:5 (1080×1350)</option>
              <option value="9:16">9:16 (1080×1920)</option>
              <option value="16:9">16:9 (1280×720)</option>
              {design.ratio === "custom" && (
                <option value="custom">
                  Custom ({design.width}×{design.height})
                </option>
              )}
            </select>

            <div className="flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.2, Number((z - 0.1).toFixed(2))))}
                className="p-0.5 hover:text-white"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => fitToScreen()}
                className="min-w-[40px] text-center font-mono"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
                className="p-0.5 hover:text-white"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {onSaveAsNewFlyer && (
              <button
                type="button"
                onClick={async () => {
                  await onSaveAsNewFlyer(design);
                  setStatusNote("Saved new Flyer copy to Saved/Media list");
                }}
                className="inline-flex items-center gap-1 rounded bg-purple-700 px-2 py-1 font-medium text-white hover:bg-purple-600"
              >
                <Save className="h-3.5 w-3.5" />
                Save Flyer
              </button>
            )}

            <button
              type="button"
              onClick={() => onSaveVersion(design)}
              className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
            >
              <Save className="h-3.5 w-3.5" />
              Version
            </button>

            <button
              type="button"
              disabled={!!exporting}
              onClick={handleCloudExport}
              className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2 py-1 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              {exporting === "cloud" ? "..." : "Cloud"}
            </button>

            <span className="text-[11px] text-slate-400">
              {savingState === "saving"
                ? "Saving..."
                : savingState === "saved"
                ? "Saved"
                : savingState === "error"
                ? "Save error"
                : ""}
            </span>
          </div>
        )}
      </div>

      {/* Main Workspace: Preview ALWAYS visible on top on mobile, 3-column on desktop */}
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
        {/* Left Panel (Desktop) / Tabbed below preview (Mobile) */}
        <aside
          className={`${
            mobileSubTab !== "inspector" ? "flex" : "hidden"
          } order-3 lg:order-1 lg:col-span-2 lg:flex min-h-0 flex-col border-r border-slate-800 bg-slate-900/70`}
        >
          <div className="hidden lg:grid grid-cols-5 border-b border-slate-800 text-[10px] font-medium">
            {[
              { id: "elements", label: "Elements", icon: Shapes },
              { id: "layers", label: "Layers", icon: Layers },
              { id: "templates", label: "Presets", icon: LayoutTemplate },
              { id: "brand", label: "Brand", icon: Palette },
              { id: "gallery", label: "Saved", icon: ImageIcon },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    setLeftTab(
                      tab.id as "elements" | "layers" | "templates" | "brand" | "gallery"
                    )
                  }
                  className={`flex flex-col items-center gap-0.5 py-2 ${
                    leftTab === tab.id
                      ? "border-b-2 border-blue-500 bg-slate-800/70 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-2 text-xs">
            {leftTab === "elements" && (
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Quick Text
                </p>
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => addTextLayer()}
                    className="w-full rounded border border-slate-700 bg-slate-800 px-2.5 py-2 text-left text-sm font-bold text-white hover:border-sky-500"
                  >
                    + Add Big Heading
                  </button>
                  <button
                    type="button"
                    onClick={() => addBadgeLayer("ताज़ा खबर • यहाँ लिखें")}
                    className="w-full rounded border border-rose-700/70 bg-rose-700/30 px-2.5 py-1.5 text-left text-xs font-semibold text-rose-200 hover:bg-rose-700/50"
                  >
                    + Add Editable Strip / Patti
                  </button>
                </div>

                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Stickers &amp; Badges
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    "BREAKING NEWS",
                    "LIVE",
                    "EXCLUSIVE",
                    "TOP NEWS",
                    "ALERT",
                    "SUBSCRIBE",
                    "बड़ी ख़बर",
                    "विशेष रिपोर्ट",
                  ].map((txt) => (
                    <button
                      key={txt}
                      type="button"
                      onClick={() => addBadgeLayer(txt)}
                      className="truncate rounded bg-red-600/90 px-2 py-1.5 text-[10px] font-bold text-white hover:bg-red-500"
                    >
                      {txt}
                    </button>
                  ))}
                </div>

                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Shapes &amp; Frames
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ["rect", "Rectangle"],
                      ["pill", "Pill / Rounded"],
                      ["circle", "Circle"],
                      ["triangle", "Triangle"],
                      ["star", "Star"],
                      ["diamond", "Diamond"],
                      ["hexagon", "Hexagon"],
                      ["arrow", "Arrow"],
                      ["line", "Divider Line"],
                    ] as const
                  ).map(([kind, label]) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => addShapeLayer(kind)}
                      className="rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-[11px] text-slate-200 hover:border-sky-500"
                    >
                      + {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {leftTab === "layers" && (
              <div className="space-y-1">
                <p className="px-1 pb-1 text-[10px] text-slate-400">
                  Drag handle or use arrows to reorder layers
                </p>
                {[...design.layers].reverse().map((layer) => {
                  const active = layer.id === selectedId;
                  return (
                    <div
                      key={layer.id}
                      draggable
                      onDragStart={() => setDragLayerId(layer.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragLayerId) {
                          reorderLayersById(dragLayerId, layer.id);
                          setDragLayerId(null);
                        }
                      }}
                      onClick={() => setSelectedId(layer.id)}
                      className={`flex cursor-pointer items-center justify-between gap-1 rounded px-2 py-1.5 text-xs ${
                        active
                          ? "bg-blue-600/30 text-white ring-1 ring-blue-500"
                          : "bg-slate-800/60 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-slate-500" />
                        <span className="truncate font-medium">{layer.name}</span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveLayerOrder(layer.id, "up");
                          }}
                          className="p-0.5 text-slate-400 hover:text-white"
                          title="Bring Forward"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveLayerOrder(layer.id, "down");
                          }}
                          className="p-0.5 text-slate-400 hover:text-white"
                          title="Send Backward"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateLayer(layer.id, { visible: !layer.visible });
                          }}
                          className="p-0.5 text-slate-400 hover:text-white"
                        >
                          {layer.visible ? (
                            <Eye className="h-3 w-3" />
                          ) : (
                            <EyeOff className="h-3 w-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateLayer(layer.id, { locked: !layer.locked });
                          }}
                          className="p-0.5 text-slate-400 hover:text-white"
                        >
                          {layer.locked ? (
                            <Lock className="h-3 w-3 text-amber-400" />
                          ) : (
                            <Unlock className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {leftTab === "templates" && (
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Flyer Presets (F1–F12)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {FLYER_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p.id)}
                      className="flex flex-col items-start rounded border border-slate-700 bg-slate-800/70 p-2 text-left hover:border-blue-500"
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="text-[11px] font-bold text-white">{p.code}</span>
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: p.accent }}
                        />
                      </div>
                      <span className="mt-1 truncate text-[11px] text-slate-300">
                        {p.name}
                      </span>
                    </button>
                  ))}
                </div>

                <p className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  YouTube Thumbnails (16:9)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {YOUTUBE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p.id)}
                      className="flex flex-col items-start rounded border border-slate-700 bg-slate-800/70 p-2 text-left hover:border-blue-500"
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="text-[11px] font-bold text-white">{p.code}</span>
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: p.accent }}
                        />
                      </div>
                      <span className="mt-1 truncate text-[11px] text-slate-300">
                        {p.name}
                      </span>
                    </button>
                  ))}
                </div>

                <p className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Save / Reuse My Templates
                </p>
                <div className="flex gap-1">
                  <input
                    value={customTemplateName}
                    onChange={(e) => setCustomTemplateName(e.target.value)}
                    placeholder="Template name..."
                    className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-white"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomTemplate}
                    className="shrink-0 rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                  >
                    Save
                  </button>
                </div>
                {customTemplates.length > 0 && (
                  <div className="space-y-1">
                    {customTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="flex items-center justify-between gap-1 rounded border border-slate-700 bg-slate-800/70 px-2 py-1 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const cloned = JSON.parse(
                              JSON.stringify(tpl.design)
                            ) as GoonjDesign;
                            commitDesign(() => cloned);
                            setSelectedId(cloned.layers[0]?.id ?? null);
                            setStatusNote(`Loaded custom template "${tpl.name}"`);
                          }}
                          className="min-w-0 flex-1 truncate text-left text-slate-200 hover:text-white"
                        >
                          {tpl.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomTemplate(tpl.id)}
                          className="text-rose-400 hover:text-rose-300"
                          title="Delete custom template"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <p className="pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Canva Video Templates
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      ["9:16", "Reel / Short Video (9:16)"],
                      ["16:9", "YouTube Video (16:9)"],
                      ["1:1", "Square Social Video (1:1)"],
                    ] as const
                  ).map(([ratio, label]) => (
                    <button
                      key={ratio}
                      type="button"
                      disabled={makingVideo}
                      onClick={() => handleSendToVideoEditor(ratio)}
                      className="flex items-center gap-1.5 rounded border border-rose-700/50 bg-rose-950/30 px-2 py-1.5 text-left text-[11px] font-medium text-rose-200 hover:bg-rose-900/40 disabled:opacity-50"
                    >
                      <Film className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {leftTab === "brand" && (
              <div className="space-y-3 text-xs">
                <p className="font-semibold text-slate-200">
                  {brandKit?.channelName || "Goonj Brand Kit"}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    commitDesign((prev) => ({
                      ...prev,
                      background: {
                        type: "gradient",
                        color: "#0F172A",
                        gradientStart: "#0F172A",
                        gradientEnd: brandKit?.primaryColor || "#1D4ED8",
                      },
                    }))
                  }
                  className="w-full rounded bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-500"
                >
                  Apply Brand Colors
                </button>
                {brandKit?.logoLightUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      addImageFromUrl(brandKit.logoLightUrl!, "Brand Logo Light")
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800 px-3 py-2 hover:bg-slate-700"
                  >
                    + Insert Light Logo
                  </button>
                )}
                {brandKit?.logoDarkUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      addImageFromUrl(brandKit.logoDarkUrl!, "Brand Logo Dark")
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800 px-3 py-2 hover:bg-slate-700"
                  >
                    + Insert Dark Logo
                  </button>
                )}
                {brandKit?.watermarkUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      addImageFromUrl(brandKit.watermarkUrl!, "Watermark")
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800 px-3 py-2 hover:bg-slate-700"
                  >
                    + Insert Watermark
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const handles = Object.entries(brandKit?.socialHandles ?? {})
                      .filter(([, v]) => Boolean(v))
                      .map(([k, v]) => `${k}: ${v}`)
                      .join("  •  ");
                    if (!handles) {
                      setStatusNote("No social handles configured in Brand Settings");
                      return;
                    }
                    const id = `text-${Date.now().toString(36)}`;
                    commitDesign((prev) => ({
                      ...prev,
                      layers: [
                        ...prev.layers,
                        {
                          id,
                          name: "Social Strip",
                          type: "text",
                          x: 48,
                          y: prev.height - 46,
                          width: prev.width - 96,
                          height: 32,
                          rotation: 0,
                          opacity: 0.9,
                          visible: true,
                          locked: false,
                          text: handles,
                          fontFamily: "Noto Sans Devanagari",
                          fontSize: 18,
                          fontWeight: "600",
                          fill: "#E2E8F0",
                          align: "center",
                          lineHeight: 1.35,
                          letterSpacing: 0,
                          padding: 2,
                          autoFit: true,
                          minFontSize: 12,
                        },
                      ],
                    }));
                    setSelectedId(id);
                  }}
                  className="w-full rounded border border-slate-700 bg-slate-800 px-3 py-2 hover:bg-slate-700"
                >
                  + Insert Social Handles
                </button>
              </div>
            )}

            {leftTab === "gallery" && (
              <div className="space-y-3">
                <label className="relative flex w-full cursor-pointer items-center justify-center rounded bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500">
                  <span>+ Upload Image from Device</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingImage}
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImageUpload(f);
                      e.target.value = "";
                    }}
                  />
                </label>

                {savedDesigns.length > 0 && onSelectSavedDesign && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Saved Flyers ({savedDesigns.length})
                      </p>
                      {onDeleteDesigns && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSavedIds((prev) =>
                              prev.length === savedDesigns.length
                                ? []
                                : savedDesigns.map((d) => d.id)
                            )
                          }
                          className="text-[10px] text-sky-400 hover:underline"
                        >
                          {selectedSavedIds.length === savedDesigns.length
                            ? "Clear"
                            : "Select All"}
                        </button>
                      )}
                    </div>
                    {onDeleteDesigns && selectedSavedIds.length > 0 && (
                      <button
                        type="button"
                        disabled={deletingSaved}
                        onClick={async () => {
                          setDeletingSaved(true);
                          try {
                            await onDeleteDesigns(selectedSavedIds);
                            setStatusNote(
                              `Deleted ${selectedSavedIds.length} flyer(s)`
                            );
                            setSelectedSavedIds([]);
                          } catch {
                            setStatusNote("Failed to delete selected flyers");
                          } finally {
                            setDeletingSaved(false);
                          }
                        }}
                        className="flex w-full items-center justify-center gap-1 rounded bg-rose-700 px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        {deletingSaved
                          ? "Deleting..."
                          : `Delete Selected (${selectedSavedIds.length})`}
                      </button>
                    )}
                    <div className="space-y-1">
                      {savedDesigns.map((sd, idx) => {
                        const checked = selectedSavedIds.includes(sd.id);
                        return (
                          <div
                            key={sd.id}
                            className={`flex items-center gap-1.5 rounded border px-2 py-1.5 text-xs ${
                              sd.id === designId
                                ? "border-blue-500 bg-blue-950/40 text-white"
                                : "border-slate-700 bg-slate-800/70 text-slate-300"
                            }`}
                          >
                            {onDeleteDesigns && (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setSelectedSavedIds((prev) =>
                                    e.target.checked
                                      ? [...prev, sd.id]
                                      : prev.filter((id) => id !== sd.id)
                                  );
                                }}
                                aria-label={`Select flyer ${savedDesigns.length - idx}`}
                                className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-rose-500"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectSavedDesign(sd.id)}
                              className="flex min-w-0 flex-1 items-center justify-between text-left hover:text-white"
                            >
                              <span className="truncate">
                                #{savedDesigns.length - idx} • {sd.type.toUpperCase()} ({sd.ratio})
                              </span>
                              <span className="ml-1 shrink-0 text-[10px] text-sky-400">
                                Load
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Media Gallery
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {galleryItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => addImageFromUrl(item.mediaUrl, item.title)}
                      className="group relative overflow-hidden rounded border border-slate-700 bg-slate-800"
                      title={item.title}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.mediaUrl}
                        alt={item.title}
                        className="h-20 w-full object-cover transition group-hover:scale-105"
                      />
                    </button>
                  ))}
                  {galleryItems.length === 0 && (
                    <p className="col-span-2 py-4 text-center text-xs text-slate-400">
                      No gallery images yet. Upload from device above.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Center: Konva Stage (ALWAYS visible on mobile & desktop, pinch-to-zoom supported!) */}
        <main
          ref={containerRef}
          onWheel={(e) => {
            if (showCropPanel) return;
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              const factor = e.deltaY < 0 ? 0.08 : -0.08;
              setZoom((z) =>
                Math.min(2, Math.max(0.2, Number((z + factor).toFixed(2))))
              );
            } else if (e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
          onTouchMove={(e) => {
            if (showCropPanel) return;
            if (e.touches.length === 2) {
              const dist = Math.hypot(
                e.touches[0].clientX - e.touches[1].clientX,
                e.touches[0].clientY - e.touches[1].clientY
              );
              if (pinchDistRef.current !== null) {
                const delta = dist - pinchDistRef.current;
                setZoom((z) =>
                  Math.min(2, Math.max(0.2, Number((z + delta * 0.003).toFixed(2))))
                );
              }
              pinchDistRef.current = dist;
            }
          }}
          onTouchEnd={() => {
            pinchDistRef.current = null;
          }}
          className="order-1 lg:order-2 lg:col-span-7 relative flex min-h-[54vh] lg:min-h-[calc(100vh-110px)] flex-col items-center justify-center overflow-auto bg-slate-950 p-2"
        >
          {/* Floating Quick-Tools Bar when Image, Shape, or Text is clicked */}
          {selectedLayer && (
            <div className="mb-1.5 flex max-w-full items-center gap-1 overflow-x-auto whitespace-nowrap rounded-lg border border-slate-800 bg-slate-900/95 px-2 py-1 text-[11px] shadow-lg">
              {selectedLayer.type === "image" && (
                <>
                  <label className="relative inline-flex shrink-0 cursor-pointer items-center gap-1 rounded bg-emerald-600 px-2 py-1 font-medium text-white hover:bg-emerald-500">
                    <Replace className="h-3 w-3" />
                    <span>Replace</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingImage}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleReplaceImage(f, selectedLayer.id);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCropPanel((v) => !v)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded px-2.5 py-1.5 font-semibold ${
                      showCropPanel
                        ? "bg-amber-600 text-white"
                        : "bg-slate-800 text-amber-300 hover:bg-slate-700"
                    }`}
                  >
                    <Crop className="h-3.5 w-3.5" />
                    {showCropPanel ? "Done Crop" : "Crop"}
                  </button>
                  {selectedLayer.crop && (
                    <button
                      type="button"
                      onClick={() =>
                        updateLayer(selectedLayer.id, { crop: undefined })
                      }
                      className="shrink-0 rounded bg-slate-800 px-2 py-1.5 text-slate-300 hover:bg-slate-700"
                    >
                      Reset Crop
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={bgBusy}
                    onClick={() => handleRemoveImageBg(selectedLayer, "auto")}
                    className="shrink-0 rounded bg-fuchsia-700 px-2 py-1 text-white hover:bg-fuchsia-600 disabled:opacity-50"
                  >
                    {bgBusy ? "Removing..." : "BG Remove"}
                  </button>
                  <button
                    type="button"
                    disabled={bgBusy}
                    onClick={() => handleRemoveImageBg(selectedLayer, "green")}
                    className="shrink-0 rounded bg-emerald-700 px-2 py-1 text-white hover:bg-emerald-600 disabled:opacity-50"
                  >
                    Green Screen
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      commitDesign((prev) => ({
                        ...prev,
                        background: {
                          ...prev.background,
                          type: "image",
                          imageUrl: selectedLayer.src,
                          imageOpacity: 1,
                        },
                      }));
                      setStatusNote("Set image as canvas background");
                    }}
                    className="shrink-0 rounded bg-slate-800 px-2 py-1 hover:bg-slate-700"
                  >
                    Set BG
                  </button>
                </>
              )}

              {selectedLayer.type === "shape" && (
                <>
                  <label className="relative inline-flex shrink-0 cursor-pointer items-center gap-1 rounded bg-emerald-600 px-2 py-1 font-medium text-white hover:bg-emerald-500">
                    <ImagePlus className="h-3 w-3" />
                    <span>Insert Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingImage}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleShapeImageUpload(f, selectedLayer.id);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const id = `text-${Date.now().toString(36)}`;
                      const shp = selectedLayer;
                      commitDesign((prev) => ({
                        ...prev,
                        layers: [
                          ...prev.layers,
                          {
                            id,
                            name: "Strip Text",
                            type: "text",
                            x: shp.x + 16,
                            y: shp.y + 8,
                            width: Math.max(80, shp.width - 32),
                            height: Math.max(36, shp.height - 16),
                            rotation: 0,
                            opacity: 1,
                            visible: true,
                            locked: false,
                            text: "यहाँ लिखें",
                            fontFamily: "Noto Sans Devanagari",
                            fontSize: 28,
                            fontWeight: "700",
                            fill: "#FFFFFF",
                            align: "center",
                            lineHeight: 1.35,
                            letterSpacing: 0,
                            padding: 4,
                            autoFit: true,
                            minFontSize: 14,
                          },
                        ],
                      }));
                      setSelectedId(id);
                      setEditingTextId(id);
                    }}
                    className="shrink-0 rounded bg-sky-700 px-2 py-1 font-medium text-white hover:bg-sky-600"
                  >
                    + Write Text
                  </button>
                </>
              )}

              {selectedLayer.type === "text" && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(selectedLayer.id, { align: "left" })
                    }
                    className={`rounded px-2 py-1 ${
                      selectedLayer.align === "left"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-800"
                    }`}
                  >
                    Left
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(selectedLayer.id, { align: "center" })
                    }
                    className={`rounded px-2 py-1 ${
                      selectedLayer.align === "center"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-800"
                    }`}
                  >
                    Center
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(selectedLayer.id, { align: "right" })
                    }
                    className={`rounded px-2 py-1 ${
                      selectedLayer.align === "right"
                        ? "bg-blue-600 text-white"
                        : "bg-slate-800"
                    }`}
                  >
                    Right
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() =>
                      handleAiText(selectedLayer, "translate", "en")
                    }
                    className="rounded bg-indigo-700 px-2 py-1 text-white hover:bg-indigo-600"
                  >
                    → EN
                  </button>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() =>
                      handleAiText(selectedLayer, "translate", "hi")
                    }
                    className="rounded bg-indigo-700 px-2 py-1 text-white hover:bg-indigo-600"
                  >
                    → हिंदी
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => duplicateLayer(selectedLayer.id)}
                className="rounded bg-slate-800 px-2 py-1 hover:bg-slate-700"
              >
                Copy
              </button>
              <button
                type="button"
                onClick={() => deleteLayer(selectedLayer.id)}
                className="rounded bg-rose-900/70 px-2 py-1 text-rose-200 hover:bg-rose-800"
              >
                Delete
              </button>
            </div>
          )}
          <div
            className={`relative rounded shadow-2xl ring-1 ring-slate-800 ${
              showCropPanel ? "touch-none select-none" : ""
            }`}
            style={showCropPanel ? { touchAction: "none" } : undefined}
            onContextMenu={(e) => {
              if (showCropPanel) e.preventDefault();
            }}
          >
            <Stage
              ref={stageRef}
              width={Math.round(design.width * zoom)}
              height={Math.round(design.height * zoom)}
              scaleX={zoom}
              scaleY={zoom}
              x={stagePos.x}
              y={stagePos.y}
              draggable={toolMode === "pan"}
              onDragEnd={(e) => {
                if (e.target === stageRef.current) {
                  setStagePos({ x: e.target.x(), y: e.target.y() });
                }
              }}
              onMouseDown={(e) => {
                if (e.target === e.target.getStage()) {
                  setSelectedId(null);
                  setEditingTextId(null);
                }
              }}
            >
              <Layer>
                <Rect
                  x={0}
                  y={0}
                  width={design.width}
                  height={design.height}
                  fill={
                    design.background.type === "gradient"
                      ? undefined
                      : design.background.color
                  }
                  fillLinearGradientStartPoint={
                    design.background.type === "gradient" ? { x: 0, y: 0 } : undefined
                  }
                  fillLinearGradientEndPoint={
                    design.background.type === "gradient"
                      ? { x: design.width, y: design.height }
                      : undefined
                  }
                  fillLinearGradientColorStops={
                    design.background.type === "gradient"
                      ? [
                          0,
                          design.background.gradientStart ?? "#0F172A",
                          1,
                          design.background.gradientEnd ?? "#1D4ED8",
                        ]
                      : undefined
                  }
                  listening={false}
                />

                {design.background.imageUrl && (
                  <CanvasBackgroundImage
                    src={design.background.imageUrl}
                    width={design.width}
                    height={design.height}
                    opacity={design.background.imageOpacity ?? 1}
                  />
                )}

                {design.layers.map((layer) => {
                  if (!layer.visible) return null;

                  if (layer.type === "image") {
                    return (
                      <CanvasImageNode
                        key={layer.id}
                        layer={layer}
                        isSelected={layer.id === selectedId}
                        onSelect={() => setSelectedId(layer.id)}
                        onChange={(patch) => updateLayer(layer.id, patch)}
                      />
                    );
                  }

                  if (layer.type === "qr") {
                    return (
                      <CanvasQrNode
                        key={layer.id}
                        layer={layer}
                        onSelect={() => setSelectedId(layer.id)}
                        onChange={(patch) => updateLayer(layer.id, patch)}
                      />
                    );
                  }

                  if (layer.type === "text") {
                    return (
                      <Text
                        key={layer.id}
                        id={layer.id}
                        x={layer.x}
                        y={layer.y}
                        width={layer.width}
                        height={layer.height}
                        rotation={layer.rotation}
                        opacity={layer.opacity}
                        draggable={!layer.locked && toolMode === "select"}
                        text={layer.text}
                        fontFamily={layer.fontFamily}
                        fontSize={layer.fontSize}
                        fontStyle={`${layer.fontStyle === "italic" ? "italic " : ""}${
                          Number(layer.fontWeight) >= 700 ? "bold" : "normal"
                        }`}
                        textDecoration={layer.textDecoration ?? ""}
                        fill={layer.fill}
                        stroke={layer.stroke}
                        strokeWidth={layer.strokeWidth ?? 0}
                        shadowColor={layer.shadowBlur ? layer.shadowColor : undefined}
                        shadowBlur={layer.shadowBlur ?? 0}
                        align={layer.align}
                        lineHeight={layer.lineHeight}
                        letterSpacing={layer.letterSpacing}
                        padding={layer.padding}
                        onClick={() => setSelectedId(layer.id)}
                        onTap={() => {
                          if (selectedId === layer.id && !layer.locked) {
                            setEditingTextId(layer.id);
                          } else {
                            setSelectedId(layer.id);
                          }
                        }}
                        onDblClick={() => {
                          if (!layer.locked) setEditingTextId(layer.id);
                        }}
                        onDblTap={() => {
                          if (!layer.locked) setEditingTextId(layer.id);
                        }}
                        onDragMove={(e) =>
                          handleNodeDragMove(e, layer.width, layer.height)
                        }
                        onDragEnd={(e) => {
                          setSnapGuideX(null);
                          setSnapGuideY(null);
                          updateLayer(layer.id, {
                            x: Math.round(e.target.x()),
                            y: Math.round(e.target.y()),
                          });
                        }}
                        onTransformEnd={(e) => {
                          const node = e.target;
                          const sx = node.scaleX();
                          const sy = node.scaleY();
                          node.scaleX(1);
                          node.scaleY(1);
                          updateLayer(layer.id, {
                            x: Math.round(node.x()),
                            y: Math.round(node.y()),
                            width: Math.max(40, Math.round(node.width() * sx)),
                            height: Math.max(24, Math.round(node.height() * sy)),
                            rotation: Math.round(node.rotation()),
                          });
                        }}
                      />
                    );
                  }

                  if (layer.type === "badge") {
                    return (
                      <Group
                        key={layer.id}
                        id={layer.id}
                        x={layer.x}
                        y={layer.y}
                        width={layer.width}
                        height={layer.height}
                        rotation={layer.rotation}
                        opacity={layer.opacity}
                        draggable={!layer.locked && toolMode === "select"}
                        onClick={() => setSelectedId(layer.id)}
                        onTap={() => {
                          if (selectedId === layer.id && !layer.locked) {
                            setEditingTextId(layer.id);
                          } else {
                            setSelectedId(layer.id);
                          }
                        }}
                        onDblClick={() => {
                          if (!layer.locked) setEditingTextId(layer.id);
                        }}
                        onDblTap={() => {
                          if (!layer.locked) setEditingTextId(layer.id);
                        }}
                        onDragMove={(e) =>
                          handleNodeDragMove(e, layer.width, layer.height)
                        }
                        onDragEnd={(e) => {
                          setSnapGuideX(null);
                          setSnapGuideY(null);
                          updateLayer(layer.id, {
                            x: Math.round(e.target.x()),
                            y: Math.round(e.target.y()),
                          });
                        }}
                        onTransformEnd={(e) => {
                          const node = e.target;
                          const sx = node.scaleX();
                          const sy = node.scaleY();
                          node.scaleX(1);
                          node.scaleY(1);
                          updateLayer(layer.id, {
                            x: Math.round(node.x()),
                            y: Math.round(node.y()),
                            width: Math.max(60, Math.round(layer.width * sx)),
                            height: Math.max(28, Math.round(layer.height * sy)),
                            rotation: Math.round(node.rotation()),
                          });
                        }}
                      >
                        <Rect
                          width={layer.width}
                          height={layer.height}
                          fill={layer.fill}
                          stroke={layer.stroke}
                          strokeWidth={layer.strokeWidth ?? 0}
                          cornerRadius={layer.cornerRadius}
                        />
                        <Text
                          width={layer.width}
                          height={layer.height}
                          text={layer.text}
                          fill={layer.textColor}
                          fontFamily="Noto Sans Devanagari"
                          fontSize={layer.fontSize}
                          fontStyle="700"
                          align="center"
                          verticalAlign="middle"
                        />
                      </Group>
                    );
                  }

                  if (layer.type === "shape") {
                    return (
                      <CanvasShapeNode
                        key={layer.id}
                        layer={layer}
                        draggable={!layer.locked && toolMode === "select"}
                        onSelect={() => setSelectedId(layer.id)}
                        onDragMove={(e) =>
                          handleNodeDragMove(e, layer.width, layer.height)
                        }
                        onDragEnd={(e) => {
                          setSnapGuideX(null);
                          setSnapGuideY(null);
                          updateLayer(layer.id, {
                            x: Math.round(e.target.x()),
                            y: Math.round(e.target.y()),
                          });
                        }}
                        onChange={(patch) => updateLayer(layer.id, patch)}
                      />
                    );
                  }

                  return null;
                })}

                {/* Safe-Area & Snap Guides (listening: false, hidden during export when Transformer is detached) */}
                {showGuides && selectedId && (
                  <Rect
                    x={SAFE_MARGIN}
                    y={SAFE_MARGIN}
                    width={design.width - SAFE_MARGIN * 2}
                    height={design.height - SAFE_MARGIN * 2}
                    stroke="#38BDF8"
                    strokeWidth={1}
                    dash={[8, 6]}
                    opacity={0.35}
                    listening={false}
                  />
                )}
                {snapGuideX !== null && (
                  <Line
                    points={[snapGuideX, 0, snapGuideX, design.height]}
                    stroke="#38BDF8"
                    strokeWidth={1.5}
                    dash={[6, 4]}
                    listening={false}
                  />
                )}
                {snapGuideY !== null && (
                  <Line
                    points={[0, snapGuideY, design.width, snapGuideY]}
                    stroke="#38BDF8"
                    strokeWidth={1.5}
                    dash={[6, 4]}
                    listening={false}
                  />
                )}

                {showCropPanel &&
                  selectedLayer?.type === "image" &&
                  !selectedLayer.locked && (
                    <Rect
                      id="crop-handle-box"
                      x={
                        selectedLayer.x +
                        (selectedLayer.crop?.xPct ?? 0) * selectedLayer.width
                      }
                      y={
                        selectedLayer.y +
                        (selectedLayer.crop?.yPct ?? 0) * selectedLayer.height
                      }
                      width={Math.max(
                        20,
                        (selectedLayer.crop?.wPct ?? 1) * selectedLayer.width
                      )}
                      height={Math.max(
                        20,
                        (selectedLayer.crop?.hPct ?? 1) * selectedLayer.height
                      )}
                      stroke="#F59E0B"
                      strokeWidth={3}
                      dash={[8, 4]}
                      fill="rgba(245, 158, 11, 0.12)"
                      hitStrokeWidth={28}
                      draggable
                      onDragEnd={(e) => {
                        const cw = Math.max(
                          20,
                          (selectedLayer.crop?.wPct ?? 1) * selectedLayer.width
                        );
                        const ch = Math.max(
                          20,
                          (selectedLayer.crop?.hPct ?? 1) * selectedLayer.height
                        );
                        const cx = Math.max(
                          selectedLayer.x,
                          Math.min(
                            e.target.x(),
                            selectedLayer.x + selectedLayer.width - cw
                          )
                        );
                        const cy = Math.max(
                          selectedLayer.y,
                          Math.min(
                            e.target.y(),
                            selectedLayer.y + selectedLayer.height - ch
                          )
                        );
                        updateLayer(selectedLayer.id, {
                          crop: {
                            xPct: Number(
                              ((cx - selectedLayer.x) / selectedLayer.width).toFixed(3)
                            ),
                            yPct: Number(
                              ((cy - selectedLayer.y) / selectedLayer.height).toFixed(3)
                            ),
                            wPct: Number((cw / selectedLayer.width).toFixed(3)),
                            hPct: Number((ch / selectedLayer.height).toFixed(3)),
                          },
                        });
                      }}
                      onTransformEnd={(e) => {
                        const n = e.target;
                        const sx = n.scaleX();
                        const sy = n.scaleY();
                        n.scaleX(1);
                        n.scaleY(1);
                        const cx = Math.max(
                          selectedLayer.x,
                          Math.min(
                            n.x(),
                            selectedLayer.x + selectedLayer.width - 20
                          )
                        );
                        const cy = Math.max(
                          selectedLayer.y,
                          Math.min(
                            n.y(),
                            selectedLayer.y + selectedLayer.height - 20
                          )
                        );
                        const cw = Math.max(
                          20,
                          Math.min(
                            n.width() * sx,
                            selectedLayer.x + selectedLayer.width - cx
                          )
                        );
                        const ch = Math.max(
                          20,
                          Math.min(
                            n.height() * sy,
                            selectedLayer.y + selectedLayer.height - cy
                          )
                        );
                        updateLayer(selectedLayer.id, {
                          crop: {
                            xPct: Number(
                              ((cx - selectedLayer.x) / selectedLayer.width).toFixed(3)
                            ),
                            yPct: Number(
                              ((cy - selectedLayer.y) / selectedLayer.height).toFixed(3)
                            ),
                            wPct: Number((cw / selectedLayer.width).toFixed(3)),
                            hPct: Number((ch / selectedLayer.height).toFixed(3)),
                          },
                        });
                      }}
                    />
                  )}

                <Transformer
                  ref={transformerRef}
                  rotateEnabled={!showCropPanel}
                  keepRatio={false}
                  anchorSize={showCropPanel ? 24 : 14}
                  anchorCornerRadius={showCropPanel ? 12 : 4}
                  padding={showCropPanel ? 6 : 2}
                  anchorStroke={showCropPanel ? "#F59E0B" : "#38BDF8"}
                  anchorFill="#FFFFFF"
                  borderStroke={showCropPanel ? "#F59E0B" : "#38BDF8"}
                  borderStrokeWidth={2}
                  boundBoxFunc={(oldBox, newBox) => {
                    if (newBox.width < 16 || newBox.height < 16) return oldBox;
                    return newBox;
                  }}
                />
              </Layer>
            </Stage>

            {editingTextLayer && (
              <textarea
                autoFocus
                value={editingTextLayer.text}
                onChange={(e) =>
                  updateLayer(editingTextLayer.id, { text: e.target.value })
                }
                onBlur={() => setEditingTextId(null)}
                style={{
                  position: "absolute",
                  left: Math.round(editingTextLayer.x * zoom + stagePos.x),
                  top: Math.round(editingTextLayer.y * zoom + stagePos.y),
                  width: Math.max(160, Math.round(editingTextLayer.width * zoom)),
                  minHeight: Math.max(60, Math.round(editingTextLayer.height * zoom)),
                  fontSize: Math.max(14, Math.round(editingTextLayer.fontSize * zoom)),
                  fontFamily:
                    editingTextLayer.type === "text"
                      ? editingTextLayer.fontFamily
                      : "Noto Sans Devanagari",
                  lineHeight:
                    editingTextLayer.type === "text"
                      ? editingTextLayer.lineHeight
                      : 1.3,
                  color:
                    editingTextLayer.type === "text"
                      ? editingTextLayer.fill
                      : editingTextLayer.textColor,
                }}
                className="z-20 rounded border border-sky-400 bg-slate-900/90 p-1.5 outline-none"
              />
            )}
          </div>

          {statusNote && (
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/90 px-3 py-1 text-xs text-slate-200 ring-1 ring-slate-700">
              {statusNote}
            </div>
          )}
        </main>

        {/* Mobile Sub-Tab Switcher (keeps Canvas Preview visible above!) */}
        <div className="order-2 grid grid-cols-6 border-y border-slate-800 bg-slate-900 text-[10px] font-semibold lg:hidden">
          {[
            { id: "inspector", label: "Edit" },
            { id: "elements", label: "Elements" },
            { id: "layers", label: "Layers" },
            { id: "templates", label: "Presets" },
            { id: "brand", label: "Brand" },
            { id: "gallery", label: "Saved" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMobileSubTab(
                  tab.id as
                    | "inspector"
                    | "elements"
                    | "layers"
                    | "templates"
                    | "brand"
                    | "gallery"
                );
                if (tab.id !== "inspector") {
                  setLeftTab(
                    tab.id as "layers" | "templates" | "brand" | "gallery"
                  );
                }
              }}
              className={`py-2 ${
                mobileSubTab === tab.id
                  ? "border-b-2 border-blue-500 bg-slate-800 text-white"
                  : "text-slate-400"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Right: Properties Inspector (visible alongside preview!) */}
        <aside
          className={`${
            mobileSubTab === "inspector" ? "flex" : "hidden"
          } order-3 lg:col-span-3 lg:flex min-h-0 flex-col border-l border-slate-800 bg-slate-900/70`}
        >
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span>Inspector</span>
            {selectedLayer && (
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium normal-case text-sky-400 hover:bg-slate-700"
              >
                Edit Background
              </button>
            )}
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto p-3 text-xs">
            {!selectedLayer && (
              <div className="space-y-3">
                <p className="font-semibold text-slate-200">Canvas Background</p>
                <label className="block space-y-1">
                  <span className="text-slate-400">Gradient Start / Solid Color</span>
                  <input
                    type="color"
                    value={design.background.gradientStart ?? design.background.color}
                    onChange={(e) =>
                      commitDesign((prev) => ({
                        ...prev,
                        background: {
                          ...prev.background,
                          color: e.target.value,
                          gradientStart: e.target.value,
                        },
                      }))
                    }
                    className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-slate-400">Gradient End</span>
                  <input
                    type="color"
                    value={design.background.gradientEnd ?? "#1D4ED8"}
                    onChange={(e) =>
                      commitDesign((prev) => ({
                        ...prev,
                        background: {
                          ...prev.background,
                          type: "gradient",
                          gradientEnd: e.target.value,
                        },
                      }))
                    }
                    className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800"
                  />
                </label>

                <div className="space-y-2 border-t border-slate-800 pt-2">
                  <span className="block text-slate-400">Background Image</span>
                  <label className="relative flex w-full cursor-pointer items-center justify-center gap-1.5 rounded bg-emerald-600 px-3 py-2 font-medium text-white hover:bg-emerald-500">
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>
                      {uploadingImage
                        ? "Uploading..."
                        : design.background.imageUrl
                        ? "Change Background Image"
                        : "Insert Background Image"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingImage}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleBackgroundImageUpload(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {design.background.imageUrl && (
                    <>
                      <label className="block space-y-1">
                        <span className="text-slate-400">
                          BG Image Opacity (
                          {Math.round((design.background.imageOpacity ?? 1) * 100)}%)
                        </span>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={design.background.imageOpacity ?? 1}
                          onChange={(e) =>
                            commitDesign((prev) => ({
                              ...prev,
                              background: {
                                ...prev.background,
                                imageOpacity: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-full"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          commitDesign((prev) => ({
                            ...prev,
                            background: {
                              ...prev.background,
                              type: "gradient",
                              imageUrl: undefined,
                            },
                          }))
                        }
                        className="w-full rounded bg-rose-900/60 px-2 py-1.5 text-rose-200 hover:bg-rose-800"
                      >
                        Remove Background Image
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {selectedLayer && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={selectedLayer.name}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { name: e.target.value })
                    }
                    className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 font-semibold text-white"
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveLayerOrder(selectedLayer.id, "up")}
                      className="rounded bg-slate-800 p-1 hover:bg-slate-700"
                      title="Bring Forward"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveLayerOrder(selectedLayer.id, "down")}
                      className="rounded bg-slate-800 p-1 hover:bg-slate-700"
                      title="Send Backward"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateLayer(selectedLayer.id)}
                      className="rounded bg-slate-800 p-1 hover:bg-slate-700"
                      title="Duplicate"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLayer(selectedLayer.id)}
                      className="rounded bg-rose-900/60 p-1 text-rose-300 hover:bg-rose-800"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Align to canvas */}
                <div className="grid grid-cols-6 gap-1">
                  <button
                    type="button"
                    onClick={() => alignLayer(selectedLayer.id, "left")}
                    className="flex items-center justify-center rounded bg-slate-800 py-1.5 hover:bg-slate-700"
                    title="Align Left"
                  >
                    <AlignStartHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => alignLayer(selectedLayer.id, "centerH")}
                    className="flex items-center justify-center rounded bg-slate-800 py-1.5 hover:bg-slate-700"
                    title="Center Horizontally"
                  >
                    <AlignCenterHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => alignLayer(selectedLayer.id, "right")}
                    className="flex items-center justify-center rounded bg-slate-800 py-1.5 hover:bg-slate-700"
                    title="Align Right"
                  >
                    <AlignEndHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => alignLayer(selectedLayer.id, "top")}
                    className="flex items-center justify-center rounded bg-slate-800 py-1.5 hover:bg-slate-700"
                    title="Align Top"
                  >
                    <AlignStartVertical className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => alignLayer(selectedLayer.id, "centerV")}
                    className="flex items-center justify-center rounded bg-slate-800 py-1.5 hover:bg-slate-700"
                    title="Center Vertically"
                  >
                    <AlignCenterVertical className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => alignLayer(selectedLayer.id, "bottom")}
                    className="flex items-center justify-center rounded bg-slate-800 py-1.5 hover:bg-slate-700"
                    title="Align Bottom"
                  >
                    <AlignEndVertical className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Exact Width & Height adjustment */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-400">Width (px)</span>
                    <input
                      type="number"
                      min={20}
                      max={4096}
                      value={selectedLayer.width}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, {
                          width: Math.max(20, Number(e.target.value) || 20),
                        })
                      }
                      className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-400">Height (px)</span>
                    <input
                      type="number"
                      min={20}
                      max={4096}
                      value={selectedLayer.height}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, {
                          height: Math.max(20, Number(e.target.value) || 20),
                        })
                      }
                      className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                    />
                  </label>
                </div>

                {/* Opacity */}
                <label className="block space-y-1">
                  <span className="text-slate-400">
                    Opacity ({Math.round(selectedLayer.opacity * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={selectedLayer.opacity}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, {
                        opacity: Number(e.target.value),
                      })
                    }
                    className="w-full"
                  />
                </label>

                {selectedLayer.type === "text" && (
                  <>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-slate-400">
                          Text (Devanagari / English)
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={aiLoading}
                            onClick={() =>
                              handleAiText(selectedLayer, "translate", "en")
                            }
                            className="inline-flex items-center gap-1 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                            title="Translate to English"
                          >
                            <Languages className="h-3 w-3" />
                            → EN
                          </button>
                          <button
                            type="button"
                            disabled={aiLoading}
                            onClick={() =>
                              handleAiText(selectedLayer, "translate", "hi")
                            }
                            className="inline-flex items-center gap-1 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                            title="Translate to Hindi"
                          >
                            <Languages className="h-3 w-3" />
                            → हिंदी
                          </button>
                          <button
                            type="button"
                            disabled={aiLoading}
                            onClick={() =>
                              handleAiText(selectedLayer, "rewrite", "hi")
                            }
                            className="inline-flex items-center gap-1 rounded bg-purple-600/80 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-purple-500 disabled:opacity-50"
                          >
                            <Wand2 className="h-3 w-3" />
                            {aiLoading ? "..." : "AI"}
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={4}
                        value={selectedLayer.text}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, { text: e.target.value })
                        }
                        className="w-full rounded border border-slate-700 bg-slate-800 p-2 text-xs text-white"
                      />
                      {aiSuggestion && aiSuggestion.layerId === selectedLayer.id && (
                        <div className="space-y-1.5 rounded border border-purple-500/40 bg-purple-950/40 p-2">
                          <p className="text-[11px] text-purple-200">
                            {aiSuggestion.text}
                          </p>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                updateLayer(selectedLayer.id, {
                                  text: aiSuggestion.text,
                                });
                                setAiSuggestion(null);
                              }}
                              className="rounded bg-purple-600 px-2 py-0.5 text-[11px] text-white"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => setAiSuggestion(null)}
                              className="rounded bg-slate-700 px-2 py-0.5 text-[11px] text-slate-200"
                            >
                              Discard
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="block space-y-1">
                        <span className="text-slate-400">Font Family</span>
                        <select
                          value={selectedLayer.fontFamily}
                          onChange={(e) => {
                            const font = e.target.value;
                            injectAndLoadGoogleFont(font);
                            updateLayer(selectedLayer.id, { fontFamily: font });
                          }}
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-white"
                        >
                          {customFonts.map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="flex gap-1">
                        <input
                          type="text"
                          placeholder="Add Google Font (e.g. Amita)"
                          value={newFontInput}
                          onChange={(e) => setNewFontInput(e.target.value)}
                          className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const name = newFontInput.trim();
                            if (!name) return;
                            injectAndLoadGoogleFont(name);
                            if (!customFonts.includes(name)) {
                              setCustomFonts((prev) => [...prev, name]);
                            }
                            updateLayer(selectedLayer.id, { fontFamily: name });
                            setNewFontInput("");
                            setStatusNote(`Loaded font "${name}"`);
                          }}
                          className="rounded bg-sky-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-sky-600"
                        >
                          + Font
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <label className="block space-y-1">
                        <span className="text-slate-400">Size</span>
                        <input
                          type="number"
                          min={12}
                          max={200}
                          value={selectedLayer.fontSize}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              fontSize: Number(e.target.value) || 24,
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Line Gap</span>
                        <input
                          type="number"
                          min={1.1}
                          max={2.2}
                          step={0.05}
                          value={selectedLayer.lineHeight}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              lineHeight: Number(e.target.value) || 1.4,
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Word/Letter Gap</span>
                        <input
                          type="number"
                          min={-4}
                          max={30}
                          step={1}
                          value={selectedLayer.letterSpacing}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              letterSpacing: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-slate-400">Color</span>
                        <div className="flex items-center gap-1">
                          <input
                            type="color"
                            value={selectedLayer.fill}
                            onChange={(e) =>
                              updateLayer(selectedLayer.id, { fill: e.target.value })
                            }
                            className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800"
                          />
                          <ColorDropperButton
                            onPick={(hex) =>
                              updateLayer(selectedLayer.id, { fill: hex })
                            }
                            onStatus={setStatusNote}
                            title="Match color from screen (Dropper)"
                          />
                        </div>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Align</span>
                        <select
                          value={selectedLayer.align}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              align: e.target.value as "left" | "center" | "right",
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-white"
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </label>
                    </div>

                    {/* Bold / Italic / Underline + Effects (None / Drop / Glow / Echo) */}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateLayer(selectedLayer.id, {
                            fontWeight:
                              Number(selectedLayer.fontWeight) >= 700
                                ? "400"
                                : "700",
                          })
                        }
                        className={`flex-1 rounded py-1.5 font-bold ${
                          Number(selectedLayer.fontWeight) >= 700
                            ? "bg-blue-600 text-white"
                            : "bg-slate-800 text-slate-300"
                        }`}
                        title="Bold (Ctrl+B)"
                      >
                        B
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateLayer(selectedLayer.id, {
                            fontStyle:
                              selectedLayer.fontStyle === "italic"
                                ? "normal"
                                : "italic",
                          })
                        }
                        className={`flex-1 rounded py-1.5 italic ${
                          selectedLayer.fontStyle === "italic"
                            ? "bg-blue-600 text-white"
                            : "bg-slate-800 text-slate-300"
                        }`}
                        title="Italic (Ctrl+I)"
                      >
                        I
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateLayer(selectedLayer.id, {
                            textDecoration:
                              selectedLayer.textDecoration === "underline"
                                ? ""
                                : "underline",
                          })
                        }
                        className={`flex-1 rounded py-1.5 underline ${
                          selectedLayer.textDecoration === "underline"
                            ? "bg-blue-600 text-white"
                            : "bg-slate-800 text-slate-300"
                        }`}
                        title="Underline (Ctrl+U)"
                      >
                        U
                      </button>
                    </div>

                    <div className="space-y-1 border-t border-slate-800 pt-2">
                      <span className="block text-slate-400">Text Effects</span>
                      <div className="grid grid-cols-4 gap-1">
                        {[
                          { label: "None", shadowBlur: 0, shadowColor: undefined, strokeWidth: 0 },
                          { label: "Drop", shadowBlur: 10, shadowColor: "#000000", strokeWidth: 0 },
                          { label: "Glow", shadowBlur: 18, shadowColor: "#38BDF8", strokeWidth: 0 },
                          { label: "Echo", shadowBlur: 6, shadowColor: "#EC4899", strokeWidth: 2, stroke: "#FFFFFF" },
                        ].map((fx) => (
                          <button
                            key={fx.label}
                            type="button"
                            onClick={() =>
                              updateLayer(selectedLayer.id, {
                                shadowBlur: fx.shadowBlur,
                                shadowColor: fx.shadowColor,
                                strokeWidth: fx.strokeWidth,
                                ...(fx.stroke ? { stroke: fx.stroke } : {}),
                              })
                            }
                            className={`rounded py-1 text-[11px] font-medium ${
                              (selectedLayer.shadowBlur ?? 0) === fx.shadowBlur &&
                              (selectedLayer.strokeWidth ?? 0) === fx.strokeWidth
                                ? "bg-purple-600 text-white"
                                : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                            }`}
                          >
                            {fx.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Text Outline & Shadow Effects */}
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-2">
                      <label className="block space-y-1">
                        <span className="text-slate-400">Outline Color</span>
                        <input
                          type="color"
                          value={selectedLayer.stroke ?? "#000000"}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              stroke: e.target.value,
                              strokeWidth: selectedLayer.strokeWidth || 2,
                            })
                          }
                          className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Outline Width</span>
                        <input
                          type="number"
                          min={0}
                          max={12}
                          value={selectedLayer.strokeWidth ?? 0}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              strokeWidth: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Shadow Color</span>
                        <input
                          type="color"
                          value={selectedLayer.shadowColor ?? "#000000"}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              shadowColor: e.target.value,
                              shadowBlur: selectedLayer.shadowBlur || 8,
                            })
                          }
                          className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Shadow Blur</span>
                        <input
                          type="number"
                          min={0}
                          max={30}
                          value={selectedLayer.shadowBlur ?? 0}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              shadowBlur: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                        />
                      </label>
                    </div>
                  </>
                )}

                {selectedLayer.type === "badge" && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-slate-400">Badge Text</span>
                      <input
                        type="text"
                        value={selectedLayer.text}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, { text: e.target.value })
                        }
                        className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-white"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-slate-400">Fill</span>
                        <input
                          type="color"
                          value={selectedLayer.fill}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { fill: e.target.value })
                          }
                          className="h-8 w-full rounded border border-slate-700 bg-slate-800"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Text Color</span>
                        <input
                          type="color"
                          value={selectedLayer.textColor}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              textColor: e.target.value,
                            })
                          }
                          className="h-8 w-full rounded border border-slate-700 bg-slate-800"
                        />
                      </label>
                    </div>
                  </>
                )}

                {selectedLayer.type === "shape" && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-slate-400">Fill Color</span>
                        <input
                          type="color"
                          value={selectedLayer.fill}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { fill: e.target.value })
                          }
                          className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Border Color</span>
                        <input
                          type="color"
                          value={selectedLayer.stroke ?? "#FFFFFF"}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              stroke: e.target.value,
                              strokeWidth: selectedLayer.strokeWidth || 3,
                            })
                          }
                          className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-slate-400">Border Width</span>
                        <input
                          type="number"
                          min={0}
                          max={24}
                          value={selectedLayer.strokeWidth}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              strokeWidth: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Corner Radius</span>
                        <input
                          type="number"
                          min={0}
                          max={200}
                          value={selectedLayer.cornerRadius}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              cornerRadius: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                        />
                      </label>
                    </div>

                    <div className="space-y-2 border-t border-slate-800 pt-2">
                      <label className="relative flex w-full cursor-pointer items-center justify-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-500">
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>
                          {selectedLayer.fillImageUrl
                            ? "Change Image in Shape"
                            : "Insert Image in Shape"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingImage}
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleShapeImageUpload(f, selectedLayer.id);
                            e.target.value = "";
                          }}
                        />
                      </label>

                      {selectedLayer.fillImageUrl && (
                        <>
                          <label className="block space-y-1">
                            <span className="text-slate-400">
                              Image Zoom ({(selectedLayer.fillImageScale ?? 1).toFixed(2)}x)
                            </span>
                            <input
                              type="range"
                              min={0.5}
                              max={2.5}
                              step={0.05}
                              value={selectedLayer.fillImageScale ?? 1}
                              onChange={(e) =>
                                updateLayer(selectedLayer.id, {
                                  fillImageScale: Number(e.target.value),
                                })
                              }
                              className="w-full"
                            />
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="block space-y-1">
                              <span className="text-slate-400">Offset X</span>
                              <input
                                type="range"
                                min={-200}
                                max={200}
                                value={selectedLayer.fillImageOffsetX ?? 0}
                                onChange={(e) =>
                                  updateLayer(selectedLayer.id, {
                                    fillImageOffsetX: Number(e.target.value),
                                  })
                                }
                                className="w-full"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="text-slate-400">Offset Y</span>
                              <input
                                type="range"
                                min={-200}
                                max={200}
                                value={selectedLayer.fillImageOffsetY ?? 0}
                                onChange={(e) =>
                                  updateLayer(selectedLayer.id, {
                                    fillImageOffsetY: Number(e.target.value),
                                  })
                                }
                                className="w-full"
                              />
                            </label>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateLayer(selectedLayer.id, {
                                fillImageUrl: undefined,
                              })
                            }
                            className="w-full rounded bg-rose-900/60 px-2 py-1 text-rose-200 hover:bg-rose-800"
                          >
                            Remove Shape Image
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {selectedLayer.type === "image" && (
                  <div className="space-y-2.5">
                    <div className="space-y-1.5 rounded border border-fuchsia-500/30 bg-fuchsia-950/20 p-2">
                      <span className="font-semibold text-fuchsia-300">
                        Background &amp; Green Screen Remover
                      </span>
                      <label className="block space-y-0.5">
                        <span className="flex justify-between text-[10px] text-slate-400">
                          <span>Tolerance / Strength</span>
                          <span>{Math.round(bgTolerance * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0.05}
                          max={0.65}
                          step={0.02}
                          value={bgTolerance}
                          onChange={(e) => setBgTolerance(Number(e.target.value))}
                          className="w-full"
                        />
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={bgBusy}
                          onClick={() => handleRemoveImageBg(selectedLayer, "auto")}
                          className="rounded bg-fuchsia-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-fuchsia-600 disabled:opacity-50"
                        >
                          {bgBusy ? "Working..." : "Plain BG"}
                        </button>
                        <button
                          type="button"
                          disabled={bgBusy}
                          onClick={() => handleRemoveImageBg(selectedLayer, "green")}
                          className="rounded bg-emerald-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                        >
                          Green Screen
                        </button>
                        <button
                          type="button"
                          disabled={bgBusy}
                          onClick={() => handleRemoveImageBg(selectedLayer, "blue")}
                          className="rounded bg-blue-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-blue-600 disabled:opacity-50"
                        >
                          Blue Screen
                        </button>
                        {origImgSrcMap[selectedLayer.id] && (
                          <button
                            type="button"
                            disabled={bgBusy}
                            onClick={() => {
                              const orig = origImgSrcMap[selectedLayer.id];
                              updateLayer(selectedLayer.id, { src: orig });
                              setStatusNote("Restored original image");
                            }}
                            className="rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                    {(showCropPanel || selectedLayer.crop) && (
                      <div className="space-y-1.5 rounded border border-amber-500/40 bg-amber-950/20 p-2">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-amber-300">
                            Crop Image
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateLayer(selectedLayer.id, { crop: undefined })
                            }
                            className="text-[10px] text-slate-300 underline"
                          >
                            Reset Crop
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block space-y-0.5">
                            <span className="text-[10px] text-slate-400">
                              Left ({Math.round((selectedLayer.crop?.xPct ?? 0) * 100)}%)
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={0.6}
                              step={0.02}
                              value={selectedLayer.crop?.xPct ?? 0}
                              onChange={(e) => {
                                const xPct = Number(e.target.value);
                                const cur = selectedLayer.crop ?? {
                                  xPct: 0,
                                  yPct: 0,
                                  wPct: 1,
                                  hPct: 1,
                                };
                                updateLayer(selectedLayer.id, {
                                  crop: {
                                    ...cur,
                                    xPct,
                                    wPct: Math.max(0.2, Math.min(cur.wPct, 1 - xPct)),
                                  },
                                });
                              }}
                              className="w-full"
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <span className="text-[10px] text-slate-400">
                              Top ({Math.round((selectedLayer.crop?.yPct ?? 0) * 100)}%)
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={0.6}
                              step={0.02}
                              value={selectedLayer.crop?.yPct ?? 0}
                              onChange={(e) => {
                                const yPct = Number(e.target.value);
                                const cur = selectedLayer.crop ?? {
                                  xPct: 0,
                                  yPct: 0,
                                  wPct: 1,
                                  hPct: 1,
                                };
                                updateLayer(selectedLayer.id, {
                                  crop: {
                                    ...cur,
                                    yPct,
                                    hPct: Math.max(0.2, Math.min(cur.hPct, 1 - yPct)),
                                  },
                                });
                              }}
                              className="w-full"
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <span className="text-[10px] text-slate-400">
                              Width ({Math.round((selectedLayer.crop?.wPct ?? 1) * 100)}%)
                            </span>
                            <input
                              type="range"
                              min={0.2}
                              max={1}
                              step={0.02}
                              value={selectedLayer.crop?.wPct ?? 1}
                              onChange={(e) => {
                                const cur = selectedLayer.crop ?? {
                                  xPct: 0,
                                  yPct: 0,
                                  wPct: 1,
                                  hPct: 1,
                                };
                                updateLayer(selectedLayer.id, {
                                  crop: {
                                    ...cur,
                                    wPct: Math.min(Number(e.target.value), 1 - cur.xPct),
                                  },
                                });
                              }}
                              className="w-full"
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <span className="text-[10px] text-slate-400">
                              Height ({Math.round((selectedLayer.crop?.hPct ?? 1) * 100)}%)
                            </span>
                            <input
                              type="range"
                              min={0.2}
                              max={1}
                              step={0.02}
                              value={selectedLayer.crop?.hPct ?? 1}
                              onChange={(e) => {
                                const cur = selectedLayer.crop ?? {
                                  xPct: 0,
                                  yPct: 0,
                                  wPct: 1,
                                  hPct: 1,
                                };
                                updateLayer(selectedLayer.id, {
                                  crop: {
                                    ...cur,
                                    hPct: Math.min(Number(e.target.value), 1 - cur.yPct),
                                  },
                                });
                              }}
                              className="w-full"
                            />
                          </label>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-slate-400">Border Color</span>
                        <input
                          type="color"
                          value={selectedLayer.stroke ?? "#FFFFFF"}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              stroke: e.target.value,
                              strokeWidth: selectedLayer.strokeWidth || 4,
                            })
                          }
                          className="h-8 w-full cursor-pointer rounded border border-slate-700 bg-slate-800"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-slate-400">Border Width</span>
                        <input
                          type="number"
                          min={0}
                          max={24}
                          value={selectedLayer.strokeWidth ?? 0}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, {
                              strokeWidth: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                        />
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-slate-400">
                        Corner Radius ({selectedLayer.cornerRadius}px)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={120}
                        value={selectedLayer.cornerRadius}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, {
                            cornerRadius: Number(e.target.value),
                          })
                        }
                        className="w-full"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateLayer(selectedLayer.id, {
                            flipX: !selectedLayer.flipX,
                          })
                        }
                        className="rounded bg-slate-800 px-2 py-1.5 hover:bg-slate-700"
                      >
                        Flip H
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateLayer(selectedLayer.id, {
                            flipY: !selectedLayer.flipY,
                          })
                        }
                        className="rounded bg-slate-800 px-2 py-1.5 hover:bg-slate-700"
                      >
                        Flip V
                      </button>
                    </div>
                  </div>
                )}

                {selectedLayer.type === "qr" && (
                  <div className="space-y-2">
                    <label className="block space-y-1">
                      <span className="text-slate-400">QR Target URL</span>
                      <input
                        type="url"
                        value={selectedLayer.url}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, { url: e.target.value })
                        }
                        className="w-full rounded border border-slate-700 bg-slate-800 px-2 py-1.5 text-white"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      <AiPromptStudioModal
        open={showAiStudio}
        title="AI Flyer & Thumbnail Studio"
        subtitle="Prompt likhein, news/link paste karein, ya Mic se bolkar headline aur body copy banayein"
        onClose={() => setShowAiStudio(false)}
        actions={[
          { id: "insert-both", label: "Insert Headline + Body", variant: "primary" },
          { id: "insert-headline", label: "Insert Headline Only", variant: "emerald" },
          { id: "replace-selected", label: "Replace Selected Text", variant: "secondary" },
        ]}
        onApply={(actionId, res: AiStudioResult) => {
          const ts = Date.now().toString(36);
          if (actionId === "replace-selected") {
            if (
              selectedLayer &&
              (selectedLayer.type === "text" || selectedLayer.type === "badge")
            ) {
              updateLayer(selectedLayer.id, {
                text: res.headline || res.subhead || res.script,
              });
              setStatusNote("Replaced selected text with AI content");
              setShowAiStudio(false);
              return;
            }
          }

          const newLayers: DesignLayer[] = [];
          const w = Math.max(240, design.width - 120);
          if (actionId === "insert-headline" || actionId === "insert-both" || actionId === "replace-selected") {
            const headId = `ai-head-${ts}`;
            newLayers.push({
              id: headId,
              name: "AI Headline",
              type: "text",
              x: 60,
              y: Math.round(design.height * 0.18),
              width: w,
              height: 150,
              rotation: 0,
              opacity: 1,
              locked: false,
              visible: true,
              text: res.headline || res.subhead,
              fontFamily: "Noto Sans Devanagari",
              fontSize: 52,
              fontWeight: "800",
              fontStyle: "normal",
              textDecoration: "",
              fill: "#FFFFFF",
              align: "center",
              lineHeight: 1.25,
              letterSpacing: 0,
              padding: 0,
              autoFit: true,
              minFontSize: 20,
            });
          }
          if (actionId === "insert-both") {
            const bodyId = `ai-body-${ts}`;
            newLayers.push({
              id: bodyId,
              name: "AI News Copy",
              type: "text",
              x: 60,
              y: Math.round(design.height * 0.42),
              width: w,
              height: 240,
              rotation: 0,
              opacity: 1,
              locked: false,
              visible: true,
              text: res.script || res.subhead,
              fontFamily: "Noto Sans Devanagari",
              fontSize: 32,
              fontWeight: "600",
              fontStyle: "normal",
              textDecoration: "",
              fill: "#F8FAFC",
              align: "left",
              lineHeight: 1.38,
              letterSpacing: 0,
              padding: 0,
              autoFit: false,
              minFontSize: 16,
            });
          }
          if (newLayers.length > 0) {
            commitDesign((prev) => ({
              ...prev,
              layers: [...prev.layers, ...newLayers],
            }));
            setSelectedId(newLayers[0].id);
            setStatusNote(`Inserted ${newLayers.length} AI layer(s) onto canvas`);
          }
          setShowAiStudio(false);
        }}
      />

      <ShortcutsModal
        open={showShortcutsModal}
        title="Konva Flyer Shortcuts Setup"
        shortcuts={shortcuts}
        defaults={DEFAULT_DESIGN_SHORTCUTS}
        onChange={(next) => {
          setShortcuts(next);
          saveShortcuts("myportal:designShortcuts", next);
        }}
        onClose={() => setShowShortcutsModal(false)}
      />
    </div>
  );
}
