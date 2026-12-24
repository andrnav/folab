"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/store";
import { CardsSkeleton, Emo, Empty, Ic, Modal } from "@/components/ui";
import { ItemCard, ItemTable } from "@/components/ItemCard";
import { fmt, isAdjustable, isOrderable, PHOTO_WIDTHS, SECTIONS, statusOf, SURFACES } from "@/lib/calc";
import type { Category, Item } from "@/lib/types";


function PoremiaiColumns({ items }: { items: Item[] }) {
  const { idx, isAdmin, openModal, openOrder, call, toast } = useApp();
  if (!idx) return null;

  const parsed = items.map((item) => {
    const match = item.name.match(/(\d+(?:[.,]\d+)?)\s*[x×х]\s*(\d+(?:[.,]\d+)?)/i);
    if (!match) return { item, shortSide: null as number | null, longSide: null as number | null };
    const first = Number(match[1].replace(",", "."));
    const second = Number(match[2].replace(",", "."));
    return { item, shortSide: Math.min(first, second), longSide: Math.max(first, second) };
  });

  const shortSides = Array.from(
    new Set(parsed.flatMap((entry) => entry.shortSide === null ? [] : [entry.shortSide]))
  ).sort((a, b) => a - b);

  const renderItem = (item: Item) => {
    const status = statusOf(item, idx);
    const adjustable = isAdjustable(item, idx);
    const orderable = isOrderable(item, idx);
    const cardState = status.unused ? "unused" : status.critical && status.ordered ? "both" : status.critical ? "critical" : status.ordered ? "ordered" : "normal";

    return (
      <article key={item.id} className={`icard s-${cardState} min-w-0`}>
        <div className="p-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-xl font-extrabold leading-tight tracking-tight" title={item.name}>
              {item.name.replace(/\\s*[x×х]\\s*/i, " × ")}
            </span>
            {isAdmin && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  className="icon-btn !h-7 !w-7 !min-h-7"
                  onClick={() => openModal({ type: "item", itemId: item.id })}
                  title="Redaguoti prekę"
                  aria-label={`Redaguoti ${item.name}`}
                >
                  <Ic name="edit" size={14} />
                </button>
                {!idx.catById.get(item.categoryId)?.locked && (
                  <button
                    type="button"
                    className="icon-btn danger !h-7 !w-7 !min-h-7"
                    onClick={() => openModal({
                      type: "confirm",
                      title: "Ištrinti prekę?",
                      text: `„${item.name}“ ir visi susiję duomenys (variantai, užsakymai) bus negrįžtamai ištrinti.`,
                      confirmLabel: "Ištrinti",
                      danger: true,
                      onConfirm: async () => {
                        const result = await call("itemDelete", { id: item.id });
                        if (result.ok) toast("Ištrinta", "info");
                        else toast(result.error || "Nepavyko ištrinti", "err");
                      },
                    })}
                    title="Ištrinti prekę"
                    aria-label={`Ištrinti ${item.name}`}
                  >
                    <Ic name="trash" size={14} />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-lg font-extrabold leading-tight tracking-tight tabular-nums">
              {fmt(item.qty)} {item.unit}
            </span>
            {status.ordered && status.order?.qty != null && status.order.qty > 0 && (
              <span className="text-lg font-extrabold leading-tight tracking-tight text-ord tabular-nums">
                +{fmt(status.order.qty)}
              </span>
            )}
          </div>

          <div className="mt-1 text-[11px] leading-tight">
            {status.missing > 0 && !status.unused && (
              <span className="font-bold text-crit">Trūksta {fmt(status.missing)} {item.unit}</span>
            )}
            <span className="text-muted">
              {status.missing > 0 && !status.unused ? " · " : ""}
              Min. rezervas: <b className="font-semibold">{fmt(item.minReserve)} {item.unit}</b>
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2">
            {adjustable && (
              <button type="button" className="btn btn-primary min-w-0 flex-1 !min-h-9 !px-2 !py-1.5"
                onClick={() => openModal({ type: "adjust", itemId: item.id })}
                title="Koreguoti likutį" aria-label={`Koreguoti ${item.name}`}>
                ✏️
              </button>
            )}
            {orderable && (
              <button type="button" className={`btn min-w-0 flex-1 !min-h-9 !px-2 !py-1.5 ${status.ordered ? "btn-amber" : "btn-ghost"}`}
                onClick={() => openOrder(item.id)}
                title={status.ordered ? "Užsakyta" : "Užsakyti"} aria-label={`Užsakyti ${item.name}`}>
                🛒
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  const unparsed = parsed.filter((entry) => entry.shortSide === null || entry.longSide === null);

  return (
    <div className="space-y-5">
      {shortSides.map((shortSide) => {
        const rowItems = parsed
          .filter((entry) => entry.shortSide === shortSide && entry.longSide !== null)
          .sort((a, b) => (a.longSide ?? 0) - (b.longSide ?? 0));
        return (
          <section key={shortSide} className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="h-7 w-1 rounded-full bg-accent" />
              <h3 className="text-base font-extrabold">{shortSide} cm kraštinė</h3>
              <span className="text-xs text-muted">{rowItems.length} matm.</span>
            </div>
            <div className="grid grid-cols-2 items-start gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {rowItems.map((entry) => renderItem(entry.item))}
            </div>
          </section>
        );
      })}
      {unparsed.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-muted">Kiti porėmiai</h3>
          <div className="grid grid-cols-2 items-start gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {unparsed.map((entry) => renderItem(entry.item))}
          </div>
        </section>
      )}
    </div>
  );
}


function PoremiaiBulkAdjust({ items, onClose }: { items: Item[]; onClose: () => void }) {
  const { call, toast } = useApp();
  const [values, setValues] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const changes = items.flatMap((item) => {
    const raw = values[item.id]?.trim();
    if (!raw) return [];
    const next = Number(raw.replace(",", "."));
    if (!Number.isFinite(next) || next < 0 || !Number.isInteger(next)) return [{ item, next, delta: 0, invalid: true }];
    const delta = Math.round((next - item.qty) * 1000) / 1000;
    return delta === 0 ? [] : [{ item, next, delta, invalid: false }];
  });
  const invalid = changes.some((change) => change.invalid);
  const changed = changes.filter((change) => !change.invalid);

  async function save() {
    if (busy || invalid) return;
    if (changed.length === 0) {
      onClose();
      return;
    }
    setBusy(true);
    setError("");
    for (const change of changed) {
      const result = await call("adjust", {
        id: change.item.id,
        delta: change.delta,
        opId: `bulk-${Date.now()}-${change.item.id}-${Math.random().toString(36).slice(2, 8)}`,
      });
      if (!result.ok) {
        setError(`${change.item.name}: ${result.error || "Nepavyko išsaugoti"}. Kiti pakeitimai nebuvo atlikti.`);
        setBusy(false);
        return;
      }
    }
    toast(`Atnaujinta ${changed.length} porėmių likučių`, "ok");
    setBusy(false);
    onClose();
  }

  return (
    <Modal
      title="Greitas porėmių likučių įvedimas"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Atšaukti</button>
          <button className="btn btn-primary" onClick={save} disabled={busy || invalid}>
            {busy && <span className="spinner" />} Išsaugoti {changed.length > 0 ? `(${changed.length})` : ""}
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">
        Įrašyk tik naujus galutinius likučius. Tušti laukai ir nepakeisti kiekiai bus praleisti.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => {
          const raw = values[item.id] ?? "";
          const entered = raw.trim() !== "";
          const parsed = entered ? Number(raw.replace(",", ".")) : item.qty;
          const valid = !entered || (Number.isFinite(parsed) && parsed >= 0 && Number.isInteger(parsed));
          const delta = entered && valid ? parsed - item.qty : 0;
          return (
            <label key={item.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface2 p-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{item.name}</span>
                <span className="block text-xs text-muted">Dabar: {fmt(item.qty)} {item.unit}</span>
              </span>
              <span className="w-24 shrink-0">
                <input
                  className={`input !px-2 !py-2 text-right font-bold ${!valid ? "border-red-500" : ""}`}
                  inputMode="numeric"
                  placeholder={fmt(item.qty)}
                  value={raw}
                  onChange={(event) => setValues((current) => ({ ...current, [item.id]: event.target.value }))}
                  aria-label={`Naujas ${item.name} likutis`}
                />
                <span className={`mt-1 block text-right text-xs font-bold ${!entered || !valid || delta === 0 ? "text-muted" : delta > 0 ? "text-emerald-500" : "text-rose-500"}`}>
                  {!entered || !valid || delta === 0 ? "—" : `${delta > 0 ? "+" : ""}${fmt(delta)} ${item.unit}`}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {invalid && <p className="mt-3 text-sm font-semibold text-rose-500">Porėmių kiekiai turi būti sveiki neneigiami skaičiai.</p>}
      {error && <p role="alert" className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-500">{error}</p>}
    </Modal>
  );
}

function CategoryBlock({ cat, items }: { cat: Category; items: Item[] }) {
  const { idx, isAdmin, openModal, prefs, savePrefs, snap } = useApp();
  const [bulkOpen, setBulkOpen] = useState(false);
  const view = prefs.view ?? "cards";
  const sorted = useMemo(() => {
    if (!idx || cat.locked) return items;
    const act: Item[] = [];
    const un: Item[] = [];
    for (const it of items) (statusOf(it, idx).unused ? un : act).push(it);
    return [...act, ...un]; // unused items always at the bottom
  }, [items, idx, cat.locked]);
  const compact = cat.displayType === "compact";
  const [historyNow, setHistoryNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setHistoryNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const categoryLogs = (snap?.log ?? [])
    .filter((entry) => entry.categoryId === cat.id && ["add", "take", "set", "receive"].includes(entry.kind))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5);
  const historyAgo = (value: string) => {
    const minutes = Math.max(0, Math.floor((historyNow - new Date(value).getTime()) / 60000));
    if (minutes < 60) return `${minutes} min.`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)} val.`;
    return `${Math.floor(minutes / 1440)} d.`;
  };

  return (
    <section className={cat.displayType === "photo_paper" ? "space-y-3" : "space-y-3 rounded-2xl border border-line bg-surface/55 p-3 shadow-sm sm:p-4"}>
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h2 className="text-2xl font-extrabold leading-tight">{cat.name}</h2>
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
          {cat.section === "poremiai" && items.length > 0 && (
            <button className="btn btn-soft btn-sm" onClick={() => setBulkOpen(true)}>
              <Ic name="edit" size={15} /> Greitas likučių įvedimas
            </button>
          )}
          {isAdmin && !cat.locked && (
            <button className="btn btn-primary btn-sm" onClick={() => openModal({ type: "item", categoryId: cat.id })}><Ic name="plus" size={15} /> Prekė</button>
          )}
        </div>
      </div>

      {categoryLogs.length > 0 && (
        <div className="hidden min-w-0 items-center gap-3 rounded-xl border border-line bg-surface/70 px-3 py-2.5 lg:flex shadow-sm">
          <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-muted">
            <Ic name="history" size={15} />
            <span>Istorija</span>
          </div>
          <div className="stock-history flex min-w-0 flex-1 items-center gap-4 overflow-hidden">
            {categoryLogs.map((entry) => {
              const isRollOrSheet = entry.itemKind === "roll" || entry.itemKind === "offcut" || entry.categoryDisplayType === "rolls" || entry.categoryDisplayType === "variants" || entry.categorySection === "poremiai";
              const isReceived = entry.kind === "receive";
              const amount = isRollOrSheet
                ? `${fmt(entry.historyQtyAfter ?? entry.qtyAfter)} ${entry.historyUnit ?? entry.itemUnit}`
                : `${entry.delta > 0 ? "+" : entry.delta < 0 ? "−" : ""}${fmt(Math.abs(entry.delta))} ${entry.itemUnit}`;
              return (
                <span key={entry.id} className="stock-history-item inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-r border-line/80 pr-4 text-xs last:border-r-0 last:pr-0"
                  title={`${entry.itemName} · ${entry.userName || "Nežinomas darbuotojas"} · ${historyAgo(entry.createdAt)}`}>
                  <Ic name="clock" size={12} className="text-muted" />
                  <span className="text-muted">{historyAgo(entry.createdAt)}</span>
                  <span className="text-base leading-none" title={entry.userName || "Darbuotojas"}>{entry.userEmoji || "👤"}</span>
                  <span className="max-w-32 truncate font-medium">{entry.itemName}</span>
                  {isReceived ? (
                    <b className="tabular-nums text-amber-500">Gauta {`+${fmt(Math.abs(entry.delta))} ${entry.itemUnit}`}</b>
                  ) : isRollOrSheet ? (
                    <><Ic name="refresh-cw" size={12} className="text-muted" /><b className="tabular-nums">{amount}</b></>
                  ) : (
                    <b className={`tabular-nums ${entry.delta > 0 ? "text-emerald-500" : entry.delta < 0 ? "text-rose-500" : "text-muted"}`}>{amount}</b>
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <Empty emoji="🫥" title="Čia dar nėra prekių" text={isAdmin ? "Spauskite „+ Prekė“, kad pridėtumėte pirmą." : "Prekes prideda administratorius."} />
      ) : cat.displayType === "photo_paper" ? (
        view === "table" ? <ItemTable items={sorted.slice().sort(photoSort)} /> : <PhotoPaper items={items} />
      ) : cat.section === "poremiai" ? (
        <PoremiaiColumns items={sorted} />
      ) : compact || view === "table" ? (
        <ItemTable items={sorted} dense={compact} />
      ) : (
        <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((it) => <ItemCard key={it.id} item={it} />)}
        </div>
      )}
      {bulkOpen && cat.section === "poremiai" && <PoremiaiBulkAdjust items={sorted} onClose={() => setBulkOpen(false)} />}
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
