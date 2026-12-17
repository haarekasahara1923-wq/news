"use client";

import React, { useEffect, useRef, useState } from "react";
import type Konva from "konva";
import { Layer, Rect, Stage, Transformer } from "react-konva";
import type { TimelineClip } from "@/lib/video-timeline/types";

interface KonvaPlayerOverlayProps {
  width: number;
  height: number;
  displayWidth: number;
  displayHeight: number;
  clips: TimelineClip[];
  selectedClipId: string | null;
  cropMode?: boolean;
  onSelectClip: (id: string | null, openSettings?: boolean) => void;
  onUpdateClipTransform: (
    id: string,
    transform: Partial<TimelineClip["transform"]>
  ) => void;
  onUpdateClipCrop?: (
    id: string,
    crop: {
      cropTop: number;
      cropRight: number;
      cropBottom: number;
      cropLeft: number;
    }
  ) => void;
}

interface PinchState {
  clipId: string;
  initDist: number;
  initWidth: number;
  initHeight: number;
  initX: number;
  initY: number;
  lastWidth: number;
  lastHeight: number;
  lastX: number;
  lastY: number;
}

interface TouchDragState {
  clipId: string;
  startClientX: number;
  startClientY: number;
  initX: number;
  initY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
}

function getTouchDistance(t1: Touch, t2: Touch): number {
  return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
}

function isBaseMediaClip(clip: TimelineClip): boolean {
  return (
    (clip.kind === "video" || clip.kind === "image") &&
    !clip.trackId.startsWith("track-overlay")
  );
}

function findOverlayAtStagePoint(
  clips: TimelineClip[],
  sx: number,
  sy: number,
  selectedClipId: string | null
): TimelineClip | null {
  const ordered = [...clips]
    .filter((c) => !isBaseMediaClip(c) && !c.locked)
    .reverse()
    .sort((a, b) => {
      const aSel = a.id === selectedClipId ? 1 : 0;
      const bSel = b.id === selectedClipId ? 1 : 0;
      return bSel - aSel;
    });

  for (const clip of ordered) {
    const { x, y, width: w, height: h } = clip.transform;
    if (sx >= x - 20 && sx <= x + w + 20 && sy >= y - 20 && sy <= y + h + 20) {
      return clip;
    }
  }
  return null;
}

