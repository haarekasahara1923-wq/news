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
  onSelectClip: (id: string | null, openSettings?: boolean) => void;
  onUpdateClipTransform: (
    id: string,
    transform: Partial<TimelineClip["transform"]>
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
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

export default function KonvaPlayerOverlay({
  width,
  height,
  displayWidth,
  displayHeight,
  clips,
  selectedClipId,
  onSelectClip,
  onUpdateClipTransform,
}: KonvaPlayerOverlayProps) {
  const stageRef = useRef<Konva.Stage | null>(null);
  const trRef = useRef<Konva.Transformer | null>(null);
  const pinchRef = useRef<PinchState | null>(null);
  const touchDragRef = useRef<TouchDragState | null>(null);
  const [isPinching, setIsPinching] = useState(false);

  const scaleX = displayWidth / width;
  const scaleY = displayHeight / height;

  useEffect(() => {
    const stage = stageRef.current;
    if (stage) {
      stage.container().style.touchAction = "none";
    }
  }, []);

  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    if (!selectedClipId) {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      return;
    }
    const node = stage.findOne(`#ov-${selectedClipId}`);
    if (node) {
      tr.nodes([node]);
      tr.getLayer()?.batchDraw();
    } else {
      tr.nodes([]);
    }
  }, [selectedClipId, clips]);

  const handleStageTouchStart = (e: Konva.KonvaEventObject<TouchEvent>) => {
    const touches = e.evt.touches;
    if (touches.length === 2 && selectedClipId) {
      touchDragRef.current = null;
      const clip = clips.find((c) => c.id === selectedClipId);
      if (!clip || clip.locked) return;
      e.evt.preventDefault();
      const dist = getTouchDistance(touches[0], touches[1]);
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

    if (touches.length === 1) {
      const targetId = e.target.id?.() ?? "";
      if (targetId.startsWith("ov-")) {
        const clipId = targetId.slice(3);
        const clip = clips.find((c) => c.id === clipId);
        onSelectClip(clipId);
        if (clip && !clip.locked) {
          e.evt.preventDefault();
          touchDragRef.current = {
            clipId,
            startClientX: touches[0].clientX,
            startClientY: touches[0].clientY,
            initX: clip.transform.x,
            initY: clip.transform.y,
            lastX: clip.transform.x,
            lastY: clip.transform.y,
            moved: false,
          };
        }
        return;
      }

      if (e.target === e.target.getStage()) {
        onSelectClip(null);
      }
    }
  };

  const handleStageTouchMove = (e: Konva.KonvaEventObject<TouchEvent>) => {
    const touches = e.evt.touches;
    const pinch = pinchRef.current;
    if (pinch && touches.length === 2) {
      e.evt.preventDefault();
      const dist = getTouchDistance(touches[0], touches[1]);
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
    if (drag && touches.length === 1) {
      e.evt.preventDefault();
      const dx = (touches[0].clientX - drag.startClientX) / scaleX;
      const dy = (touches[0].clientY - drag.startClientY) / scaleY;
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

  const handleStageTouchEnd = () => {
    const pinch = pinchRef.current;
    if (pinch) {
      pinchRef.current = null;
      setIsPinching(false);
      onUpdateClipTransform(pinch.clipId, {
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
        onUpdateClipTransform(drag.clipId, {
          x: drag.lastX,
          y: drag.lastY,
        });
      }
    }
  };

  return (
    <div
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
        onTouchStart={handleStageTouchStart}
        onTouchMove={handleStageTouchMove}
        onTouchEnd={handleStageTouchEnd}
        onTouchCancel={handleStageTouchEnd}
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
                // Desktop mouse drag (touch drag is handled directly by handleStageTouchMove)
                draggable={!isPinching && !clip.locked && (isSel || !isBase)}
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
                onClick={() => onSelectClip(clip.id)}
                onTap={() => onSelectClip(clip.id)}
                onDblClick={() => onSelectClip(clip.id, true)}
                onDblTap={() => onSelectClip(clip.id, true)}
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
          <Transformer
            ref={trRef}
            rotateEnabled
            anchorSize={18}
            anchorCornerRadius={9}
            padding={6}
            borderStroke="#38BDF8"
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
