import type { Category, Item, Order, Snapshot } from "./types";

export const SECTIONS = [
  { key: "photo", label: "Foto medžiagos", emoji: "📸", href: "/s/photo", color: "#ec4899" },
  { key: "wide", label: "Plačiaformatė spauda", emoji: "🖨️", href: "/s/wide", color: "#0ea5e9" },
  { key: "sublimation", label: "Sublimacija", emoji: "☕", href: "/s/sublimation", color: "#f97316" },
  { key: "poremiai", label: "Poremiai", emoji: "🧩", href: "/s/poremiai", color: "#8b5cf6" },
  { key: "framing", label: "Rėminimas", emoji: "🖼️", href: "/s/framing", color: "#a16207" },
  { key: "walldecor", label: "Wall Decor", emoji: "🎨", href: "/s/walldecor", color: "#14b8a6" },
  { key: "other", label: "Kita", emoji: "📦", href: "/s/other", color: "#64748b" },
] as const;

export const DISPLAY_TYPES: Record<string, string> = {
  standard: "Standartinės prekės",
  tanks: "Bakai ir dalinės talpos",
  bottles: "Buteliukai ir procentinės talpos",
  rolls: "Rulonai",
  sheets: "Plokštės ir atraižos",
  baguettes: "Bagetai",
  variants: "Dydžių ir variantų grupės",
  compact: "Kompaktiškas sąrašas",
  photo_paper: "Foto popierius (fiksuota)",
};

export const TRACKING_TYPES: Record<string, string> = {
  whole: "Sveiki vienetai",
  decimal: "Dalinis kiekis (0,5 / 0,1)",
  percent: "Procentai (gali viršyti 100 %)",
};

export const DEFAULT_UNITS = ["vnt.", "rul.", "bak.", "m", "m²", "%", "l", "kg", "pak.", "kompl."];

export const SURFACES = [
  { key: "silk", label: "SILK", color: "#ec4899" },
  { key: "lustre", label: "LUSTRE", color: "#3b82f6" },
  { key: "glossy", label: "GLOSSY", color: "#10b981" },
] as const;
export const PHOTO_WIDTHS = [12.7, 15.2, 30.5] as const;

export const TANK_COLORS: Record<string, { label: string; color: string }> = {
  // Mimaki JV100-160: 8 spalvų rašalo komplektas
  magenta: { label: "Magenta", color: "#d946ef" },
  orange: { label: "Orange", color: "#f28c28" },
  cyan: { label: "Cyan", color: "#168fc4" },
  lightBlack: { label: "Light Black", color: "#96999c" },
  yellow: { label: "Yellow", color: "#eab308" },
  lightMagenta: { label: "Light Magenta", color: "#f4c3d8" },
  black: { label: "Black", color: "#202020" },
  lightCyan: { label: "Light Cyan", color: "#c8edf2" },

  // Kitos spalvos naudojamos kitų tipų talpoms
  blue: { label: "Mėlyna", color: "#2563eb" },
  pink: { label: "Rausva", color: "#ec4899" },
  green: { label: "Žalia", color: "#16a34a" },
};

export function round(n: number, d = 3) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}
export function fmt(n: number | null | undefined, maxDec = 2) {
  if (n === null || n === undefined || Number.isNaN(n)) return "–";
  return String(round(n, maxDec)).replace(".", ",");
}
export function parseNum(s: string | number | null | undefined): number {
  if (typeof s === "number") return s;
  if (!s) return NaN;
  const v = Number(String(s).trim().replace(",", ".").replace(/\s/g, ""));
  return v;
}
export function norm(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[×*]/g, "x")
    .replace(/,/g, ".")
    .replace(/ą/g, "a")
    .trim();
}

export function stepsFor(trackingType: string): number[] {
  if (trackingType === "decimal") return [0.1, 0.5, 1];
  if (trackingType === "percent") return [1, 5, 10];
  return [1, 5, 10];
}

export function rollPct(newD: number, emptyD: number, curD: number) {
  if (!(newD > emptyD)) return 0;
  const p = ((curD - emptyD) / (newD - emptyD)) * 100;
  return round(Math.min(100, Math.max(0, p)), 1);
}

export type Index = {
  byId: Map<number, Item>;
  children: Map<number, Item[]>;
  orderByItem: Map<number, Order>;
  catById: Map<number, Category>;
};

export function buildIndex(s: Snapshot): Index {
  const byId = new Map<number, Item>();
  const children = new Map<number, Item[]>();
  const orderByItem = new Map<number, Order>();
  const catById = new Map<number, Category>();
  for (const c of s.categories) catById.set(c.id, c);
  for (const it of s.items) {
    byId.set(it.id, it);
    if (it.parentId) {
      const arr = children.get(it.parentId) ?? [];
      arr.push(it);
      children.set(it.parentId, arr);
    }
  }
  for (const o of s.orders) if (o.type === "item" && o.status === "active" && o.itemId) orderByItem.set(o.itemId, o);
  return { byId, children, orderByItem, catById };
}

