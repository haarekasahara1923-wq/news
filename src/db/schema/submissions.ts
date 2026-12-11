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
import {
  intakeSourceEnum,
  mediaKindEnum,
  submissionStatusEnum,
} from "./enums";
import { users } from "./users";

export interface PublishedLinks {
  youtube?: string;
  instagram?: string;
  facebook?: string;
}

export const newsSubmissions = pgTable(
  "news_submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    intakeSource: intakeSourceEnum("intake_source").notNull().default("portal"),
    headline: varchar("headline", { length: 240 }).notNull(),
    whatFact: text("what_fact").default(""),
    whereFact: text("where_fact").default(""),
    whenFact: text("when_fact").default(""),
    whoFact: text("who_fact").default(""),
    details: text("details").default(""),
    sourceInfo: text("source_info").default(""),
    category: varchar("category", { length: 80 }).default("General"),
    location: varchar("location", { length: 140 }).default(""),
    consentGiven: boolean("consent_given").notNull().default(false),
    status: submissionStatusEnum("status").notNull().default("draft"),
    adminNote: text("admin_note"),
    publishedLinks: jsonb("published_links").$type<PublishedLinks>().default({}),
    reviewedBy: uuid("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("submissions_reporter_idx").on(table.reporterId),
    index("submissions_status_idx").on(table.status),
    index("submissions_created_idx").on(table.createdAt),
  ]
);

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    submissionId: uuid("submission_id").references(() => newsSubmissions.id, {
      onDelete: "cascade",
    }),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: mediaKindEnum("kind").notNull(),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    cloudinaryPublicId: text("cloudinary_public_id").notNull().default(""),
    r2Key: text("r2_key"),
    mimeType: varchar("mime_type", { length: 120 }),
    originalUrl: text("original_url").notNull(),
    playbackUrl: text("playback_url"),
    parentAssetId: uuid("parent_asset_id"),
    enhancementType: varchar("enhancement_type", { length: 40 })
      .notNull()
      .default("original"),
    width: integer("width"),
    height: integer("height"),
    durationSec: numeric("duration_sec", { precision: 10, scale: 2 }),
    bytes: integer("bytes"),
    focalPoint: jsonb("focal_point")
      .$type<{ x: number; y: number }>()
      .default({ x: 0.5, y: 0.5 }),
    isPrivate: boolean("is_private").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("media_assets_submission_idx").on(table.submissionId),
    index("media_assets_uploader_idx").on(table.uploadedBy),
  ]
);

export const usageLogs = pgTable(
  "usage_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    submissionId: uuid("submission_id").references(() => newsSubmissions.id, {
      onDelete: "set null",
    }),
    service: varchar("service", { length: 40 }).notNull(),
    modelOrAction: varchar("model_or_action", { length: 120 }).notNull(),
    units: integer("units").notNull().default(0),
    estimatedUsd: numeric("estimated_usd", { precision: 10, scale: 6 })
      .notNull()
      .default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("usage_logs_created_idx").on(table.createdAt)]
);
