import { describe, expect, it } from "vitest";
import {
  extractProjectPreview,
  type RecentVideoRow,
} from "@/components/video-timeline/ProjectPanels";

describe("Your Work Library preview extractor", () => {
  it("extracts base video clip preview URL and duration", () => {
    const row: RecentVideoRow = {
      id: "vp-1",
      ratio: "9:16",
      templateId: "V1",
      updatedAt: "2026-12-27T10:00:00Z",
      json: {
        meta: { title: "Breaking News", durationSec: 18, background: "#111827" },
        clips: [
          {
            kind: "video",
            trackId: "track-video",
            sourceUrl: "https://cdn.example.com/raw.mp4",
            proxyUrl: "https://cdn.example.com/proxy.mp4",
            startSec: 0,
            durationSec: 18,
          },
        ],
      },
    };
    const preview = extractProjectPreview(row);
    expect(preview.mediaKind).toBe("video");
    expect(preview.mediaUrl).toBe("https://cdn.example.com/proxy.mp4");
    expect(preview.durationSec).toBe(18);
  });

  it("extracts image clip preview when base clip is an image", () => {
    const row: RecentVideoRow = {
      id: "vp-2",
      ratio: "16:9",
      templateId: "V1",
      json: {
        meta: { title: "Photo Story", background: "#000000" },
        clips: [
          {
            kind: "image",
            trackId: "track-video",
            sourceUrl: "https://cdn.example.com/photo.jpg",
            startSec: 0,
            durationSec: 7,
          },
        ],
      },
    };
    const preview = extractProjectPreview(row);
    expect(preview.mediaKind).toBe("image");
    expect(preview.mediaUrl).toBe("https://cdn.example.com/photo.jpg");
    expect(preview.durationSec).toBe(7);
  });

  it("falls back to text/headline preview when no media clip exists", () => {
    const row: RecentVideoRow = {
      id: "vp-3",
      ratio: "1:1",
      templateId: "V1",
      json: {
        meta: { title: "Text Bulletin", background: "#1e293b", durationSec: 5 },
        clips: [
          {
            kind: "text",
            trackId: "track-overlay-1",
            text: "Aaj ki badi khabar",
            startSec: 0,
            durationSec: 5,
          },
        ],
      },
    };
    const preview = extractProjectPreview(row);
    expect(preview.mediaKind).toBe("text");
    expect(preview.mediaUrl).toBeNull();
    expect(preview.headlineText).toBe("Aaj ki badi khabar");
    expect(preview.backgroundColor).toBe("#1e293b");
  });
});
