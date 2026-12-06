import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("worker"), // admin | worker
  active: boolean("active").notNull().default(true),
  emoji: text("emoji").notNull().default("🙂"),
  prefs: jsonb("prefs").$type<Record<string, unknown>>().notNull().default({}),
  lastSeen: timestamp("last_seen", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of token
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// Categories double as subcategories; `section` is the main navigation section.
export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("📦"),
  color: text("color").notNull().default("#7c3aed"),
  section: text("section").notNull(),
  position: integer("position").notNull().default(0),
  displayType: text("display_type").notNull().default("standard"),
  trackingType: text("tracking_type").notNull().default("whole"), // whole | decimal | percent
  defaultUnit: text("default_unit").notNull().default("vnt."),
  defaultMin: doublePrecision("default_min").notNull().default(0),
  locked: boolean("locked").notNull().default(false),
});

// Universal item table: items, variants (sizes), rolls and offcut groups.
export const items = pgTable(
  "items",
  {
    id: serial("id").primaryKey(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    parentId: integer("parent_id").references((): AnyPgColumn => items.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("item"), // item | variant | roll | offcut
    name: text("name").notNull(),
    code: text("code").notNull().default(""),
    description: text("description").notNull().default(""),
    unit: text("unit").notNull().default("vnt."),
    qty: doublePrecision("qty").notNull().default(0),
    minReserve: doublePrecision("min_reserve").notNull().default(0),
    notes: text("notes").notNull().default(""),
    supplierUrl: text("supplier_url").notNull().default(""),
    qrEnabled: boolean("qr_enabled").notNull().default(false),
    qrMode: text("qr_mode").notNull().default("check"), // check | adjust
    qrStep: doublePrecision("qr_step").notNull().default(1),
    params: jsonb("params").$type<Record<string, unknown>>().notNull().default({}),
    version: integer("version").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    updatedBy: integer("updated_by"),
  },
  (t) => [index("items_category_idx").on(t.categoryId), index("items_parent_idx").on(t.parentId)],
);

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    type: text("type").notNull(), // item | general
    itemId: integer("item_id").references(() => items.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    title: text("title").notNull().default(""),
    comment: text("comment").notNull().default(""),
    qty: doublePrecision("qty"),
    status: text("status").notNull().default("active"), // active | received | done | cancelled
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    receivedQty: doublePrecision("received_qty"),
    receivedBy: integer("received_by").references(() => users.id, { onDelete: "set null" }),
    receivedAt: timestamp("received_at", { withTimezone: true }),
  },
  (t) => [
    // Only one active order per item / size variant.
    uniqueIndex("orders_one_active_per_item")
      .on(t.itemId)
      .where(sql`${t.type} = 'item' and ${t.status} = 'active'`),
    index("orders_status_idx").on(t.status),
  ],
);

export const stockLog = pgTable(
  "stock_log",
  {
    id: serial("id").primaryKey(),
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    kind: text("kind").notNull(), // add | take | receive | set
    opId: text("op_id").unique(), // client-generated id, prevents duplicate submits
    delta: doublePrecision("delta").notNull().default(0),
    qtyAfter: doublePrecision("qty_after").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("stock_log_created_idx").on(t.createdAt)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
});

// Single-row revision counter: bumped on every shared-data change, so clients
// can check for updates with one tiny query.
export const appMeta = pgTable("app_meta", {
  id: integer("id").primaryKey(),
  rev: integer("rev").notNull().default(0),
});
