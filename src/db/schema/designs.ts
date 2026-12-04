import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { users } from "./users";
import { brandSnapshots } from "./branding";
import { newsSubmissions } from "./submissions";
import { projects } from "./studio";

export const designs = pgTable(
  "designs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    newsId: uuid("news_id").references(() => newsSubmissions.id, {
      onDelete: "set null",
    }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    type: varchar("type", { length: 24 }).notNull().default("flyer"), // flyer | thumbnail
    ratio: varchar("ratio", { length: 16 }).notNull().default("1:1"), // 1:1 | 4:5 | 9:16 | 16:9
    templateId: varchar("template_id", { length: 64 }),
    engine: varchar("engine", { length: 24 }).notNull().default("konva"), // konva | polotno
    json: jsonb("json").$type<Record<string, unknown>>().notNull(),
    brandSnapshotId: uuid("brand_snapshot_id").references(() => brandSnapshots.id, {
      onDelete: "set null",
    }),
    status: varchar("status", { length: 24 }).notNull().default("draft"), // draft | published
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("designs_project_idx").on(table.projectId),
    index("designs_news_idx").on(table.newsId),
  ]
);

export const designVersions = pgTable(
  "design_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    designId: uuid("design_id")
      .notNull()
      .references(() => designs.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(1),
    json: jsonb("json").$type<Record<string, unknown>>().notNull(),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("design_versions_design_idx").on(table.designId)]
);

export const designExports = pgTable(
  "design_exports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    designId: uuid("design_id")
      .notNull()
      .references(() => designs.id, { onDelete: "cascade" }),
    cloudinaryPublicId: text("cloudinary_public_id").notNull(),
    cloudinaryUrl: text("cloudinary_url").notNull(),
    format: varchar("format", { length: 12 }).notNull(), // png | jpg
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    bytes: integer("bytes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("design_exports_design_idx").on(table.designId)]
);

export const designAssets = pgTable("design_assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 120 }).notNull(),
  kind: varchar("kind", { length: 24 }).notNull().default("sticker"), // sticker | icon | badge
  url: text("url").notNull(),
  cloudinaryPublicId: text("cloudinary_public_id").default(""),
  createdBy: uuid("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
