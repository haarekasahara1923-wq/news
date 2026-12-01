import { pgEnum } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["admin", "reporter"]);

export const userStatusEnum = pgEnum("user_status", [
  "pending",
  "active",
  "blocked",
  "rejected",
]);

export const submissionStatusEnum = pgEnum("submission_status", [
  "draft",
  "submitted",
  "under_review",
  "needs_changes",
  "approved",
  "published",
  "rejected",
]);

export const intakeSourceEnum = pgEnum("intake_source", [
  "portal",
  "quick_add",
  "share_target",
]);

export const mediaKindEnum = pgEnum("media_kind", [
  "image",
  "video",
  "audio",
  "pdf",
]);

export const renderStatusEnum = pgEnum("render_status", [
  "queued",
  "rendering",
  "uploading",
  "done",
  "failed",
  "cancelled",
]);