export default function KonvaPlayerOverlay({
  width,
  height,
  displayWidth,
  displayHeight,
  clips,
  selectedClipId,
  cropMode = false,
  onSelectClip,
  onUpdateClipTransform,
  onUpdateClipCrop,
}: KonvaPlayerOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const trRef = useRef<Konva.Transformer | null>(null);
  const pinchRef = useRef<PinchState | null>(null);
  const touchDragRef = useRef<TouchDragState | null>(null);
  const localSelectedIdRef = useRef<string | null>(selectedClipId);
  const lastBgTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const [isPinching, setIsPinching] = useState(false);
  const [isTouchActive, setIsTouchActive] = useState(false);

  const clipsRef = useRef(clips);
  const selectedIdRef = useRef(selectedClipId);
  const cropModeRef = useRef(cropMode);
  const onSelectRef = useRef(onSelectClip);
  const onUpdateRef = useRef(onUpdateClipTransform);

  const scaleX = displayWidth / width;
  const scaleY = displayHeight / height;
  const scaleRef = useRef({ scaleX, scaleY });

  useEffect(() => {
    clipsRef.current = clips;
    selectedIdRef.current = selectedClipId;
    localSelectedIdRef.current = selectedClipId;
    cropModeRef.current = cropMode;
    onSelectRef.current = onSelectClip;
    onUpdateRef.current = onUpdateClipTransform;
    scaleRef.current = { scaleX, scaleY };
  });

  const selectedClip = clips.find((c) => c.id === selectedClipId) ?? null;
  const isCroppingMedia =
    cropMode &&
    Boolean(selectedClip) &&
    !selectedClip?.locked &&
    (selectedClip?.kind === "video" || selectedClip?.kind === "image");

  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    if (!selectedClipId) {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }
    if (isCroppingMedia) {
      const cropNode = stage.findOne("#crop-handle-box");
      if (cropNode) {
        tr.nodes([cropNode]);
        tr.getLayer()?.batchDraw();
        return;
      }
    }
    const node = stage.findOne(`#ov-${selectedClipId}`);
    if (node) {
      tr.nodes([node]);
      tr.getLayer()?.batchDraw();
    } else {
      tr.nodes([]);
    }
  }, [selectedClipId, clips, isCroppingMedia]);

  // Native non-passive touch listeners so preventDefault() actually stops page scrolling on mobile
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const lockScroll = (lock: boolean) => {
      document.body.style.overflow = lock ? "hidden" : "";
      document.documentElement.style.overflow = lock ? "hidden" : "";
    };

    const onTouchStart = (e: TouchEvent) => {
      const stage = stageRef.current;
      if (stage) {
        stage.container().style.touchAction = "none";
      }

      // In crop mode, let Konva's crop-handle-box & Transformer handles handle touch directly,
      // while still locking background page scroll.
      if (cropModeRef.current) {
        lockScroll(true);
        return;
      }

      if (e.touches.length === 2) {
        touchDragRef.current = null;
        const rect = el.getBoundingClientRect();
        const { scaleX: sx, scaleY: sy } = scaleRef.current;
        const cssK = rect.width / Math.max(1, el.offsetWidth);
        const midStageX =
          ((e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left) /
          (sx * cssK);
        const midStageY =
          ((e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top) /
          (sy * cssK);

        const currentSel = clipsRef.current.find(
          (c) => c.id === (localSelectedIdRef.current ?? selectedIdRef.current)
        );
        let clip: TimelineClip | null = null;
        if (currentSel && !isBaseMediaClip(currentSel) && !currentSel.locked) {
          const t = currentSel.transform;
          if (
            midStageX >= t.x - 40 &&
            midStageX <= t.x + t.width + 40 &&
            midStageY >= t.y - 40 &&
            midStageY <= t.y + t.height + 40
          ) {
            clip = currentSel;
          }
        }
        if (!clip) {
          clip = findOverlayAtStagePoint(
            clipsRef.current,
            midStageX,
            midStageY,
            localSelectedIdRef.current
          );
        }
        // Not on an overlay: let the preview container handle pinch-zoom instead.
        if (!clip || clip.locked) return;

        localSelectedIdRef.current = clip.id;
        onSelectRef.current(clip.id, false);
        e.preventDefault();
        e.stopPropagation();
        lockScroll(true);
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        if (dist > 5) {
          setIsPinching(true);
          pinchRef.current = {
            clipId: clip.id,
            initDist: dist,
            initWidth: clip.transform.width,
            initHeight: clip.transform.height,
            initX: clip.transform.x,
            initY: clip.transform.y,
            lastWidth: clip.transform.width,
            lastHeight: clip.transform.height,
            lastX: clip.transform.x,
            lastY: clip.transform.y,
          };
        }
        return;
      }

      if (e.touches.length === 1) {
        const rect = el.getBoundingClientRect();
        const { scaleX: sx, scaleY: sy } = scaleRef.current;
        const cssK1 = rect.width / Math.max(1, el.offsetWidth);
        const stageX = (e.touches[0].clientX - rect.left) / (sx * cssK1);
        const stageY = (e.touches[0].clientY - rect.top) / (sy * cssK1);

        const hit = findOverlayAtStagePoint(
          clipsRef.current,
          stageX,
          stageY,
          localSelectedIdRef.current ?? selectedIdRef.current
        );

        if (hit) {
          lastBgTapRef.current = null;
          localSelectedIdRef.current = hit.id;
          onSelectRef.current(hit.id, false);
          setIsTouchActive(true);
          e.preventDefault();
          e.stopPropagation();
          lockScroll(true);
          touchDragRef.current = {
            clipId: hit.id,
            startClientX: e.touches[0].clientX,
            startClientY: e.touches[0].clientY,
            initX: hit.transform.x,
            initY: hit.transform.y,
            lastX: hit.transform.x,
            lastY: hit.transform.y,
            moved: false,
          };
        } else {
          // Background main video: single tap does NOT move/edit it; double tap selects main video
          e.preventDefault();
          e.stopPropagation();
          const now = Date.now();
          const prevTap = lastBgTapRef.current;
          if (
            prevTap &&
            now - prevTap.time < 340 &&
            Math.hypot(stageX - prevTap.x, stageY - prevTap.y) < 48
          ) {
            lastBgTapRef.current = null;
            const baseClip =
              clipsRef.current.find((c) => isBaseMediaClip(c) && !c.locked) ??
              null;
            if (baseClip) {
              localSelectedIdRef.current = baseClip.id;
              onSelectRef.current(baseClip.id, false);
            }
          } else {
            lastBgTapRef.current = { time: now, x: stageX, y: stageY };
          }
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (cropModeRef.current) {
        e.preventDefault();
        return;
      }

      const pinch = pinchRef.current;
      if (pinch && e.touches.length === 2) {
        e.preventDefault();
        e.stopPropagation();
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const ratio = dist / pinch.initDist;
        const newWidth = Math.max(40, Math.round(pinch.initWidth * ratio));
        const newHeight = Math.max(24, Math.round(pinch.initHeight * ratio));
        const dx = Math.round((newWidth - pinch.initWidth) / 2);
        const dy = Math.round((newHeight - pinch.initHeight) / 2);
        const newX = pinch.initX - dx;
        const newY = pinch.initY - dy;

        pinch.lastWidth = newWidth;
        pinch.lastHeight = newHeight;
        pinch.lastX = newX;
        pinch.lastY = newY;

        const node = stageRef.current?.findOne(`#ov-${pinch.clipId}`);
        if (node) {
          node.x(newX);
          node.y(newY);
          node.width(newWidth);
          node.height(newHeight);
          trRef.current?.forceUpdate();
          node.getLayer()?.batchDraw();
        }
        return;
      }

      const drag = touchDragRef.current;
      if (drag && e.touches.length === 1) {
        e.preventDefault();
        e.stopPropagation();
        const { scaleX: sx, scaleY: sy } = scaleRef.current;
        const cssK2 =
          el.getBoundingClientRect().width / Math.max(1, el.offsetWidth);
        const dx = (e.touches[0].clientX - drag.startClientX) / (sx * cssK2);
        const dy = (e.touches[0].clientY - drag.startClientY) / (sy * cssK2);
        if (Math.hypot(dx, dy) > 2) {
          drag.moved = true;
        }
        const newX = Math.round(drag.initX + dx);
        const newY = Math.round(drag.initY + dy);
        drag.lastX = newX;
        drag.lastY = newY;

        const node = stageRef.current?.findOne(`#ov-${drag.clipId}`);
        if (node) {
          node.x(newX);
          node.y(newY);
          trRef.current?.forceUpdate();
          node.getLayer()?.batchDraw();
        }
      }
    };

    const onTouchEnd = () => {
      lockScroll(false);
      setIsTouchActive(false);
      const pinch = pinchRef.current;
      if (pinch) {
        pinchRef.current = null;
        setIsPinching(false);
        onUpdateRef.current(pinch.clipId, {
          x: pinch.lastX,
          y: pinch.lastY,
          width: pinch.lastWidth,
          height: pinch.lastHeight,
        });
        return;
      }

      const drag = touchDragRef.current;
      if (drag) {
        touchDragRef.current = null;
        if (drag.moved) {
          onUpdateRef.current(drag.clipId, {
            x: drag.lastX,
            y: drag.lastY,
          });
        }
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: false, capture: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false, capture: true });
    el.addEventListener("touchend", onTouchEnd, { passive: false, capture: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: false, capture: true });
    return () => {
      lockScroll(false);
      el.removeEventListener("touchstart", onTouchStart, { capture: true });
      el.removeEventListener("touchmove", onTouchMove, { capture: true });
      el.removeEventListener("touchend", onTouchEnd, { capture: true });
      el.removeEventListener("touchcancel", onTouchEnd, { capture: true });
    };
  }, []);

  const commitCropFromRect = (
    clip: TimelineClip,
    rx: number,
    ry: number,
    rw: number,
    rh: number
  ) => {
    if (!onUpdateClipCrop) return;
    const bx = clip.transform.x;
    const by = clip.transform.y;
    const bw = Math.max(24, clip.transform.width);
    const bh = Math.max(24, clip.transform.height);

    const cx = Math.max(bx, Math.min(rx, bx + bw - 20));
    const cy = Math.max(by, Math.min(ry, by + bh - 20));
    const cw = Math.max(20, Math.min(rw, bx + bw - cx));
    const ch = Math.max(20, Math.min(rh, by + bh - cy));

    const cropLeft = Math.max(0, Math.min(90, Math.round(((cx - bx) / bw) * 100)));
    const cropTop = Math.max(0, Math.min(90, Math.round(((cy - by) / bh) * 100)));
    const cropRight = Math.max(
      0,
      Math.min(90, Math.round(((bx + bw - (cx + cw)) / bw) * 100))
    );
    const cropBottom = Math.max(
      0,
      Math.min(90, Math.round(((by + bh - (cy + ch)) / bh) * 100))
    );

    onUpdateClipCrop(clip.id, { cropTop, cropRight, cropBottom, cropLeft });
  };

  return (
    <div
      ref={containerRef}
      className="pointer-events-auto absolute inset-0 z-10 select-none touch-none"
      onContextMenu={(e) => e.preventDefault()}
      style={{
        width: displayWidth,
        height: displayHeight,
        touchAction: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
      }}
    >
      <Stage
        ref={stageRef}
        width={displayWidth}
        height={displayHeight}
        scaleX={scaleX}
        scaleY={scaleY}
        onMouseDown={(e) => {
          if (e.target === e.target.getStage()) {
            onSelectClip(null);
          }
        }}
      >
        <Layer>
          {clips.map((clip) => {
            const isSel = clip.id === selectedClipId;
            const isBase =
              (clip.kind === "video" || clip.kind === "image") &&
              !clip.trackId.startsWith("track-overlay");
            const setCursor = (c: string) => {
              const container = stageRef.current?.container();
              if (container) container.style.cursor = c;
            };
            return (
              <Rect
                key={clip.id}
                id={`ov-${clip.id}`}
                x={clip.transform.x}
                y={clip.transform.y}
                width={clip.transform.width}
                height={clip.transform.height}
                rotation={clip.transform.rotation}
                draggable={
                  !isCroppingMedia &&
                  !isTouchActive &&
                  !isPinching &&
                  !clip.locked &&
                  !isBase
                }
                stroke={
                  isSel
                    ? "#38BDF8"
                    : isBase
                    ? "rgba(0,0,0,0)"
                    : "rgba(255,255,255,0.22)"
                }
                strokeWidth={isSel ? 3 : 1}
                dash={isSel || isBase ? undefined : [6, 4]}
                fill={isBase ? "rgba(0,0,0,0)" : "rgba(56, 189, 248, 0.04)"}
                hitStrokeWidth={20}
                onMouseEnter={() =>
                  setCursor(isSel || !isBase ? "move" : "pointer")
                }
                onMouseLeave={() => setCursor("default")}
                onClick={() => {
                  if (!isBase) onSelectClip(clip.id, false);
                }}
                onDblClick={() => {
                  if (isBase) {
                    onSelectClip(clip.id, false);
                  } else {
                    onSelectClip(clip.id, true);
                  }
                }}
                onDragEnd={(e) => {
                  onUpdateClipTransform(clip.id, {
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
                  onUpdateClipTransform(clip.id, {
                    x: Math.round(node.x()),
                    y: Math.round(node.y()),
                    width: Math.max(40, Math.round(node.width() * sx)),
                    height: Math.max(24, Math.round(node.height() * sy)),
                    rotation: Math.round(node.rotation()),
                  });
                }}
              />
            );
          })}

          {isCroppingMedia && selectedClip && (
            <Rect
              id="crop-handle-box"
              x={
                selectedClip.transform.x +
                ((selectedClip.cropLeft ?? 0) / 100) *
                  selectedClip.transform.width
              }
              y={
                selectedClip.transform.y +
                ((selectedClip.cropTop ?? 0) / 100) *
                  selectedClip.transform.height
              }
              width={Math.max(
                24,
                selectedClip.transform.width *
                  (1 -
                    ((selectedClip.cropLeft ?? 0) +
                      (selectedClip.cropRight ?? 0)) /
                      100)
              )}
              height={Math.max(
                24,
                selectedClip.transform.height *
                  (1 -
                    ((selectedClip.cropTop ?? 0) +
                      (selectedClip.cropBottom ?? 0)) /
                      100)
              )}
              stroke="#F59E0B"
              strokeWidth={3}
              dash={[8, 4]}
              fill="rgba(245, 158, 11, 0.14)"
              hitStrokeWidth={28}
              draggable
              onDragEnd={(e) => {
                commitCropFromRect(
                  selectedClip,
                  e.target.x(),
                  e.target.y(),
                  e.target.width(),
                  e.target.height()
                );
              }}
              onTransformEnd={(e) => {
                const n = e.target;
                const sx = n.scaleX();
                const sy = n.scaleY();
                n.scaleX(1);
                n.scaleY(1);
                commitCropFromRect(
                  selectedClip,
                  n.x(),
                  n.y(),
                  n.width() * sx,
                  n.height() * sy
                );
              }}
            />
          )}

          <Transformer
            ref={trRef}
            rotateEnabled={!isCroppingMedia}
            keepRatio={false}
            anchorSize={isCroppingMedia ? 24 : 18}
            anchorCornerRadius={isCroppingMedia ? 12 : 9}
            padding={6}
            anchorStroke={isCroppingMedia ? "#F59E0B" : "#38BDF8"}
            anchorFill="#FFFFFF"
            borderStroke={isCroppingMedia ? "#F59E0B" : "#38BDF8"}
            borderStrokeWidth={2}
            boundBoxFunc={(oldBox, newBox) => {
              if (newBox.width < 24 || newBox.height < 18) return oldBox;
              return newBox;
            }}
          />
        </Layer>
      </Stage>
    </div>
  );
}
