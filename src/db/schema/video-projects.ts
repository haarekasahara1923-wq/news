import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  numeric,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { users } from "./users";
import { brandSnapshots } from "./branding";
import { newsSubmissions } from "./submissions";
import { projects, renderJobs } from "./studio";

export const videoProjects = pgTable(
  "video_projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    newsId: uuid("news_id").references(() => newsSubmissions.id, {
      onDelete: "set null",
    }),
    legacyProjectId: uuid("legacy_project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    templateId: varchar("template_id", { length: 64 }).default("V1"),
    ratio: varchar("ratio", { length: 16 }).notNull().default("9:16"),
    json: jsonb("json").$type<Record<string, unknown>>().notNull(),
    brandSnapshotId: uuid("brand_snapshot_id").references(
      () => brandSnapshots.id,
      { onDelete: "set null" }
    ),
    status: varchar("status", { length: 24 }).notNull().default("draft"),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("video_projects_news_idx").on(table.newsId),
    index("video_projects_legacy_idx").on(table.legacyProjectId),
  ]
);

export const videoProjectVersions = pgTable(
  "video_project_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    videoProjectId: uuid("video_project_id")
      .notNull()
      .references(() => videoProjects.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(1),
    json: jsonb("json").$type<Record<string, unknown>>().notNull(),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("video_project_versions_proj_idx").on(table.videoProjectId),
  ]
);

export const videoExports = pgTable(
  "video_exports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    videoProjectId: uuid("video_project_id")
      .notNull()
      .references(() => videoProjects.id, { onDelete: "cascade" }),
    renderJobId: uuid("render_job_id").references(() => renderJobs.id, {
      onDelete: "set null",
    }),
    cloudinaryPublicId: text("cloudinary_public_id").default(""),
    cloudinaryUrl: text("cloudinary_url").default(""),
    ratio: varchar("ratio", { length: 16 }).notNull().default("9:16"),
    durationSec: numeric("duration_sec", { precision: 10, scale: 2 }),
    bytes: integer("bytes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("video_exports_proj_idx").on(table.videoProjectId)]
);
