"use client";

import React, { useEffect, useRef } from "react";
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

  const scaleX = displayWidth / width;
  const scaleY = displayHeight / height;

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

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-10"
      style={{ width: displayWidth, height: displayHeight }}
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
                // Base media is only draggable once selected so a stray drag
                // never moves the full-frame video by accident.
                draggable={!clip.locked && (isSel || !isBase)}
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
