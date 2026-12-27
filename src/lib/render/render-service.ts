import path from "path";
import os from "os";
import fs from "fs";
import { and, eq, inArray, lt } from "drizzle-orm";
import { del } from "@vercel/blob";
import {
  addBundleToSandbox,
  createSandbox,
  renderMediaOnVercel,
  renderStillOnVercel,
  uploadToVercelBlob,
} from "@remotion/vercel";
import { Sandbox } from "@vercel/sandbox";
import { PutObjectCommand, CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand } from "@aws-sdk/client-s3";
import { getDb, notifications, renderExports, renderJobs } from "@/db";
import { configureCloudinary } from "@/lib/cloudinary";
import { getServerEnv } from "@/lib/env";
import { buildR2PublicUrl, getR2Client, getR2Config } from "@/lib/r2";
import { getExportDimensions, resolveExportQuality } from "@/lib/render/quality";
import { getDimensions, type AspectRatio } from "@/remotion/types";

let cachedBundleDir: string | null = null;

async function getRemotionBundleDir(): Promise<string> {
  if (cachedBundleDir && fs.existsSync(/*turbopackIgnore: true*/ cachedBundleDir)) {
    return cachedBundleDir;
  }
  const prebuiltDir = path.join(process.cwd(), ".remotion-bundle");
  if (fs.existsSync(/*turbopackIgnore: true*/ path.join(prebuiltDir, "index.html"))) {
    cachedBundleDir = prebuiltDir;
    return prebuiltDir;
  }
  const { bundle } = await import("@remotion/bundler");
  const outDir = path.join(os.tmpdir(), "goonj-remotion-bundle");
  const entryPoint = path.join(process.cwd(), "src", "remotion", "index.ts");
  cachedBundleDir = await bundle({
    entryPoint,
    outDir,
  });
  return cachedBundleDir;
}

export function buildExportFileName(
  slug: string,
  ratio: string,
  format: string
): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const cleanSlug = slug
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "news";
  const cleanRatio = ratio.replace(":", "x");
  return `goonj_${dateStr}_${cleanSlug}_${cleanRatio}.${format}`;
}

