"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { useApp } from "@/components/store";
import { CardsSkeleton, Emo, Empty, Ic } from "@/components/ui";
import { ItemCard, ItemTable } from "@/components/ItemCard";
import { PHOTO_WIDTHS, SECTIONS, statusOf, SURFACES } from "@/lib/calc";
import type { Category, Item } from "@/lib/types";

function CategoryBlock({ cat, items }: { cat: Category; items: Item[] }) {
  const { idx, isAdmin, openModal, prefs, savePrefs } = useApp();
  const view = prefs.view ?? "cards";
  const sorted = useMemo(() => {
    if (!idx || cat.locked) return items;
    const act: Item[] = [];
    const un: Item[] = [];
    for (const it of items) (statusOf(it, idx).unused ? un : act).push(it);
    return [...act, ...un]; // unused items always at the bottom
  }, [items, idx, cat.locked]);
  const compact = cat.displayType === "compact";

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="hoverable grid h-11 w-11 place-items-center rounded-2xl text-2xl" style={{ background: `color-mix(in oklab, ${cat.color} 20%, transparent)` }}><Emo>{cat.icon}</Emo></span>
        <div>
          <h2 className="text-2xl font-extrabold leading-tight">{cat.name}</h2>
          <div className="text-xs text-muted">{items.length} pozicijų{cat.locked ? " · fiksuota struktūra" : ""}</div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {!compact && !cat.locked && (
            <div className="flex rounded-xl border border-line bg-surface p-0.5">
              <button className={`icon-btn !rounded-lg ${view === "cards" ? "!bg-soft !text-accent" : ""}`} onClick={() => savePrefs({ view: "cards" })} aria-label="Kortelės"><Ic name="grid" size={16} /></button>
              <button className={`icon-btn !rounded-lg ${view === "table" ? "!bg-soft !text-accent" : ""}`} onClick={() => savePrefs({ view: "table" })} aria-label="Lentelė"><Ic name="table" size={16} /></button>
            </div>
          )}
          {cat.locked && (
            <div className="flex rounded-xl border border-line bg-surface p-0.5">
              <button className={`icon-btn !rounded-lg ${view === "cards" ? "!bg-soft !text-accent" : ""}`} onClick={() => savePrefs({ view: "cards" })} aria-label="Kortelės"><Ic name="grid" size={16} /></button>
              <button className={`icon-btn !rounded-lg ${view === "table" ? "!bg-soft !text-accent" : ""}`} onClick={() => savePrefs({ view: "table" })} aria-label="Lentelė"><Ic name="table" size={16} /></button>
            </div>
          )}
          {isAdmin && !cat.locked && (
            <button className="btn btn-primary btn-sm" onClick={() => openModal({ type: "item", categoryId: cat.id })}><Ic name="plus" size={15} /> Prekė</button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <Empty emoji="🫥" title="Čia dar nėra prekių" text={isAdmin ? "Spauskite „+ Prekė“, kad pridėtumėte pirmą." : "Prekes prideda administratorius."} />
      ) : cat.displayType === "photo_paper" ? (
        view === "table" ? <ItemTable items={sorted.slice().sort(photoSort)} /> : <PhotoPaper items={items} />
      ) : compact || view === "table" ? (
        <ItemTable items={sorted} dense={compact} />
      ) : (
        <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((it) => <ItemCard key={it.id} item={it} />)}
        </div>
      )}
    </section>
  );
}

const photoSort = (a: Item, b: Item) =>
  SURFACES.findIndex((s) => s.key === a.params.surface) - SURFACES.findIndex((s) => s.key === b.params.surface) ||
  PHOTO_WIDTHS.indexOf(a.params.width) - PHOTO_WIDTHS.indexOf(b.params.width);

// Fixed structure: SILK -> LUSTRE -> GLOSSY, each with 12,7 / 15,2 / 30,5 cm
function PhotoPaper({ items }: { items: Item[] }) {
  return (
    <div className="space-y-6">
      {SURFACES.map((s) => (
        <div key={s.key} className="rounded-3xl p-4" style={{ background: `color-mix(in oklab, ${s.color} 9%, transparent)`, border: `1px solid color-mix(in oklab, ${s.color} 28%, transparent)` }}>
          <div className="mb-3 flex items-center gap-3">
            <span className="h-8 w-1.5 rounded-full" style={{ background: s.color, boxShadow: `0 0 14px ${s.color}` }} />
            <h3 className="text-2xl font-extrabold tracking-wide" style={{ color: s.color }}>{s.label}</h3>
          </div>
          <div className="grid items-start gap-4 md:grid-cols-3">
            {PHOTO_WIDTHS.map((w) => {
              const it = items.find((i) => i.params.surface === s.key && Number(i.params.width) === w);
              return it ? <ItemCard key={it.id} item={it} color={s.color} /> : <div key={w} className="panel p-5 text-sm text-muted">Trūksta pozicijos {w} cm</div>;
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SectionPage() {
  const { section } = useParams<{ section: string }>();
  const { snap, checkSync } = useApp();
  const sec = SECTIONS.find((s) => s.key === section);

  // opening a category checks for newer data (single cheap request)
  useEffect(() => {
    checkSync();
  }, [section]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sec) return <Empty emoji="🤷" title="Tokios skilties nėra" />;
  if (!snap) {
    return (
      <div className="space-y-5">
        <h1 className="text-3xl font-extrabold">{sec.emoji} {sec.label}</h1>
        <CardsSkeleton />
      </div>
    );
  }
  const cats = snap.categories.filter((c) => c.section === sec.key);
  return (
    <div className="space-y-10">
      <div className="flex items-center gap-3">
        <span className="hoverable text-4xl"><Emo>{sec.emoji}</Emo></span>
        <h1 className="text-3xl font-extrabold tracking-tight">{sec.label}</h1>
      </div>
      {cats.length === 0 && (
        <Empty emoji="🗂️" title="Šioje skiltyje dar nėra kategorijų" text="Administratorius gali jas sukurti nustatymuose.">
          <Link href="/settings" className="btn btn-primary mt-2">⚙️ Į nustatymus</Link>
        </Empty>
      )}
      {cats.map((c) => (
        <CategoryBlock key={c.id} cat={c} items={snap.items.filter((i) => i.categoryId === c.id && !i.parentId)} />
      ))}
    </div>
  );
}
