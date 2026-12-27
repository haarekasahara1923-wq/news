import { describe, expect, it } from "vitest";
import {
  buildStarterVideoProject,
  VIDEO_TEMPLATE_PRESETS,
} from "@/lib/video-timeline/presets";

describe("Video Editor templates (Blank + V1-V12)", () => {
  it("places BLANK template first in VIDEO_TEMPLATE_PRESETS", () => {
    expect(VIDEO_TEMPLATE_PRESETS[0].id).toBe("BLANK");
    expect(VIDEO_TEMPLATE_PRESETS[1].id).toBe("V1");
    expect(VIDEO_TEMPLATE_PRESETS[VIDEO_TEMPLATE_PRESETS.length - 1].id).toBe("V12");
  });

  it("builds an empty editable canvas for BLANK template", () => {
    const proj = buildStarterVideoProject({ templateId: "BLANK", ratio: "9:16" });
    expect(proj.meta.templateId).toBe("BLANK");
    expect(proj.meta.channelName).toBe("");
    expect(proj.meta.tickerText).toBe("");
    expect(proj.clips).toHaveLength(0);
  });

  it("builds unlocked editable clips including Goonj channel pill for V1-V12", () => {
    for (let i = 1; i <= 12; i++) {
      const id = `V${i}`;
      const proj = buildStarterVideoProject({ templateId: id, ratio: "9:16" });
      expect(proj.meta.templateId).toBe(id);
      expect(proj.meta.channelName).toBe("");
      const channelClip = proj.clips.find((c) => c.id === "channel-1");
      const badgeClip = proj.clips.find((c) => c.id === "badge-1");
      const headlineClip = proj.clips.find((c) => c.id === "headline-1");
      expect(channelClip).toBeDefined();
      expect(channelClip?.text).toBe("Goonj");
      expect(channelClip?.locked).toBe(false);
      expect(badgeClip?.locked).toBe(false);
      expect(headlineClip?.locked).toBe(false);
    }
  });
});