export async function transferBlobToCloudinaryAndCleanup(options: {
  jobId: string;
  blobUrl: string;
  bytes?: number;
}) {
  const db = getDb();
  const env = getServerEnv();
  const [job] = await db
    .select()
    .from(renderJobs)
    .where(eq(renderJobs.id, options.jobId))
    .limit(1);

  if (!job) throw new Error("Render job not found");

  await db
    .update(renderJobs)
    .set({
      status: "uploading",
      progress: 92,
      blobUrl: options.blobUrl,
      updatedAt: new Date(),
    })
    .where(eq(renderJobs.id, job.id));

  const dims = getDimensions(job.aspectRatio as AspectRatio);
  const qualityPreset = resolveExportQuality(job.inputPropsJson?.exportQuality);
  const scaledDims =
    job.kind === "video" && job.inputPropsJson?.exportQuality
      ? getExportDimensions(job.aspectRatio as AspectRatio, qualityPreset.id)
      : dims;
  const slug = String(job.inputPropsJson?.headline ?? job.compositionId);
  const qualityTag =
    job.kind === "video" && job.inputPropsJson?.exportQuality
      ? `${job.aspectRatio}_${qualityPreset.id}`
      : job.aspectRatio;
  const fileName = buildExportFileName(slug, qualityTag, job.format);

  let finalDownloadUrl = "";
  let finalPublicId = "";
  let finalBytes: number | null = options.bytes ?? null;
  let finalWidth: number | null = scaledDims.width;
  let finalHeight: number | null = scaledDims.height;
  let finalDuration: string | null = null;

  if (job.kind === "video") {
    const blobRes = await fetch(options.blobUrl);
    if (!blobRes.ok) {
      throw new Error(`Failed to fetch rendered video blob (${blobRes.status})`);
    }
    const buf = Buffer.from(await blobRes.arrayBuffer());
    const { bucketName } = getR2Config();
    const r2Key = `exports/${job.id}/${fileName}`;
    const r2Client = getR2Client();
    const contentDisposition = `attachment; filename="${fileName}"`;
    const partSize = 16 * 1024 * 1024;

    if (buf.byteLength > 64 * 1024 * 1024) {
      const created = await r2Client.send(
        new CreateMultipartUploadCommand({
          Bucket: bucketName,
          Key: r2Key,
          ContentType: "video/mp4",
          ContentDisposition: contentDisposition,
        })
      );
      if (!created.UploadId) {
        throw new Error("R2 multipart upload did not return UploadId");
      }
      const parts: Array<{ PartNumber: number; ETag: string }> = [];
      let partNumber = 1;
      for (let offset = 0; offset < buf.byteLength; offset += partSize) {
        const chunk = buf.subarray(offset, Math.min(offset + partSize, buf.byteLength));
        const up = await r2Client.send(
          new UploadPartCommand({
            Bucket: bucketName,
            Key: r2Key,
            UploadId: created.UploadId,
            PartNumber: partNumber,
            Body: chunk,
          })
        );
        if (!up.ETag) throw new Error("R2 UploadPart missing ETag");
        parts.push({ PartNumber: partNumber, ETag: up.ETag });
        partNumber += 1;
      }
      await r2Client.send(
        new CompleteMultipartUploadCommand({
          Bucket: bucketName,
          Key: r2Key,
          UploadId: created.UploadId,
          MultipartUpload: { Parts: parts },
        })
      );
    } else {
      await r2Client.send(
        new PutObjectCommand({
          Bucket: bucketName,
          Key: r2Key,
          Body: buf,
          ContentType: "video/mp4",
          ContentDisposition: contentDisposition,
        })
      );
    }

    finalDownloadUrl = buildR2PublicUrl(r2Key);
    finalPublicId = r2Key;
    finalBytes = buf.byteLength;
  } else {
    const { cloudinary } = configureCloudinary();
    const resourceType = job.kind === "video" ? "video" : "image";
    const folder = `${env.CLOUDINARY_FOLDER}/exports/${job.id}`;

    const uploadRes = await cloudinary.uploader.upload(options.blobUrl, {
      folder,
      resource_type: resourceType,
      public_id: `render_${job.id.slice(0, 8)}`,
      overwrite: true,
    });

    if (!uploadRes?.secure_url) {
      throw new Error("Cloudinary upload verification failed");
    }

    finalDownloadUrl = uploadRes.secure_url;
    finalPublicId = uploadRes.public_id;
    finalBytes = uploadRes.bytes ?? options.bytes ?? null;
    finalWidth = uploadRes.width ?? dims.width;
    finalHeight = uploadRes.height ?? dims.height;
    finalDuration =
      typeof uploadRes.duration === "number"
        ? String(uploadRes.duration)
        : null;
  }

  // Delete temporary Vercel Blob after storage copy is verified
  if (env.BLOB_READ_WRITE_TOKEN) {
    try {
      await del(options.blobUrl, { token: env.BLOB_READ_WRITE_TOKEN });
    } catch (err) {
      console.warn("Failed to delete temp Vercel Blob:", err);
    }
  }

  const [exportRow] = await db
    .insert(renderExports)
    .values({
      renderJobId: job.id,
      projectId: job.projectId,
      fileName,
      format: job.format,
      cloudinaryPublicId: finalPublicId,
      downloadUrl: finalDownloadUrl,
      bytes: finalBytes,
      width: finalWidth,
      height: finalHeight,
      durationSec: finalDuration,
    })
    .returning();

  await db
    .update(renderJobs)
    .set({
      status: "done",
      progress: 100,
      blobUrl: null,
      finishedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(renderJobs.id, job.id));

  if (job.createdBy) {
    await db.insert(notifications).values({
      userId: job.createdBy,
      type: "render_done",
      title: "Render Complete",
      body: `${fileName} is ready to download.`,
      linkUrl: "/admin/flyer-studio",
    });
  }

  return exportRow;
}

export async function startSandboxRender(jobId: string) {
  const db = getDb();
  const env = getServerEnv();
  if (!env.BLOB_READ_WRITE_TOKEN) {
    throw new Error("BLOB_READ_WRITE_TOKEN is required for Vercel Sandbox renders");
  }

  const [job] = await db
    .select()
    .from(renderJobs)
    .where(eq(renderJobs.id, jobId))
    .limit(1);

  if (!job) throw new Error("Render job not found");
  if (job.status === "cancelled") return;

  await db
    .update(renderJobs)
    .set({
      status: "rendering",
      progress: 10,
      startedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(renderJobs.id, job.id));

  try {
    const bundleDir = await getRemotionBundleDir();
    const sandbox = await createSandbox({
      onProgress: async ({ progress }) => {
        const pct = Math.min(25, 10 + Math.round(progress * 15));
        await db
          .update(renderJobs)
          .set({ progress: pct, updatedAt: new Date() })
          .where(eq(renderJobs.id, job.id));
      },
    });

    await sandbox.mkDir("remotion-bundle").catch(() => {});
    await addBundleToSandbox({ sandbox, bundleDir });

    const blobPath = `tmp-renders/${job.id}.${job.format}`;
    const inputProps = job.inputPropsJson ?? {};

    if (job.kind === "video") {
      const qualityPreset = resolveExportQuality(
        job.inputPropsJson?.exportQuality
      );
      const { sandboxId, cmdId } = await renderMediaOnVercel({
        sandbox,
        compositionId: job.compositionId,
        inputProps,
        codec: "h264",
        audioCodec: "aac",
        concurrency: 1,
        offthreadVideoCacheSizeInBytes: 512 * 1024 * 1024,
        offthreadVideoThreads: 2,
        x264Preset: "veryfast",
        crf: qualityPreset.crf,
        scale: qualityPreset.scale,
        detached: true,
        vercelBlob: {
          blobPath,
          blobToken: env.BLOB_READ_WRITE_TOKEN,
          access: "public",
        },
      });

      const resolvedSandboxId =
        sandboxId ||
        (sandbox as unknown as { name?: string; id?: string }).name ||
        (sandbox as unknown as { id?: string }).id ||
        null;

      await db
        .update(renderJobs)
        .set({
          sandboxId: resolvedSandboxId,
          renderId: cmdId,
          progress: 30,
          updatedAt: new Date(),
        })
        .where(eq(renderJobs.id, job.id));
    } else {
      const imageFormat = job.format === "jpg" ? "jpeg" : "png";
      const { sandboxFilePath, contentType } = await renderStillOnVercel({
        sandbox,
        compositionId: job.compositionId,
        inputProps,
        imageFormat,
      });

      const blob = await uploadToVercelBlob({
        sandbox,
        sandboxFilePath,
        blobPath,
        contentType,
        blobToken: env.BLOB_READ_WRITE_TOKEN,
        access: "public",
      });

      await transferBlobToCloudinaryAndCleanup({
        jobId: job.id,
        blobUrl: blob.url,
        bytes: blob.size,
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sandbox render failed";
    await db
      .update(renderJobs)
      .set({
        status: "failed",
        errorMessage: message,
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(renderJobs.id, job.id));
    throw err;
  }
}

interface SandboxProgress {
  stage: string;
  overallProgress?: number;
  url?: string;
  size?: number;
  message?: string;
}

async function collectLogTail(
  command: { logs: (opts?: { signal?: AbortSignal }) => AsyncIterable<{ data: string }> },
  maxMs = 2500
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), maxMs);
  let text = "";
  try {
    for await (const log of command.logs({ signal: controller.signal })) {
      text += log.data;
      if (text.length > 20000) text = text.slice(-8000);
    }
  } catch {
    // aborted by timeout or stream closed — use whatever we collected
  } finally {
    clearTimeout(timer);
  }
  return text.trim().split("\n").slice(-12).join("\n").slice(-1500);
}

async function getCompatRenderProgress(
  sandboxName: string,
  cmdId: string
): Promise<SandboxProgress> {
  let sandbox: Sandbox;
  try {
    sandbox = await Sandbox.get({ name: sandboxName });
  } catch {
    return { stage: "expired" };
  }

  let command;
  try {
    command = await sandbox.getCommand(cmdId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("sandbox_stopped") || msg.includes("no longer available")) {
      return { stage: "expired" };
    }
    return { stage: "error", message: msg, overallProgress: 1 };
  }

  let buffer: Buffer | null = null;
  try {
    buffer = await sandbox.readFileToBuffer({ path: "progress.json" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("sandbox_stopped") || msg.includes("no longer available")) {
      return { stage: "expired" };
    }
    return { stage: "error", message: msg, overallProgress: 1 };
  }

  if (!buffer) {
    if (command.exitCode === null) {
      return { stage: "starting", overallProgress: 0 };
    }
    const stderr = await command.stderr().catch(() => "");
    const stdout = await command.stdout().catch(() => "");
    return {
      stage: "error",
      message: [stderr, stdout].filter(Boolean).join(" ") || `Render exited (${command.exitCode})`,
      overallProgress: 1,
    };
  }

  let progress: SandboxProgress;
  try {
    progress = JSON.parse(buffer.toString("utf-8")) as SandboxProgress;
  } catch {
    return {
      stage: "error",
      message: "Could not parse the render progress file.",
      overallProgress: 1,
    };
  }

  if (command.exitCode !== null && command.exitCode !== 0) {
    const stderr = await command.stderr().catch(() => "");
    const stdout = await command.stdout().catch(() => "");
    return {
      stage: "error",
      message: [stderr, stdout].filter(Boolean).join(" ") || `Render exited (${command.exitCode})`,
      overallProgress: 1,
    };
  }

  return progress;
}

export async function pollAndUpdateRenderJob(jobId: string) {
  const db = getDb();
  const [job] = await db
    .select()
    .from(renderJobs)
    .where(eq(renderJobs.id, jobId))
    .limit(1);

  if (!job) return null;
  if (job.status !== "rendering" || !job.sandboxId || !job.renderId) {
    return job;
  }

  const progress = await getCompatRenderProgress(job.sandboxId, job.renderId);

  // Stall watchdog: browser/composition stages should finish within 4 minutes.
  // If not, fail the job with the sandbox log tail so the real cause is visible.
  const PRE_RENDER_STAGES = ["starting", "opening-browser", "selecting-composition"];
  const startedMs = (job.startedAt ?? job.createdAt).getTime();
  const elapsedMs = Date.now() - startedMs;
  if (
    (progress.stage === "starting" && elapsedMs > 60 * 1000) ||
    (PRE_RENDER_STAGES.includes(progress.stage) && elapsedMs > 2.5 * 60 * 1000)
  ) {
    let logTail = "";
    try {
      const sb = await Sandbox.get({ name: job.sandboxId });
      const cmd = await sb.getCommand(job.renderId);
      logTail = await collectLogTail(cmd);
    } catch (err) {
      logTail = `(could not read sandbox logs: ${err instanceof Error ? err.message : String(err)})`;
    }
    await db
      .update(renderJobs)
      .set({
        status: "failed",
        errorMessage: `Render stalled at stage "${progress.stage}" for over 4 minutes. Sandbox log: ${logTail || "(empty)"}`,
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(renderJobs.id, job.id));
    const [stalled] = await db
      .select()
      .from(renderJobs)
      .where(eq(renderJobs.id, job.id))
      .limit(1);
    return stalled ?? job;
  }

  if (progress.stage === "done" && progress.url) {
    await transferBlobToCloudinaryAndCleanup({
      jobId: job.id,
      blobUrl: progress.url,
      bytes: progress.size,
    });
  } else if (progress.stage === "error") {
    await db
      .update(renderJobs)
      .set({
        status: "failed",
        errorMessage: progress.message ?? "Render failed in sandbox",
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(renderJobs.id, job.id));
  } else if (progress.stage === "expired") {
    await db
      .update(renderJobs)
      .set({
        status: "failed",
        errorMessage: "Vercel Sandbox expired before render completed",
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(renderJobs.id, job.id));
  } else {
    const rawOverall = Math.max(0, Math.min(1, progress.overallProgress ?? 0));
    const pct =
      progress.stage === "uploading"
        ? 91
        : Math.min(90, 30 + Math.round(rawOverall * 60));
    await db
      .update(renderJobs)
      .set({
        status: progress.stage === "uploading" ? "uploading" : "rendering",
        progress: pct,
        updatedAt: new Date(),
      })
      .where(eq(renderJobs.id, job.id));
  }

  const [updated] = await db
    .select()
    .from(renderJobs)
    .where(eq(renderJobs.id, job.id))
    .limit(1);
  return Object.assign(updated ?? job, { stage: progress.stage });
}

/**
 * Reconciles stuck render jobs older than 15 minutes and cleans up orphaned blobs.
 */
export async function reconcileStuckRenderJobs(): Promise<number> {
  const db = getDb();
  const staleCutoff = new Date(Date.now() - 15 * 60 * 1000);

  const stuckJobs = await db
    .select()
    .from(renderJobs)
    .where(
      and(
        inArray(renderJobs.status, ["queued", "rendering", "uploading"]),
        lt(renderJobs.updatedAt, staleCutoff)
      )
    );

  let reconciled = 0;
  for (const job of stuckJobs) {
    if (job.status === "rendering" && job.sandboxId && job.renderId) {
      await pollAndUpdateRenderJob(job.id);
    } else {
      if (job.blobUrl && process.env.BLOB_READ_WRITE_TOKEN) {
        try {
          await del(job.blobUrl, { token: process.env.BLOB_READ_WRITE_TOKEN });
        } catch {
          // ignore cleanup failure
        }
      }
      await db
        .update(renderJobs)
        .set({
          status: "failed",
          errorMessage: "Reconciled: job timed out",
          blobUrl: null,
          finishedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(renderJobs.id, job.id));
    }
    reconciled += 1;
  }

  return reconciled;
}
