import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appMeta, categories, items, orders, settings, stockLog, users } from "@/db/schema";
import type { SessionUser } from "./auth";
import type { LabDay, Snapshot } from "@/lib/types";
import { DEFAULT_UNITS } from "@/lib/calc";

export const DEFAULT_LAB_HOURS: LabDay[] = [
  { closed: false, open: "09:00", close: "18:00" },
  { closed: false, open: "09:00", close: "18:00" },
  { closed: false, open: "09:00", close: "18:00" },
  { closed: false, open: "09:00", close: "18:00" },
  { closed: false, open: "09:00", close: "18:00" },
  { closed: false, open: "10:00", close: "14:00" },
  { closed: true, open: "10:00", close: "14:00" },
]; // Monday .. Sunday

export async function getRev() {
  const r = await db.select({ rev: appMeta.rev }).from(appMeta).where(eq(appMeta.id, 1));
  return r[0]?.rev ?? 0;
}

export async function touchSeen(userId: number) {
  await db
    .update(users)
    .set({ lastSeen: new Date() })
    .where(eq(users.id, userId));
}

export async function getSnapshot(me: SessionUser): Promise<Snapshot> {
  const [rev, cats, its, ords, usrs, sets, log] = await Promise.all([
    getRev(),
    db.select().from(categories).orderBy(categories.position, categories.id),
    db.select().from(items).orderBy(items.id),
    // active orders + recent history
    db
      .select()
      .from(orders)
      .where(
        sql`${orders.status} = 'active' or ${orders.updatedAt} > now() - interval '45 days'`,
      )
      .orderBy(desc(orders.createdAt))
      .limit(400),
    db.select().from(users).orderBy(users.id),
    db.select().from(settings),
    db.select().from(stockLog).orderBy(desc(stockLog.id)).limit(12),
  ]);
  const sm = new Map(sets.map((s) => [s.key, s.value]));
  const isAdmin = me.role === "admin";
  return {
    rev,
    me: { id: me.id, name: me.name, email: me.email, role: me.role, emoji: me.emoji, prefs: me.prefs as never },
    categories: cats,
    items: its.map((i) => ({ ...i, updatedAt: i.updatedAt.toISOString(), createdAt: undefined, updatedBy: undefined }) as never),
    orders: ords.map((o) => ({
      ...o,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      receivedAt: o.receivedAt ? o.receivedAt.toISOString() : null,
    })) as never,
    users: usrs.map((u) => ({
      id: u.id,
      name: u.name,
      email: isAdmin ? u.email : undefined,
      role: u.role as "admin" | "worker",
      active: u.active,
      emoji: u.emoji,
      lastSeen: u.lastSeen ? u.lastSeen.toISOString() : null,
    })),
    log: log.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
    settings: {
      units: (sm.get("units") as string[] | undefined) ?? DEFAULT_UNITS,
      labHours: (sm.get("labHours") as LabDay[] | undefined) ?? DEFAULT_LAB_HOURS,
    },
  };
}
