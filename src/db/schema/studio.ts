import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  numeric,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { renderStatusEnum } from "./enums";
import { users } from "./users";
import { brandSnapshots } from "./branding";
import { mediaAssets, newsSubmissions } from "./submissions";

export const templates = pgTable(
  "templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 32 }).notNull().unique(),
    name: varchar("name", { length: 120 }).notNull(),
    kind: varchar("kind", { length: 24 }).notNull(), // video | flyer | thumbnail
    isSystem: boolean("is_system").notNull().default(true),
    status: varchar("status", { length: 24 }).notNull().default("published"),
    activeVersionId: uuid("active_version_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("templates_kind_idx").on(table.kind)]
);

export const templateVersions = pgTable("template_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  templateId: uuid("template_id")
    .notNull()
    .references(() => templates.id, { onDelete: "cascade" }),
  version: integer("version").notNull().default(1),
  configJson: jsonb("config_json").$type<Record<string, unknown>>().notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    submissionId: uuid("submission_id").references(() => newsSubmissions.id, {
      onDelete: "set null",
    }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 240 }).notNull(),
    slug: varchar("slug", { length: 160 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("draft"),
    activeStep: integer("active_step").notNull().default(1),
    templateId: uuid("template_id").references(() => templates.id, {
      onDelete: "set null",
    }),
    brandSnapshotId: uuid("brand_snapshot_id").references(() => brandSnapshots.id, {
      onDelete: "set null",
    }),
    language: varchar("language", { length: 16 }).notNull().default("hi"),
    tone: varchar("tone", { length: 24 }).notNull().default("serious"),
    textData: jsonb("text_data").$type<Record<string, unknown>>().default({}),
    blurKeyframes: jsonb("blur_keyframes")
      .$type<Array<Record<string, unknown>>>()
      .default([]),
    safetyApproved: boolean("safety_approved").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("projects_status_idx").on(table.status),
    index("projects_created_idx").on(table.createdAt),
  ]
);

export const scenes = pgTable(
  "scenes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull().default(0),
    mediaAssetId: uuid("media_asset_id").references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    trimStartSec: numeric("trim_start_sec", { precision: 8, scale: 2 }).default("0"),
    trimEndSec: numeric("trim_end_sec", { precision: 8, scale: 2 }),
    durationSec: numeric("duration_sec", { precision: 8, scale: 2 }).default("5"),
    photoHoldSec: numeric("photo_hold_sec", { precision: 8, scale: 2 }).default("4"),
    kenBurnsPreset: varchar("ken_burns_preset", { length: 32 }).default("zoom_in"),
    transition: varchar("transition", { length: 32 }).default("fade"),
    caption: text("caption").default(""),
    fitMode: varchar("fit_mode", { length: 16 }).notNull().default("fit"),
    originalVolume: numeric("original_volume", { precision: 4, scale: 2 }).default("0.8"),
    mediaLabel: varchar("media_label", { length: 32 }).default("none"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("scenes_project_idx").on(table.projectId, table.orderIndex)]
);

export const voiceTracks = pgTable("voice_tracks", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  sceneId: uuid("scene_id").references(() => scenes.id, { onDelete: "set null" }),
  mediaAssetId: uuid("media_asset_id")
    .notNull()
    .references(() => mediaAssets.id, { onDelete: "cascade" }),
  cleanedAssetId: uuid("cleaned_asset_id").references(() => mediaAssets.id, {
    onDelete: "set null",
  }),
  musicTrackId: uuid("music_track_id"),
  musicVolume: numeric("music_volume", { precision: 4, scale: 2 }).default("0.2"),
  duckingEnabled: boolean("ducking_enabled").notNull().default(true),
  lufsNormalized: boolean("lufs_normalized").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const subtitles = pgTable("subtitles", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  voiceTrackId: uuid("voice_track_id").references(() => voiceTracks.id, {
    onDelete: "set null",
  }),
  language: varchar("language", { length: 16 }).notNull().default("hi"),
  segments: jsonb("segments").$type<Array<Record<string, unknown>>>().default([]),
  burnIn: boolean("burn_in").notNull().default(true),
  humanReviewed: boolean("human_reviewed").notNull().default(false),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const renderJobs = pgTable(
  "render_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    brandSnapshotId: uuid("brand_snapshot_id").references(() => brandSnapshots.id, {
      onDelete: "set null",
    }),
    templateVersionId: uuid("template_version_id").references(
      () => templateVersions.id,
      { onDelete: "set null" }
    ),
    compositionId: varchar("composition_id", { length: 64 }).notNull(),
    kind: varchar("kind", { length: 24 }).notNull(), // video | flyer | thumbnail
    aspectRatio: varchar("aspect_ratio", { length: 16 }).notNull(), // 9:16 | 16:9 | 1:1 | 4:5
    format: varchar("format", { length: 12 }).notNull().default("mp4"), // mp4 | png | jpg
    idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull().unique(),
    status: renderStatusEnum("status").notNull().default("queued"),
    progress: integer("progress").notNull().default(0),
    sandboxId: varchar("sandbox_id", { length: 128 }),
    renderId: varchar("render_id", { length: 128 }),
    blobUrl: text("blob_url"),
    errorMessage: text("error_message"),
    inputPropsJson: jsonb("input_props_json").$type<Record<string, unknown>>(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("render_jobs_status_idx").on(table.status),
    index("render_jobs_project_idx").on(table.projectId),
  ]
);

export const renderExports = pgTable(
  "exports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    renderJobId: uuid("render_job_id")
      .notNull()
      .references(() => renderJobs.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    fileName: varchar("file_name", { length: 200 }).notNull(),
    format: varchar("format", { length: 12 }).notNull(),
    cloudinaryPublicId: text("cloudinary_public_id").notNull(),
    downloadUrl: text("download_url").notNull(),
    bytes: integer("bytes"),
    width: integer("width"),
    height: integer("height"),
    durationSec: numeric("duration_sec", { precision: 10, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("exports_job_idx").on(table.renderJobId)]
);
