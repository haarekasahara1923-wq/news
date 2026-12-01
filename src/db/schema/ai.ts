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
import { mediaAssets } from "./submissions";
import { projects } from "./studio";

export const aiGenerations = pgTable(
  "ai_generations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    provider: varchar("provider", { length: 32 }).notNull(),
    model: varchar("model", { length: 120 }).notNull(),
    taskType: varchar("task_type", { length: 40 }).notNull(),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    lockedFields: jsonb("locked_fields").$type<string[]>().default([]),
    outputJson: jsonb("output_json").$type<Record<string, unknown>>().notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("ai_generations_project_idx").on(table.projectId)]
);

export const factChecks = pgTable("fact_checks", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .unique()
    .references(() => projects.id, { onDelete: "cascade" }),
  facts: jsonb("facts").$type<Record<string, unknown>>().notNull(),
  verifiedBy: uuid("verified_by").references(() => users.id, {
    onDelete: "set null",
  }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  invalidatedAt: timestamp("invalidated_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const musicTracks = pgTable("music_tracks", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 140 }).notNull(),
  mood: varchar("mood", { length: 60 }).default("news"),
  mediaAssetId: uuid("media_asset_id").references(() => mediaAssets.id, {
    onDelete: "set null",
  }),
  audioUrl: text("audio_url").notNull(),
  durationSec: numeric("duration_sec", { precision: 8, scale: 2 }),
  licenseSource: varchar("license_source", { length: 200 }).notNull(),
  licenseNotes: text("license_notes").default(""),
  uploadedBy: uuid("uploaded_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
