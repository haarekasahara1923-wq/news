import type { GoonjVideoProject, TimelineClip } from "./types";

export function buildCloudinaryProxyUrl(url: string, proxyWidth = 720): string {
  if (!url) return "";
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return url;
  }
  if (url.includes(`/w_${proxyWidth}`)) return url;
  if (url.includes("/video/upload/")) {
    const afterUpload = url.split("/video/upload/")[1] ?? "";
    // Avoid double-transforming URLs that already have Cloudinary transforms
    if (afterUpload && !afterUpload.startsWith("v") && afterUpload.includes("/")) {
      return url;
    }
    return url.replace(
      "/video/upload/",
      `/video/upload/w_${proxyWidth},vc_h264,ac_aac,f_mp4/`
    );
  }
  return url.replace("/upload/", `/upload/w_${proxyWidth},q_auto,f_auto/`);
}

export function recomputeProjectDuration(
  project: GoonjVideoProject
): GoonjVideoProject {
  if (project.clips.length === 0) {
    return {
      ...project,
      meta: {
        ...project.meta,
        durationSec: 1,
      },
    };
  }
  const maxEnd = project.clips.reduce(
    (acc, c) => Math.max(acc, c.startSec + c.durationSec),
    1
  );
  return {
    ...project,
    meta: {
      ...project.meta,
      durationSec: Number(Math.max(1, maxEnd).toFixed(2)),
    },
  };
}

export function snapTime(
  targetSec: number,
  candidates: number[],
  thresholdSec = 0.25
): { snappedSec: number; snappedTo: number | null } {
  let best = targetSec;
  let bestDist = thresholdSec;
  let matched: number | null = null;
  for (const c of candidates) {
    const d = Math.abs(c - targetSec);
    if (d <= bestDist) {
      bestDist = d;
      best = c;
      matched = c;
    }
  }
  return { snappedSec: Number(Math.max(0, best).toFixed(2)), snappedTo: matched };
}

export function trimClip(
  project: GoonjVideoProject,
  clipId: string,
  edge: "start" | "end",
  newTimeSec: number
): GoonjVideoProject {
  const nextClips = project.clips.map((c) => {
    if (c.id !== clipId || c.locked) return c;
    const minDur = 0.4;
    if (edge === "start") {
      const endSec = c.startSec + c.durationSec;
      const clampedStart = Math.max(0, Math.min(newTimeSec, endSec - minDur));
      const delta = clampedStart - c.startSec;
      return {
        ...c,
        startSec: Number(clampedStart.toFixed(2)),
        durationSec: Number((endSec - clampedStart).toFixed(2)),
        trimInSec: Number(Math.max(0, c.trimInSec + delta).toFixed(2)),
      };
    }
    const clampedEnd = Math.max(c.startSec + minDur, newTimeSec);
    return {
      ...c,
      durationSec: Number((clampedEnd - c.startSec).toFixed(2)),
    };
  });

  return recomputeProjectDuration({ ...project, clips: nextClips });
}

export function splitClipAtTime(
  project: GoonjVideoProject,
  clipId: string,
  splitSec: number
): GoonjVideoProject {
  const target = project.clips.find((c) => c.id === clipId);
  if (!target || target.locked) return project;

  const endSec = target.startSec + target.durationSec;
  if (splitSec <= target.startSec + 0.25 || splitSec >= endSec - 0.25) {
    return project;
  }

  const leftDur = Number((splitSec - target.startSec).toFixed(2));
  const rightDur = Number((endSec - splitSec).toFixed(2));

  const leftClip: TimelineClip = {
    ...target,
    durationSec: leftDur,
  };
  const rightClip: TimelineClip = {
    ...target,
    id: `${target.id}-part-${Date.now().toString(36)}`,
    name: `${target.name} (2)`,
    startSec: Number(splitSec.toFixed(2)),
    durationSec: rightDur,
    trimInSec: Number((target.trimInSec + leftDur * target.speed).toFixed(2)),
  };

  const nextClips = project.clips.flatMap((c) =>
    c.id === clipId ? [leftClip, rightClip] : [c]
  );

  return recomputeProjectDuration({ ...project, clips: nextClips });
}

export function deleteClip(
  project: GoonjVideoProject,
  clipId: string,
  ripple = false
): GoonjVideoProject {
  const target = project.clips.find((c) => c.id === clipId);
  if (!target || target.locked) return project;

  let nextClips = project.clips.filter((c) => c.id !== clipId);
  if (ripple) {
    nextClips = nextClips.map((c) => {
      if (c.trackId === target.trackId && c.startSec > target.startSec) {
        return {
          ...c,
          startSec: Number(Math.max(0, c.startSec - target.durationSec).toFixed(2)),
        };
      }
      return c;
    });
  }

  return recomputeProjectDuration({ ...project, clips: nextClips });
}

export function duplicateClip(
  project: GoonjVideoProject,
  clipId: string
): GoonjVideoProject {
  const target = project.clips.find((c) => c.id === clipId);
  if (!target) return project;

  const copy: TimelineClip = {
    ...target,
    id: `${target.kind}-${Date.now().toString(36)}`,
    name: `${target.name} Copy`,
    startSec: Number((target.startSec + target.durationSec).toFixed(2)),
  };

  return recomputeProjectDuration({
    ...project,
    clips: [...project.clips, copy],
  });
}
