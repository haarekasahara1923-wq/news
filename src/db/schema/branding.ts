import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import { users } from "./users";

export interface SocialHandles {
  youtube?: string;
  instagram?: string;
  facebook?: string;
  x?: string;
  whatsapp?: string;
}

export const brandSettings = pgTable("brand_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  channelName: varchar("channel_name", { length: 100 }).notNull().default("Goonj"),
  tagline: varchar("tagline", { length: 160 }).default("सच की गूंज"),
  logoLightUrl: text("logo_light_url"),
  logoDarkUrl: text("logo_dark_url"),
  watermarkUrl: text("watermark_url"),
  primaryColor: varchar("primary_color", { length: 16 }).notNull().default("#1D4ED8"),
  accentColor: varchar("accent_color", { length: 16 }).notNull().default("#F97316"),
  fontFamily: varchar("font_family", { length: 80 })
    .notNull()
    .default("Noto Sans Devanagari"),
  address: text("address").default(""),
  phones: varchar("phones", { length: 120 }).default(""),
  email: varchar("email", { length: 160 }).default(""),
  website: varchar("website", { length: 200 }).default(""),
  socialHandles: jsonb("social_handles").$type<SocialHandles>().default({}),
  tickerDefaults: text("ticker_defaults").default(
    "ताज़ा और विश्वसनीय खबरों के लिए गूंज से जुड़ें"
  ),
  legalFooter: text("legal_footer").default(
    "© Goonj News. All rights reserved."
  ),
  updatedBy: uuid("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const brandSnapshots = pgTable("brand_snapshots", {
  id: uuid("id").defaultRandom().primaryKey(),
  brandSettingId: uuid("brand_setting_id").references(() => brandSettings.id, {
    onDelete: "set null",
  }),
  snapshotJson: jsonb("snapshot_json").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
