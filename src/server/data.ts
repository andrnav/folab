import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appMeta, categories, items, orders, settings, stockLog, users } from "@/db/schema";
import type { SessionUser } from "./auth";
import type { Item, LabDay, Snapshot } from "@/lib/types";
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
    db.select().from(stockLog).orderBy(desc(stockLog.id)).limit(500),
  ]);
  const sm = new Map(sets.map((s) => [s.key, s.value]));
  // Reconstruct the aggregate parent balance at each child-roll/offcut event.
  // Current child balances are rolled back by newer stock-log deltas, so history
  // shows the total material balance at that moment, not one roll's percentage.
  const itemById = new Map(its.map((item) => [item.id, item]));
  const childrenByParent = new Map<number, typeof its>();
  for (const item of its) {
    if (item.parentId) {
      const children = childrenByParent.get(item.parentId) ?? [];
      children.push(item);
      childrenByParent.set(item.parentId, children);
    }
  }
  const currentParentTotals = new Map<number, number>();
  for (const [parentId, children] of childrenByParent) {
    const parent = itemById.get(parentId);
    if (!parent) continue;
    const category = cats.find((c) => c.id === parent.categoryId);
    const total = category?.displayType === "rolls"
      ? children.reduce((sum, child) => sum + child.qty / 100, 0)
      : children.reduce((sum, child) => sum + child.qty, 0);
    currentParentTotals.set(parentId, total);
  }
  const newerChildDelta = new Map<number, number>();
  const aggregateAfterByLogId = new Map<number, number>();
  for (const entry of log) {
    const child = itemById.get(entry.itemId);
    if (!child?.parentId || (child.kind !== "roll" && child.kind !== "offcut")) continue;
    const parent = itemById.get(child.parentId);
    if (!parent) continue;
    const category = cats.find((c) => c.id === parent.categoryId);
    const isRollCategory = category?.displayType === "rolls";
    const totalNow = currentParentTotals.get(parent.id) ?? parent.qty;
    aggregateAfterByLogId.set(entry.id, totalNow - (newerChildDelta.get(parent.id) ?? 0));
    const deltaInParentUnits = isRollCategory ? entry.delta / 100 : entry.delta;
    newerChildDelta.set(parent.id, (newerChildDelta.get(parent.id) ?? 0) + deltaInParentUnits);
  }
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
    log: log.flatMap((l) => {
      const item = its.find((i) => i.id === l.itemId);
      if (!item) return [];
      const user = usrs.find((u) => u.id === l.userId);
      return [{
        ...l,
        createdAt: l.createdAt.toISOString(),
        categoryId: item.categoryId,
        itemName: item.name,
        itemKind: item.kind as Item["kind"],
        itemUnit: item.unit,
        categoryDisplayType: cats.find((c) => c.id === item.categoryId)?.displayType ?? "standard",
        categorySection: cats.find((c) => c.id === item.categoryId)?.section ?? "",
        historyQtyAfter: currentParentTotals.has(item.id)
          ? currentParentTotals.get(item.id)!
          : aggregateAfterByLogId.get(l.id) ?? l.qtyAfter,
        historyUnit: item.unit,
        userName: user?.name ?? null,
        userEmoji: user?.emoji ?? null,
      }];
    }),
    settings: {
      units: (sm.get("units") as string[] | undefined) ?? DEFAULT_UNITS,
      labHours: (sm.get("labHours") as LabDay[] | undefined) ?? DEFAULT_LAB_HOURS,
    },
  };
}
