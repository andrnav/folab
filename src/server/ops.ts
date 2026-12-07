/* eslint-disable @typescript-eslint/no-explicit-any */
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { appMeta, categories, items, orders, sessions, settings, stockLog, users } from "@/db/schema";
import { hashPassword, type SessionUser } from "./auth";
import { rollPct, round, TANK_COLORS } from "@/lib/calc";

export class OpError extends Error {}
const fail = (m: string): never => {
  throw new OpError(m);
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type P = Record<string, any>;
type Handler = (tx: Tx, u: SessionUser, p: P) => Promise<any>;
type ItemRow = typeof items.$inferSelect;
type CatRow = typeof categories.$inferSelect;

const SECTION_KEYS = ["photo", "wide", "sublimation", "poremiai", "framing", "walldecor", "other"];
const DISPLAY_KEYS = ["standard", "tanks", "bottles", "rolls", "sheets", "baguettes", "variants", "compact"];
const TRACKING_KEYS = ["whole", "decimal", "percent"];

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const numOr = (v: unknown, def: number) => {
  if (v === null || v === undefined || v === "") return def;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", ".").trim());
  return Number.isFinite(n) ? n : def;
};
const int = (v: unknown, msg = "Neteisingas ID") => {
  const n = Number(v);
  if (!Number.isInteger(n)) return fail(msg);
  return n;
};

async function getItem(tx: Tx, id: number, lock = false): Promise<ItemRow> {
  const q = tx.select().from(items).where(eq(items.id, id));
  const rows = await (lock ? q.for("update") : q);
  if (!rows[0]) fail("Prekė nerasta");
  return rows[0];
}
async function getCat(tx: Tx, id: number): Promise<CatRow> {
  const rows = await tx.select().from(categories).where(eq(categories.id, id));
  if (!rows[0]) fail("Kategorija nerasta");
  return rows[0];
}
function needAdmin(u: SessionUser) {
  if (u.role !== "admin") fail("Šiam veiksmui reikalingos administratoriaus teisės");
}

async function recomputeParent(tx: Tx, parentId: number | null) {
  if (!parentId) return;
  const rows = await tx.select().from(items).where(eq(items.id, parentId));
  const parent = rows[0];
  if (!parent) return;
  const cat = await getCat(tx, parent.categoryId);
  const kids = await tx.select().from(items).where(eq(items.parentId, parentId));
  let qty: number | null = null;
  if (cat.displayType === "variants") qty = round(kids.reduce((s, k) => s + k.qty, 0));
  if (cat.displayType === "rolls") qty = round(kids.reduce((s, k) => s + k.qty / 100, 0), 2);
  if (qty !== null) {
    await tx.update(items).set({ qty, version: sql`${items.version} + 1`, updatedAt: new Date() }).where(eq(items.id, parentId));
  }
}

async function logStock(tx: Tx, itemId: number, userId: number, kind: string, delta: number, qtyAfter: number, opId?: string) {
  const r = await tx
    .insert(stockLog)
    .values({ itemId, userId, kind, delta, qtyAfter, opId: opId || null })
    .onConflictDoNothing({ target: stockLog.opId })
    .returning({ id: stockLog.id });
  return r.length > 0;
}

function checkQty(qty: number, tracking: string) {
  if (qty < 0) fail("Kiekis negali būti neigiamas");
  if (tracking === "whole" && !Number.isInteger(qty)) fail("Šiai prekei leidžiami tik sveiki skaičiai");
}

/* ------------------------------ stock ------------------------------ */

const adjust: Handler = async (tx, u, p) => {
  const delta = numOr(p.delta, NaN);
  if (!Number.isFinite(delta) || delta === 0) fail("Įveskite kiekį");
  const it = await getItem(tx, int(p.id), true);
  const cat = await getCat(tx, it.categoryId);
  if (it.kind === "roll") fail("Rulono likutis koreguojamas įvedant skersmenį");
  if (it.kind === "item" && (cat.displayType === "variants" || cat.displayType === "rolls"))
    fail("Šios prekės likutis apskaičiuojamas automatiškai");
  const tracking = it.kind === "offcut" ? "whole" : cat.trackingType;
  if (tracking === "whole" && !Number.isInteger(delta)) fail("Šiai prekei leidžiami tik sveiki skaičiai");
  const next = round(it.qty + delta);
  if (next < 0) fail(`Likutis negali būti neigiamas (turima ${it.qty})`);
  const fresh = await logStock(tx, it.id, u.id, delta > 0 ? "add" : "take", delta, next, str(p.opId, 64));
  if (!fresh) return { duplicate: true, qty: it.qty };
  await tx
    .update(items)
    .set({ qty: next, version: sql`${items.version} + 1`, updatedAt: new Date(), updatedBy: u.id })
    .where(eq(items.id, it.id));
  await recomputeParent(tx, it.parentId);
  return { qty: next };
};

const setDiameter: Handler = async (tx, u, p) => {
  const it = await getItem(tx, int(p.id), true);
  if (it.kind !== "roll") fail("Tai ne rulonas");
  const cur = numOr(p.curD, NaN);
  const { newD, emptyD } = it.params as P;
  if (!Number.isFinite(cur) || cur < 0) fail("Įveskite dabartinį skersmenį");
  if (cur < Number(emptyD) - 0.0001) fail(`Skersmuo negali būti mažesnis už tuščios ritės skersmenį (${emptyD})`);
  if (cur > Number(newD) + 0.0001) fail(`Skersmuo negali būti didesnis už naujo rulono skersmenį (${newD})`);
  const pct = rollPct(Number(newD), Number(emptyD), cur);
  await tx
    .update(items)
    .set({ qty: pct, params: { ...it.params, curD: cur }, version: sql`${items.version} + 1`, updatedAt: new Date(), updatedBy: u.id })
    .where(eq(items.id, it.id));
  await recomputeParent(tx, it.parentId);
  if (it.parentId) await logStock(tx, it.parentId, u.id, "set", pct - it.qty, pct);
  return { qty: pct };
};

/* ------------------------------ items ------------------------------ */

const itemSave: Handler = async (tx, u, p) => {
  const id = p.id ? int(p.id) : null;
  const existing = id ? await getItem(tx, id, true) : null;
  const parentId = existing ? existing.parentId : p.parentId ? int(p.parentId) : null;
  const parent = parentId ? await getItem(tx, parentId, true) : null;
  const categoryId = parent
    ? parent.categoryId
    : existing
      ? p.categoryId
        ? int(p.categoryId)
        : existing.categoryId
      : int(p.categoryId, "Pasirinkite kategoriją");
  const cat = await getCat(tx, categoryId);
  const oldCat = existing ? await getCat(tx, existing.categoryId) : cat;
  let kind: ItemRow["kind"] = "item";
  if (existing) kind = existing.kind as any;
  else if (parent) kind = cat.displayType === "rolls" ? "roll" : cat.displayType === "sheets" ? "offcut" : "variant";
  if (parent && !["variants", "rolls", "sheets"].includes(cat.displayType)) fail("Šiai kategorijai varianto kurti negalima");
  if (kind !== "offcut") needAdmin(u);
  if (!existing && cat.locked) fail("Foto popieriaus struktūra fiksuota ir nekeičiama");
  if (existing && categoryId !== existing.categoryId) {
    if (cat.displayType !== oldCat.displayType || cat.locked) fail("Perkelti galima tik į kategoriją su tuo pačiu atvaizdavimo tipu");
  }

  const ex = (existing?.params ?? {}) as P;
  const inP = (p.params ?? {}) as P;
  const params: P = { ...ex };
  const posNum = (v: unknown, label: string) => {
    const n = numOr(v, NaN);
    if (!(n > 0)) fail(`${label}: įveskite teigiamą skaičių`);
    return n;
  };
  let qtyFromParams: number | null = null;
  const dt = cat.displayType;
  if (dt === "tanks") {
    params.color = TANK_COLORS[inP.color] ? inP.color : "blue";
    params.small = !!inP.small;
  } else if (dt === "bottles") {
    params.color = TANK_COLORS[inP.color] ? inP.color : "black";
    if (inP.capacity !== undefined && inP.capacity !== "") params.capacity = posNum(inP.capacity, "Talpa");
    else delete params.capacity;
    params.capacityUnit = str(inP.capacityUnit, 8) || "ml";
  } else if (dt === "baguettes") {
    params.length = posNum(inP.length, "Bageto ilgis (m)");
  } else if (dt === "sheets") {
    params.a = posNum(inP.a, "A kraštinė");
    params.b = posNum(inP.b, "B kraštinė");
  } else if (dt === "rolls") {
    if (kind === "item") {
      params.newD = posNum(inP.newD, "Naujo rulono skersmuo");
      params.emptyD = posNum(inP.emptyD, "Tuščios ritės skersmuo");
      if (!(params.newD > params.emptyD)) fail("Naujo rulono skersmuo turi būti didesnis už tuščios ritės");
      if (inP.length !== undefined && inP.length !== "") params.length = posNum(inP.length, "Rulono ilgis");
      else delete params.length;
    } else {
      params.newD = posNum(inP.newD, "Naujo rulono skersmuo");
      params.emptyD = posNum(inP.emptyD, "Tuščios ritės skersmuo");
      if (!(params.newD > params.emptyD)) fail("Naujo rulono skersmuo turi būti didesnis už tuščios ritės");
      params.curD = numOr(inP.curD, params.newD);
      if (params.curD < params.emptyD || params.curD > params.newD) fail("Dabartinis skersmuo turi būti tarp tuščios ritės ir naujo rulono skersmens");
      if (inP.length !== undefined && inP.length !== "") params.length = posNum(inP.length, "Rulono ilgis");
      else delete params.length;
      qtyFromParams = rollPct(params.newD, params.emptyD, params.curD);
    }
  }
  if (kind === "offcut") {
    params.a = posNum(inP.a, "A kraštinė");
    params.b = posNum(inP.b, "B kraštinė");
  }

  let name = str(p.name, 120);
  if (kind === "offcut") name = `${params.a}×${params.b}`;
  if (kind === "roll" && !name) {
    const n = (await tx.select({ id: items.id }).from(items).where(eq(items.parentId, parentId!))).length;
    name = `Rulonas #${n + 1}`;
  }
  if (!name) fail("Įveskite pavadinimą");

  const locked = cat.locked;
  const unit = kind === "roll" ? "%" : kind === "offcut" ? "vnt." : str(p.unit, 12) || cat.defaultUnit;
  const minReserve = kind === "roll" || kind === "offcut" ? 0 : numOr(p.minReserve, 0);
  if (minReserve < 0) fail("Minimalus rezervas negali būti neigiamas");
  checkQty(minReserve, cat.trackingType === "whole" && kind !== "variant" ? "decimal" : "decimal");

  const qrMode = p.qrMode === "adjust" ? "adjust" : "check";
  const base = {
    description: str(p.description, 500),
    notes: str(p.notes, 500),
    supplierUrl: str(p.supplierUrl, 300),
    qrEnabled: !!p.qrEnabled,
    qrMode,
    qrStep: Math.max(0.01, numOr(p.qrStep, 1)),
    minReserve,
    updatedAt: new Date(),
    updatedBy: u.id,
  };

  if (existing) {
    const set: P = { ...base, params, version: sql`${items.version} + 1` };
    if (!locked || dt === "photo_paper") {
      Object.assign(set, { name, code: str(p.code, 60), unit, categoryId });
    }
    if (qtyFromParams !== null) set.qty = qtyFromParams;
    if (kind === "offcut") {
      const nextQty = numOr(p.qty, existing.qty);
      checkQty(nextQty, "whole");
      set.qty = nextQty;
    }
    await tx.update(items).set(set).where(eq(items.id, existing.id));
    if (categoryId !== existing.categoryId) await tx.update(items).set({ categoryId }).where(eq(items.parentId, existing.id));
    await recomputeParent(tx, existing.parentId);
    return { id: existing.id };
  }

  let qty = 0;
  const computed = kind === "item" && (dt === "variants" || dt === "rolls");
  if (qtyFromParams !== null) qty = qtyFromParams;
  else if (!computed) {
    qty = numOr(p.qty, 0);
    checkQty(qty, kind === "offcut" ? "whole" : cat.trackingType);
  }
  const code = str(p.code, 60) || (kind === "variant" && parent ? `${parent.code}-${name}`.replace(/^-/, "") : "");
  const [row] = await tx
    .insert(items)
    .values({ ...base, categoryId, parentId, kind, name, code, unit, qty, params })
    .returning({ id: items.id });
  await recomputeParent(tx, parentId);
  return { id: row.id };
};

const itemDelete: Handler = async (tx, u, p) => {
  const it = await getItem(tx, int(p.id), true);
  if (it.kind !== "offcut") needAdmin(u);
  const cat = await getCat(tx, it.categoryId);
  if (cat.locked) fail("Foto popieriaus prekių šalinti negalima");
  await tx.delete(items).where(eq(items.id, it.id));
  await recomputeParent(tx, it.parentId);
  return {};
};

const offcutUse: Handler = async (tx, u, p) => {
  const it = await getItem(tx, int(p.id), true);
  if (it.kind !== "offcut") fail("Tai ne atraižų grupė");
  if (it.qty < 1) fail("Šioje grupėje atraižų nėra");
  const remaining = it.qty - 1;
  const a = numOr(p.a, 0);
  const b = numOr(p.b, 0);
  if (remaining === 0) await tx.delete(items).where(eq(items.id, it.id));
  else await tx.update(items).set({ qty: remaining, version: sql`${items.version} + 1`, updatedAt: new Date(), updatedBy: u.id }).where(eq(items.id, it.id));
  if (a > 0 && b > 0) {
    const sibs = await tx.select().from(items).where(and(eq(items.parentId, it.parentId!), eq(items.kind, "offcut")));
    const key = [a, b].sort((x, y) => x - y).join("x");
    const match = sibs.find((s) => s.id !== it.id && [Number(s.params.a), Number(s.params.b)].sort((x, y) => x - y).join("x") === key);
    if (match) {
      await tx.update(items).set({ qty: match.qty + 1, version: sql`${items.version} + 1`, updatedAt: new Date() }).where(eq(items.id, match.id));
    } else {
      await tx.insert(items).values({
        categoryId: it.categoryId,
        parentId: it.parentId,
        kind: "offcut",
        name: `${a}×${b}`,
        unit: "vnt.",
        qty: 1,
        params: { a, b },
        updatedBy: u.id,
      });
    }
  }
  return {};
};

const qrSet: Handler = async (tx, u, p) => {
  needAdmin(u);
  const ids: number[] = (Array.isArray(p.ids) ? p.ids : []).map((x: unknown) => int(x));
  if (!ids.length) fail("Nepasirinkta prekių");
  const set: P = { updatedAt: new Date() };
  if (typeof p.enabled === "boolean") set.qrEnabled = p.enabled;
  if (p.mode === "check" || p.mode === "adjust") set.qrMode = p.mode;
  if (p.step !== undefined) set.qrStep = Math.max(0.01, numOr(p.step, 1));
  await tx.update(items).set(set).where(inArray(items.id, ids));
  return {};
};

/* ------------------------------ orders ------------------------------ */

async function getOrder(tx: Tx, id: number) {
  const rows = await tx.select().from(orders).where(eq(orders.id, id)).for("update");
  if (!rows[0]) fail("Užsakymas nerastas");
  return rows[0];
}

const orderCreate: Handler = async (tx, u, p) => {
  const it = await getItem(tx, int(p.itemId), true);
  const cat = await getCat(tx, it.categoryId);
  if (it.kind === "roll" || it.kind === "offcut" || (it.kind === "item" && cat.displayType === "variants"))
    fail("Šios pozicijos užsakyti tiesiogiai negalima – pasirinkite konkretų variantą");
  const active = await tx
    .select()
    .from(orders)
    .where(and(eq(orders.itemId, it.id), eq(orders.type, "item"), eq(orders.status, "active")));
  if (active[0]) return { existing: true, orderId: active[0].id };
  const qty = p.qty === "" || p.qty === null || p.qty === undefined ? null : numOr(p.qty, NaN);
  if (qty !== null && !(qty > 0)) fail("Užsakytas kiekis turi būti teigiamas");
  const [row] = await tx
    .insert(orders)
    .values({ type: "item", itemId: it.id, categoryId: it.categoryId, qty, comment: str(p.comment, 500), createdBy: u.id })
    .returning({ id: orders.id });
  return { orderId: row.id };
};

const orderUpdate: Handler = async (tx, _u, p) => {
  const o = await getOrder(tx, int(p.id));
  if (o.status !== "active") fail("Užsakymas jau uždarytas");
  if (o.type === "general") {
    const title = str(p.title, 150);
    if (!title) fail("Įveskite užsakymo pavadinimą");
    await tx.update(orders).set({ title, comment: str(p.comment, 500), updatedAt: new Date() }).where(eq(orders.id, o.id));
  } else {
    const qty = p.qty === "" || p.qty === null || p.qty === undefined ? null : numOr(p.qty, NaN);
    if (qty !== null && !(qty > 0)) fail("Užsakytas kiekis turi būti teigiamas");
    await tx.update(orders).set({ qty, comment: str(p.comment, 500), updatedAt: new Date() }).where(eq(orders.id, o.id));
  }
  return {};
};

const orderCancel: Handler = async (tx, _u, p) => {
  const o = await getOrder(tx, int(p.id));
  if (o.status !== "active") return {};
  await tx.update(orders).set({ status: "cancelled", updatedAt: new Date() }).where(eq(orders.id, o.id));
  return {};
};

const orderReceive: Handler = async (tx, u, p) => {
  const received = numOr(p.receivedQty, NaN);
  if (!(received > 0)) fail("Įveskite faktiškai gautą kiekį");
  // Guarded transition: only one concurrent request can flip active -> received.
  const flipped = await tx
    .update(orders)
    .set({ status: "received", receivedQty: received, receivedBy: u.id, receivedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(orders.id, int(p.id)), eq(orders.status, "active"), eq(orders.type, "item")))
    .returning();
  const o = flipped[0];
  if (!o) return fail("Šis užsakymas jau patvirtintas arba atšauktas");
  const it = await getItem(tx, o.itemId!, true);
  const cat = await getCat(tx, it.categoryId);
  if (cat.displayType === "rolls" && it.kind === "item") {
    if (!Number.isInteger(received)) fail("Gautų rulonų skaičius turi būti sveikas");
    const pr = it.params as P;
    const existing = await tx.select({ id: items.id }).from(items).where(eq(items.parentId, it.id));
    for (let i = 0; i < received; i++) {
      await tx.insert(items).values({
        categoryId: it.categoryId,
        parentId: it.id,
        kind: "roll",
        name: `Rulonas #${existing.length + i + 1}`,
        unit: "%",
        qty: 100,
        params: { newD: pr.newD, emptyD: pr.emptyD, curD: pr.newD, length: pr.length },
        updatedBy: u.id,
      });
    }
    await recomputeParent(tx, it.id);
    await logStock(tx, it.id, u.id, "receive", received, round(it.qty + received, 2));
    return { qty: it.qty + received };
  }
  const tracking = it.kind === "variant" ? "whole" : cat.trackingType;
  checkQty(received, tracking);
  const next = round(it.qty + received);
  await tx
    .update(items)
    .set({ qty: next, version: sql`${items.version} + 1`, updatedAt: new Date(), updatedBy: u.id })
    .where(eq(items.id, it.id));
  await recomputeParent(tx, it.parentId);
  await logStock(tx, it.id, u.id, "receive", received, next);
  return { qty: next };
};

const generalCreate: Handler = async (tx, u, p) => {
  const cat = await getCat(tx, int(p.categoryId, "Pasirinkite kategoriją"));
  const title = str(p.title, 150);
  if (!title) fail("Įveskite užsakymo pavadinimą");
  const [row] = await tx
    .insert(orders)
    .values({ type: "general", categoryId: cat.id, title, comment: str(p.comment, 500), createdBy: u.id })
    .returning({ id: orders.id });
  return { orderId: row.id };
};

const generalDone: Handler = async (tx, u, p) => {
  const o = await getOrder(tx, int(p.id));
  if (o.type !== "general") fail("Tai ne bendras užsakymas");
  if (o.status !== "active") return {};
  await tx.update(orders).set({ status: "done", receivedBy: u.id, receivedAt: new Date(), updatedAt: new Date() }).where(eq(orders.id, o.id));
  return {};
};

const generalDelete: Handler = async (tx, _u, p) => {
  const o = await getOrder(tx, int(p.id));
  if (o.type !== "general") fail("Tai ne bendras užsakymas");
  await tx.delete(orders).where(eq(orders.id, o.id));
  return {};
};

/* ---------------------------- categories ---------------------------- */

async function normalizePositions(tx: Tx, section: string) {
  const rows = await tx.select().from(categories).where(eq(categories.section, section)).orderBy(asc(categories.position), asc(categories.id));
  for (let i = 0; i < rows.length; i++) if (rows[i].position !== i) await tx.update(categories).set({ position: i }).where(eq(categories.id, rows[i].id));
}

const categorySave: Handler = async (tx, u, p) => {
  needAdmin(u);
  const name = str(p.name, 80);
  if (!name) fail("Įveskite kategorijos pavadinimą");
  const section = str(p.section, 20);
  if (!SECTION_KEYS.includes(section)) fail("Pasirinkite pagrindinę skiltį");
  const displayType = str(p.displayType, 20);
  if (!DISPLAY_KEYS.includes(displayType)) fail("Pasirinkite atvaizdavimo tipą");
  const trackingType = str(p.trackingType, 20);
  if (!TRACKING_KEYS.includes(trackingType)) fail("Pasirinkite apskaitos tipą");
  const color = /^#[0-9a-fA-F]{6}$/.test(str(p.color, 7)) ? str(p.color, 7) : "#7c3aed";
  const vals = {
    name,
    icon: str(p.icon, 8) || "📦",
    color,
    section,
    displayType,
    trackingType,
    defaultUnit: str(p.defaultUnit, 12) || "vnt.",
    defaultMin: Math.max(0, numOr(p.defaultMin, 0)),
  };
  if (p.id) {
    const cat = await getCat(tx, int(p.id));
    if (cat.locked) fail("Foto popieriaus kategorija fiksuota ir nekeičiama");
    if (displayType !== cat.displayType) {
      const n = await tx.select({ id: items.id }).from(items).where(eq(items.categoryId, cat.id)).limit(1);
      if (n.length) fail("Kategorijoje yra prekių – atvaizdavimo tipo keisti negalima. Sukurkite naują kategoriją.");
    }
    let position = cat.position;
    if (section !== cat.section) {
      const cnt = await tx.select({ id: categories.id }).from(categories).where(eq(categories.section, section));
      position = cnt.length;
    }
    await tx.update(categories).set({ ...vals, position }).where(eq(categories.id, cat.id));
    if (section !== cat.section) await normalizePositions(tx, cat.section);
    return { id: cat.id };
  }
  const cnt = await tx.select({ id: categories.id }).from(categories).where(eq(categories.section, section));
  const [row] = await tx.insert(categories).values({ ...vals, position: cnt.length }).returning({ id: categories.id });
  return { id: row.id };
};

const categoryMove: Handler = async (tx, u, p) => {
  needAdmin(u);
  const cat = await getCat(tx, int(p.id));
  if (cat.locked) fail("Foto popieriaus kategorijos perkelti negalima");
  await normalizePositions(tx, cat.section);
  const rows = await tx.select().from(categories).where(eq(categories.section, cat.section)).orderBy(asc(categories.position), asc(categories.id));
  const i = rows.findIndex((r) => r.id === cat.id);
  const j = i + (Number(p.dir) < 0 ? -1 : 1);
  if (j < 0 || j >= rows.length) return {};
  if (rows[j].locked) return {};
  await tx.update(categories).set({ position: j }).where(eq(categories.id, rows[i].id));
  await tx.update(categories).set({ position: i }).where(eq(categories.id, rows[j].id));
  return {};
};

const categoryDelete: Handler = async (tx, u, p) => {
  needAdmin(u);
  const cat = await getCat(tx, int(p.id));
  if (cat.locked) fail("Foto popieriaus kategorijos šalinti negalima");
  await tx.delete(categories).where(eq(categories.id, cat.id));
  await normalizePositions(tx, cat.section);
  return {};
};

/* ------------------------------ users ------------------------------ */

async function activeAdminCount(tx: Tx) {
  const r = await tx.select({ id: users.id }).from(users).where(and(eq(users.role, "admin"), eq(users.active, true)));
  return r.length;
}

const userSave: Handler = async (tx, u, p) => {
  needAdmin(u);
  const name = str(p.name, 80);
  const email = str(p.email, 120).toLowerCase();
  const role = p.role === "admin" ? "admin" : "worker";
  const password = typeof p.password === "string" ? p.password : "";
  if (!name) fail("Įveskite vardą");
  if (!/^\S+@\S+\.\S+$/.test(email)) fail("Neteisingas el. pašto adresas");
  if (password && password.length < 8) fail("Slaptažodis turi būti bent 8 simbolių");
  const emoji = str(p.emoji, 8) || "🙂";
  const active = p.active !== false;
  if (p.id) {
    const id = int(p.id);
    const rows = await tx.select().from(users).where(eq(users.id, id));
    const target = rows[0];
    if (!target) fail("Darbuotojas nerastas");
    if (target.role === "admin" && target.active && (role !== "admin" || !active) && (await activeAdminCount(tx)) <= 1)
      fail("Turi likti bent vienas aktyvus administratorius");
    const dup = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
    if (dup[0] && dup[0].id !== id) fail("Toks el. paštas jau naudojamas");
    const set: P = { name, email, role, active, emoji };
    if (password) set.passwordHash = hashPassword(password);
    await tx.update(users).set(set).where(eq(users.id, id));
    if (!active || password) await tx.delete(sessions).where(eq(sessions.userId, id));
    return { id };
  }
  if (password.length < 8) fail("Slaptažodis turi būti bent 8 simbolių");
  const dup = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (dup[0]) fail("Toks el. paštas jau naudojamas");
  const [row] = await tx
    .insert(users)
    .values({ name, email, role, active, emoji, passwordHash: hashPassword(password) })
    .returning({ id: users.id });
  return { id: row.id };
};

const userDelete: Handler = async (tx, u, p) => {
  needAdmin(u);
  const id = int(p.id);
  if (id === u.id) fail("Savo paskyros ištrinti negalima");
  const rows = await tx.select().from(users).where(eq(users.id, id));
  if (!rows[0]) return {};
  if (rows[0].role === "admin" && rows[0].active && (await activeAdminCount(tx)) <= 1) fail("Turi likti bent vienas administratorius");
  await tx.delete(users).where(eq(users.id, id));
  return {};
};

const savePrefs: Handler = async (tx, u, p) => {
  const inP = (p.prefs ?? {}) as P;
  const time = (v: unknown, d: string) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
  const prefs = {
    theme: ["violet", "ocean", "emerald"].includes(inP.theme) ? inP.theme : "emerald",
    mode: ["light", "dark", "auto"].includes(inP.mode) ? inP.mode : "auto",
    darkFrom: time(inP.darkFrom, "18:00"),
    darkTo: time(inP.darkTo, "09:00"),
    view: inP.view === "table" ? "table" : "cards",
    performanceMode: inP.performanceMode === true,
  };
  const set: P = { prefs };
  if (typeof p.emoji === "string" && p.emoji.trim()) set.emoji = str(p.emoji, 8);
  await tx.update(users).set(set).where(eq(users.id, u.id));
  return { prefs };
};

const settingsSave: Handler = async (tx, u, p) => {
  needAdmin(u);
  let value: unknown;
  if (p.key === "units") {
    const arr = (Array.isArray(p.value) ? p.value : []).map((x: unknown) => str(x, 12)).filter(Boolean);
    value = Array.from(new Set(arr)).slice(0, 40);
    if (!(value as string[]).length) fail("Reikalingas bent vienas matavimo vienetas");
  } else if (p.key === "labHours") {
    const arr = Array.isArray(p.value) ? p.value : [];
    if (arr.length !== 7) fail("Neteisingi darbo laiko duomenys");
    const t = /^([01]\d|2[0-3]):[0-5]\d$/;
    value = arr.map((d: P) => {
      if (!t.test(d.open) || !t.test(d.close)) fail("Neteisingas laiko formatas");
      return { closed: !!d.closed, open: d.open, close: d.close };
    });
  } else fail("Nežinomas nustatymas");
  await tx.insert(settings).values({ key: p.key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  return {};
};

const handlers: Record<string, Handler> = {
  adjust,
  setDiameter,
  itemSave,
  itemDelete,
  offcutUse,
  qrSet,
  orderCreate,
  orderUpdate,
  orderCancel,
  orderReceive,
  generalCreate,
  generalUpdate: orderUpdate,
  generalDone,
  generalDelete,
  categorySave,
  categoryMove,
  categoryDelete,
  userSave,
  userDelete,
  savePrefs,
  settingsSave,
};
const NO_BUMP = new Set(["savePrefs"]);

export async function runOp(user: SessionUser, body: P) {
  const h = handlers[String(body.op)];
  if (!h) fail("Nežinoma operacija");
  return db.transaction(async (tx) => {
    const r = await h(tx, user, body);
    if (!NO_BUMP.has(body.op)) await tx.update(appMeta).set({ rev: sql`${appMeta.rev} + 1` }).where(eq(appMeta.id, 1));
    return r;
  });
}
