import { sql } from "drizzle-orm";
import { db } from "@/db";
import { appMeta, categories, items, users } from "@/db/schema";
import { hashPassword } from "./auth";

let seeding: Promise<void> | null = null;

export function ensureSeeded() {
  if (!seeding) {
    seeding = doSeed().catch((e) => {
      seeding = null;
      throw e;
    });
  }
  return seeding;
}

type CatSeed = {
  name: string;
  icon: string;
  color: string;
  section: string;
  displayType: string;
  trackingType: string;
  defaultUnit: string;
  locked?: boolean;
};

const CATS: CatSeed[] = [
  { name: "Foto popierius", icon: "📜", color: "#ec4899", section: "photo", displayType: "photo_paper", trackingType: "whole", defaultUnit: "rul.", locked: true },
  { name: "Foto chemija", icon: "🧪", color: "#3b82f6", section: "photo", displayType: "tanks", trackingType: "decimal", defaultUnit: "bak." },
  { name: "Kita", icon: "📦", color: "#64748b", section: "photo", displayType: "standard", trackingType: "whole", defaultUnit: "vnt." },
  { name: "Rulonai", icon: "🧻", color: "#0ea5e9", section: "wide", displayType: "rolls", trackingType: "percent", defaultUnit: "rul." },
  { name: "Rašalas", icon: "🎨", color: "#d946ef", section: "wide", displayType: "bottles", trackingType: "percent", defaultUnit: "%" },
  { name: "Kita", icon: "📦", color: "#64748b", section: "wide", displayType: "standard", trackingType: "whole", defaultUnit: "vnt." },
  { name: "Puodeliai", icon: "☕", color: "#f97316", section: "sublimation", displayType: "standard", trackingType: "whole", defaultUnit: "vnt." },
  { name: "Sublimacinis popierius", icon: "📃", color: "#fb923c", section: "sublimation", displayType: "standard", trackingType: "whole", defaultUnit: "rul." },
  { name: "Poremiai", icon: "🧩", color: "#8b5cf6", section: "poremiai", displayType: "compact", trackingType: "whole", defaultUnit: "vnt." },
  { name: "Pagrindai", icon: "🟫", color: "#a16207", section: "framing", displayType: "sheets", trackingType: "whole", defaultUnit: "vnt." },
  { name: "Bagetai", icon: "📏", color: "#b45309", section: "framing", displayType: "baguettes", trackingType: "whole", defaultUnit: "vnt." },
  { name: "Papildomos", icon: "🔩", color: "#78716c", section: "framing", displayType: "standard", trackingType: "whole", defaultUnit: "vnt." },
  { name: "Rėmeliai", icon: "🖼️", color: "#14b8a6", section: "walldecor", displayType: "variants", trackingType: "whole", defaultUnit: "vnt." },
  { name: "Papildomos", icon: "✨", color: "#0d9488", section: "walldecor", displayType: "standard", trackingType: "whole", defaultUnit: "vnt." },
  { name: "Kita", icon: "📦", color: "#64748b", section: "other", displayType: "standard", trackingType: "whole", defaultUnit: "vnt." },
];

