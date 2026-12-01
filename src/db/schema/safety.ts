import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import { users } from "./users";
import { projects } from "./studio";

export interface SafetyFlag {
  category: string;
  severity: "hard_block" | "advisory";
  explanationHi: string;
  guidelineSlug: string;
}

export const safetyReviews = pgTable("safety_reviews", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id")
    .notNull()
    .unique()
    .references(() => projects.id, { onDelete: "cascade" }),
  aiFlags: jsonb("ai_flags").$type<SafetyFlag[]>().default([]),
  hasHardBlock: boolean("has_hard_block").notNull().default(false),
  hardBlockResolved: boolean("hard_block_resolved").notNull().default(false),
  adminOverrideReason: text("admin_override_reason"),
  adminConsent: boolean("admin_consent").notNull().default(false),
  reviewedBy: uuid("reviewed_by").references(() => users.id, {
    onDelete: "set null",
  }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const guidelines = pgTable("guidelines", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  titleHi: varchar("title_hi", { length: 200 }).notNull(),
  titleEn: varchar("title_en", { length: 200 }).notNull(),
  contentHi: text("content_hi").notNull(),
  sourceLinks: jsonb("source_links").$type<string[]>().default([]),
  lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
