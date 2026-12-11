import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import { users } from "./users";

export const sitePages = pgTable("site_pages", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 40 }).notNull().unique(), // home | about | contact
  title: varchar("title", { length: 200 }).notNull(),
  subtitle: text("subtitle").default(""),
  heroImageUrl: text("hero_image_url").default(""),
  body: text("body").default(""),
  extraJson: jsonb("extra_json").$type<Record<string, unknown>>().default({}),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const galleryItems = pgTable("gallery_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description").default(""),
  kind: varchar("kind", { length: 16 }).notNull(), // image | video | pdf
  mediaUrl: text("media_url").notNull(),
  thumbnailUrl: text("thumbnail_url").default(""),
  cloudinaryPublicId: text("cloudinary_public_id").default(""),
  r2Key: text("r2_key").default(""),
  category: varchar("category", { length: 80 }).default("General"),
  isPublished: boolean("is_published").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