async function doSeed() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(424242)`);
    await tx.insert(appMeta).values({ id: 1, rev: 0 }).onConflictDoNothing();
    const existing = await tx.select({ id: users.id }).from(users).limit(1);
    if (existing.length) return;

    const seedAdminEmail = process.env.SEED_ADMIN_EMAIL?.trim();
    const seedAdminPassword = process.env.SEED_ADMIN_PASSWORD;

    if (!seedAdminEmail) {
      throw new Error("SEED_ADMIN_EMAIL privalomas. Nustatyk jį aplinkos kintamuosiuose prieš kuriant administratoriaus paskyrą.");
    }

    if (!seedAdminPassword) {
      throw new Error("SEED_ADMIN_PASSWORD privalomas. Nustatyk jį aplinkos kintamuosiuose prieš kuriant administratoriaus paskyrą.");
    }

    const email = seedAdminEmail.toLowerCase();
    await tx.insert(users).values({
      email,
      name: "Administratorius",
      passwordHash: hashPassword(seedAdminPassword),
      role: "admin",
      emoji: "🧑‍🔬",
    });

    const pos: Record<string, number> = {};
    const catIds: Record<string, number> = {};
    for (const c of CATS) {
      pos[c.section] = (pos[c.section] ?? -1) + 1;
      const [row] = await tx
        .insert(categories)
        .values({ ...c, position: pos[c.section], locked: c.locked ?? false })
        .returning({ id: categories.id });
      catIds[`${c.section}:${c.name}`] = row.id;
    }
    const cid = (section: string, name: string) => catIds[`${section}:${name}`];

    // Fixed photo paper structure: 3 surfaces x 3 widths.
    const surfaces = [
      ["silk", "SILK"],
      ["lustre", "LUSTRE"],
      ["glossy", "GLOSSY"],
    ];
    for (const [key, label] of surfaces) {
      for (const w of [12.7, 15.2, 30.5]) {
        const wl = String(w).replace(".", ",");
        await tx.insert(items).values({
          categoryId: cid("photo", "Foto popierius"),
          name: `${label} ${wl}`,
          code: `FP-${label}-${wl.replace(",", "")}`,
          unit: "rul.",
          qty: 4,
          minReserve: 2,
          params: { surface: key, width: w },
        });
      }
    }

    // Starter data (editable / deletable by the administrator).
    const chem = cid("photo", "Foto chemija");
    await tx.insert(items).values([
      { categoryId: chem, name: "CD Developer", code: "CHEM-CD", unit: "bak.", qty: 2.5, minReserve: 1, params: { color: "blue" } },
      { categoryId: chem, name: "BF Bleach-Fix", code: "CHEM-BF", unit: "bak.", qty: 2, minReserve: 1, params: { color: "pink" } },
      { categoryId: chem, name: "STB Stabilizer", code: "CHEM-STB", unit: "bak.", qty: 1.5, minReserve: 1, params: { color: "yellow", small: true } },
    ]);

    const wide = cid("wide", "Rulonai");
    const [mat] = await tx
      .insert(items)
      .values({ categoryId: wide, name: "Matinis popierius 610 mm", code: "WF-MAT-610", unit: "rul.", qty: 1.4, minReserve: 1, params: { newD: 12, emptyD: 7.6, length: 30 } })
      .returning({ id: items.id });
    await tx.insert(items).values([
      { categoryId: wide, parentId: mat.id, kind: "roll", name: "Rulonas #1", unit: "%", qty: 100, params: { newD: 12, emptyD: 7.6, curD: 12, length: 30 } },
      { categoryId: wide, parentId: mat.id, kind: "roll", name: "Rulonas #2", unit: "%", qty: 40.9, params: { newD: 12, emptyD: 7.6, curD: 9.4, length: 30 } },
    ]);
    const ink = cid("wide", "Rašalas");
    await tx.insert(items).values([
      { categoryId: ink, name: "Cyan", code: "INK-C", unit: "%", qty: 85, minReserve: 20, params: { color: "cyan" } },
      { categoryId: ink, name: "Magenta", code: "INK-M", unit: "%", qty: 115, minReserve: 20, params: { color: "magenta" } },
      { categoryId: ink, name: "Yellow", code: "INK-Y", unit: "%", qty: 15, minReserve: 20, params: { color: "yellow" } },
      { categoryId: ink, name: "Black", code: "INK-K", unit: "%", qty: 60, minReserve: 20, params: { color: "black" } },
    ]);

    await tx.insert(items).values({ categoryId: cid("sublimation", "Puodeliai"), name: "Baltas puodelis 330 ml", code: "SUB-MUG-330", qty: 48, minReserve: 24 });

    const base = cid("framing", "Pagrindai");
    const [board] = await tx
      .insert(items)
      .values({ categoryId: base, name: "Kartonas juodas", code: "BASE-BLK", qty: 6, minReserve: 2, params: { a: 50, b: 70 } })
      .returning({ id: items.id });
    await tx.insert(items).values({ categoryId: base, parentId: board.id, kind: "offcut", name: "20×30", unit: "vnt.", qty: 2, params: { a: 20, b: 30 } });
    await tx.insert(items).values({ categoryId: cid("framing", "Bagetai"), name: "Bagetas B-101 (ąžuolas)", code: "BAG-101", qty: 3, minReserve: 2, params: { length: 3 } });

    const wd = cid("walldecor", "Rėmeliai");
    const [frame] = await tx
      .insert(items)
      .values({ categoryId: wd, name: "Rėmelis Classic juodas", code: "WD-CLS", qty: 90, minReserve: 20 })
      .returning({ id: items.id });
    const sizes: [string, number][] = [["10x15", 18], ["13x18", 22], ["15x21", 27], ["20x25", 11], ["21x30", 8], ["30x40", 4]];
    await tx.insert(items).values(
      sizes.map(([s, q]) => ({ categoryId: wd, parentId: frame.id, kind: "variant", name: s, code: `WD-CLS-${s}`, qty: q, minReserve: 5, params: {} })),
    );
  });
}