export type Status = {
  critical: boolean;
  ordered: boolean;
  unused: boolean;
  missing: number;
  order?: Order;
};

export function statusOf(item: Item, idx: Index): Status {
  const kids = idx.children.get(item.id) ?? [];
  const cat = idx.catById.get(item.categoryId);
  const dt = cat?.displayType;
  const order = idx.orderByItem.get(item.id);
  if (item.kind === "roll" || item.kind === "offcut") {
    return { critical: false, ordered: false, unused: false, missing: 0 };
  }
  let critical = item.qty < item.minReserve;
  let ordered = !!order;
  if (dt === "variants" && item.kind === "item") {
    critical = critical || kids.some((k) => k.qty < k.minReserve);
    ordered = ordered || kids.some((k) => idx.orderByItem.has(k.id));
  }
  let unused = item.qty === 0 && item.minReserve === 0;
  if (dt === "variants" && item.kind === "item") unused = unused && kids.every((k) => k.qty === 0 && k.minReserve === 0);
  if (dt === "sheets") unused = unused && kids.every((k) => k.qty === 0);
  if (ordered) unused = false;
  return {
    critical,
    ordered,
    unused,
    missing: item.qty < item.minReserve ? round(item.minReserve - item.qty) : 0,
    order,
  };
}

export function itemLabel(item: Item, idx: Index) {
  if (item.parentId) {
    const p = idx.byId.get(item.parentId);
    if (p) return `${p.name} · ${item.name}`;
  }
  return item.name;
}

export function isComputedParent(item: Item, idx: Index) {
  const dt = idx.catById.get(item.categoryId)?.displayType;
  return item.kind === "item" && (dt === "variants" || dt === "rolls");
}
export function isOrderable(item: Item, idx: Index) {
  if (item.kind === "roll" || item.kind === "offcut") return false;
  if (item.kind === "item" && idx.catById.get(item.categoryId)?.displayType === "variants") return false;
  return true;
}
export function isAdjustable(item: Item, idx: Index) {
  if (item.kind === "roll") return false;
  if (item.kind === "item" && isComputedParent(item, idx)) return false;
  return true;
}

export function rollSummary(rolls: Item[]) {
  let useful = 0;
  let capacity = 0;
  let equiv = 0;
  let hasLen = false;
  for (const r of rolls) {
    const len = Number(r.params.length) > 0 ? Number(r.params.length) : 0;
    if (len) hasLen = true;
    const w = len || 1;
    useful += (r.qty / 100) * w;
    capacity += w;
    equiv += r.qty / 100;
  }
  // when lengths are mixed with missing ones, fall back to equal weights
  if (hasLen && rolls.some((r) => !(Number(r.params.length) > 0))) {
    useful = equiv;
    capacity = rolls.length;
  }
  return {
    count: rolls.length,
    equiv: round(equiv, 2),
    pct: capacity ? round((useful / capacity) * 100, 1) : 0,
    meters: hasLen && rolls.every((r) => Number(r.params.length) > 0) ? round(useful, 1) : null,
  };
}

export function sheetArea(a: number, b: number, qty: number) {
  return round((a * b * qty) / 10000, 3);
}

export function searchItems(s: Snapshot, idx: Index, query: string, limit = 40): Item[] {
  const tokens = norm(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const out: Item[] = [];
  for (const it of s.items) {
    if (it.kind === "roll" || it.kind === "offcut") continue;
    const p = it.parentId ? idx.byId.get(it.parentId) : undefined;
    const cat = idx.catById.get(it.categoryId);
    const hay = norm(
      [it.name, it.code, it.description, p?.name, p?.code, cat?.name, it.params.width ? `${it.params.width} cm` : "", it.params.surface]
        .filter(Boolean)
        .join(" "),
    );
    if (tokens.every((t) => hay.includes(t))) out.push(it);
    if (out.length >= limit) break;
  }
  return out;
}

export function timeAgo(iso: string | null) {
  if (!iso) return "–";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "ką tik";
  if (m < 60) return `prieš ${m} min.`;
  const h = Math.round(m / 60);
  if (h < 24) return `prieš ${h} val.`;
  return new Date(iso).toLocaleDateString("lt-LT");
}
export function fmtDateTime(iso: string | null) {
  if (!iso) return "–";
  const d = new Date(iso);
  return d.toLocaleDateString("lt-LT") + " " + d.toLocaleTimeString("lt-LT", { hour: "2-digit", minute: "2-digit" });
}

/** Leaf-level alerts: critical = qty strictly below the minimum; ordered = active item order. Unused items never appear. */
export function listAlerts(s: Snapshot, idx: Index) {
  const critical: Item[] = [];
  const ordered: Item[] = [];
  for (const it of s.items) {
    if (it.kind !== "item" && it.kind !== "variant") continue;
    const st = statusOf(it, idx);
    if (st.unused) continue;
    if (it.qty < it.minReserve) critical.push(it);
    if (idx.orderByItem.has(it.id)) ordered.push(it);
  }
  return { critical, ordered };
}
