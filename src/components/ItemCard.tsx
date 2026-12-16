"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useApp } from "./store";
import { Emo, Ic } from "./ui";
import {
  fmt,
  fmtDateTime,
  isAdjustable,
  isOrderable,
  round,
  rollSummary,
  sheetArea,
  statusOf,
  TANK_COLORS,
  type Index,
  type Status,
} from "@/lib/calc";
import type { Item } from "@/lib/types";

/* ----------------------------- small pieces ----------------------------- */

export function StatusBadges({ st, size = "md", showStock = true }: { st: Status; size?: "sm" | "md"; showStock?: boolean }) {
  const cls = size === "sm" ? "!text-[10px] !px-2 !py-0.5" : "";
  if (st.unused) return <span className={`badge b-gray ${cls}`}>Nenaudojama</span>;
  return (
    <>
      {st.critical ? <span className={`badge b-crit ${cls}`}>⚠ Trūksta</span> : showStock ? <span className={`badge b-ok ${cls}`}>● Sandėlyje</span> : null}
      {st.ordered && <span className={`badge b-ord ${cls}`}>🛒 Užsakyta</span>}
    </>
  );
}

function cardState(st: Status) {
  if (st.unused) return "unused";
  if (st.critical && st.ordered) return "both";
  if (st.critical) return "critical";
  if (st.ordered) return "ordered";
  return "normal";
}

function useAdminActions(item: Item) {
  const { openModal, call, toast, idx } = useApp();
  const cat = idx?.catById.get(item.categoryId);
  return {
    edit: () => openModal({ type: "item", itemId: item.id }),
    remove: () =>
      openModal({
        type: "confirm",
        title: "Ištrinti?",
        text: `„${item.name}“ ir visi susiję duomenys (variantai, užsakymai) bus negrįžtamai ištrinti.`,
        confirmLabel: "Ištrinti",
        danger: true,
        onConfirm: async () => {
          const r = await call("itemDelete", { id: item.id });
          if (r.ok) toast("Ištrinta", "info");
          else toast(r.error || "Nepavyko", "err");
        },
      }),
    canDelete: !cat?.locked,
  };
}

function AdminMenu({ item, show }: { item: Item; show: boolean }) {
  const a = useAdminActions(item);
  const closeMenu = (target: HTMLElement) => {
    target.closest("details")?.removeAttribute("open");
  };

  return (
    <details className="relative z-20 ml-auto shrink-0">
      <summary
        className="!flex !h-9 !w-9 cursor-pointer list-none items-center justify-center rounded-lg border text-fg transition-colors hover:bg-surface2 [&::-webkit-details-marker]:hidden"
        style={{ backgroundColor: "color-mix(in oklab, var(--surface) 35%, transparent)", borderColor: "color-mix(in oklab, var(--line) 65%, transparent)" }}
        aria-label={`Prekės ${item.name} veiksmai`}
        title="Daugiau veiksmų"
      >
        <span aria-hidden="true" className="flex flex-col items-center justify-center gap-[2px]">
          <span className="block h-[3px] w-[3px] rounded-full bg-current" />
          <span className="block h-[3px] w-[3px] rounded-full bg-current" />
          <span className="block h-[3px] w-[3px] rounded-full bg-current" />
        </span>
      </summary>
      <div className="absolute right-0 top-full z-50 mt-2 min-w-[190px] overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-xl">
        <Link
          href={`/item/${item.id}`}
          className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-fg hover:bg-surface2"
        >
          Atidaryti
        </Link>
        {show && (
          <>
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold hover:bg-surface2"
              onClick={(event) => { closeMenu(event.currentTarget); a.edit(); }}
            >
              <Ic name="edit" size={15} /> Koreguoti
            </button>
            <button
              type="button"
              disabled={!a.canDelete}
              title={!a.canDelete ? "Šios kategorijos prekių trinti negalima" : "Ištrinti prekę"}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-crit hover:bg-[var(--crit-bg)] disabled:cursor-not-allowed disabled:opacity-40"
              onClick={(event) => { closeMenu(event.currentTarget); a.remove(); }}
            >
              <Ic name="trash" size={15} /> Ištrinti
            </button>
          </>
        )}
      </div>
    </details>
  );
}

function OrderLine({ st, creator, unit }: { st: Status; creator?: string; unit: string }) {
  if (!st.order) return null;
  const o = st.order;
  return (
    <div className="mt-3 rounded-xl border border-[var(--ord-bd)] bg-[var(--ord-bg)] px-3 py-2 text-sm text-ord">
      🛒 Užsakyta{o.qty != null && <> <strong className="font-bold">{fmt(o.qty)} {unit}</strong></> } · {creator ?? "—"} · {fmtDateTime(o.createdAt)}
      {o.comment && <div className="mt-0.5 text-sm italic opacity-90"><strong className="font-bold">„{o.comment}“</strong></div>}
    </div>
  );
}

/* ----------------------------- visualisations ----------------------------- */


function TankViz({ qty, color, small }: { qty: number; color: string; small: boolean }) {
  const c = TANK_COLORS[color]?.color ?? "#2563eb";
  const count = Math.min(10, Math.max(1, Math.ceil(qty)));
  const w = small ? 30 : 42;
  const h = small ? 40 : 58;

  return (
    <div className="flex flex-wrap items-end gap-2">
      {Array.from({ length: count }).map((_, i) => {
        const fill = Math.max(0, Math.min(1, qty - i));

        return (
          <div key={i} className="flex flex-col items-center">
            <div className="h-1.5 w-3 rounded-t bg-[var(--line)]" />

            <div
              className="relative overflow-hidden rounded-lg border-2"
              style={{ width: w, height: h, borderColor: c }}
            >
              <div
                className="liquid absolute bottom-0 w-full"
                style={{
                  height: `${fill * 100}%`,
                  background: `linear-gradient(180deg, ${c}cc, ${c})`,
                }}
              />

              <div className="absolute inset-y-0 left-1 w-1 rounded bg-white/30" />

              <div className="absolute inset-0 z-10 flex items-center justify-center whitespace-nowrap text-[10px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                {fill === 1 ? "pilnas" : fill > 0 ? fmt(fill) : "tuščias"}
              </div>
            </div>
          </div>
        );
      })}

      {qty > 10 && (
        <span className="pb-4 text-sm font-bold text-muted">
          +{fmt(qty - 10)}
        </span>
      )}
    </div>
  );
}


function BottleViz({ qty, color, minReserve }: { qty: number; color: string; minReserve: number }) {
  const c = TANK_COLORS[color]?.color ?? "#334155";
  const fill = Math.min(100, Math.max(0, qty));
  const reserve = Math.min(100, Math.max(0, minReserve));
  const overfilled = qty > 100;

  return (
    <div className="w-full min-w-0 select-none">
      {/* Kasetės korpusas ir jungtis */}
      <div className="flex w-full items-stretch">
        <div className="relative z-[1] -mr-px flex w-4 shrink-0 flex-col justify-center gap-[4px] rounded-l-md border-2 border-r-0 border-slate-400/80 bg-gradient-to-b from-slate-300 via-slate-100 to-slate-400 px-[3px] py-3 shadow-sm">
          <span className="h-[3px] rounded-full bg-slate-500/70" />
          <span className="h-[3px] rounded-full bg-slate-500/70" />
          <span className="h-[3px] rounded-full bg-slate-500/70" />
          <span className="h-[3px] rounded-full bg-slate-500/70" />
        </div>

        <div
          className="relative h-20 min-w-0 flex-1 overflow-hidden rounded-r-xl rounded-l-[3px] border-2"
          style={{
            borderColor: c,
            background: "linear-gradient(180deg, #e8edf2 0%, #cbd5df 48%, #aebbc9 100%)",
            boxShadow: "inset 0 2px 6px rgba(15,23,42,.22), inset 0 -2px 5px rgba(255,255,255,.55), 0 4px 10px rgba(0,0,0,.20)",
          }}
        >
          {/* Rašalo užpildymas iš kairės į dešinę */}
          <div
            className="absolute inset-y-0 left-0 overflow-hidden"
            style={{
              width: `${fill}%`,
              background: `linear-gradient(90deg, ${c}d9 0%, ${c} 72%, ${c} 100%)`,
              transition: "width .8s cubic-bezier(.22,1,.36,1)",
            }}
          >
            <div
              className="absolute inset-0"
              style={{ background: "linear-gradient(180deg, rgba(255,255,255,.38) 0%, rgba(255,255,255,.08) 27%, rgba(0,0,0,0) 54%, rgba(0,0,0,.25) 100%)" }}
            />
            <div
              className="absolute inset-y-0 right-0 w-2.5"
              style={{ background: "linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.38) 55%, rgba(255,255,255,.12))" }}
            />
          </div>

          {/* Korpuso viršutiniai ir apatiniai šviesos atspindžiai */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[2] h-1/3" style={{ background: "linear-gradient(180deg, rgba(255,255,255,.42), rgba(255,255,255,0))" }} />
          <div className="pointer-events-none absolute inset-y-2 left-2 z-[2] w-1 rounded-full bg-white/45" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-[2] w-3" style={{ background: "linear-gradient(90deg, rgba(15,23,42,0), rgba(15,23,42,.16))" }} />

          {/* Matavimo skalė kas 25 procentus */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-4">
            {Array.from({ length: 21 }).map((_, i) => {
              if (i === 0 || i === 20) return null;
              const major = i % 5 === 0;
              return (
                <span
                  key={i}
                  className="absolute bottom-0 w-px"
                  style={{ left: `${i * 5}%`, height: major ? 13 : 6, background: "rgba(15,23,42,.48)", boxShadow: "1px 0 0 rgba(255,255,255,.45)" }}
                />
              );
            })}
          </div>
          {[25, 50, 75].map((n) => (
            <span
              key={n}
              className="pointer-events-none absolute bottom-[14px] z-[3] -translate-x-1/2 text-[9px] font-bold tabular-nums text-slate-900/65"
              style={{ left: `${n}%` }}
            >
              {n}
            </span>
          ))}

          {/* Minimalių atsargų riba */}
          {reserve > 0 && (
            <div
              className="absolute inset-y-0 z-[5] w-0 border-l-2 border-dashed border-white"
              style={{ left: `${reserve}%`, filter: "drop-shadow(0 0 1.5px rgba(0,0,0,.9))" }}
            />
          )}

          {/* Pilnos papildomos kasetės pranešimas */}
          {overfilled && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/10 px-4 text-center text-xs font-bold leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
              Turime pilną spalvos kasetę ({fmt(qty)} %)
            </div>
          )}
        </div>
      </div>
      <div className="ml-4 mt-1 flex justify-between text-[10px] font-medium tabular-nums text-muted">
        <span>0 %</span>
        <span>100 %</span>
      </div>
    </div>
  );
}

function RollRing({ roll, color }: { roll: Item; color: string }) {
  const newD = Number(roll.params.newD);
  const emptyD = Number(roll.params.emptyD);
  const cur = Number(roll.params.curD ?? newD);
  const R = 46;
  const rc = (emptyD / newD) * R;
  const rm = Math.max(rc, (cur / newD) * R);
  return (
    <svg viewBox="0 0 100 100" className="h-20 w-20 shrink-0">
      <circle cx="50" cy="50" r={R} fill="none" stroke="var(--muted)" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
      <circle cx="50" cy="50" r={rm} fill={color} opacity="0.85" className="liquid" style={{ transition: "r .6s" }} />
      <circle cx="50" cy="50" r={rc} fill="var(--surface)" stroke="var(--muted)" strokeWidth="1.5" />
      <circle cx="50" cy="50" r={rc * 0.35} fill="var(--bg)" stroke="var(--muted)" strokeWidth="0.8" />
    </svg>
  );
}

/* ----------------------------- main card ----------------------------- */

export function ItemCard({ item, color, focusId }: { item: Item; color?: string; focusId?: number }) {
  const { idx, snap, isAdmin, openModal, openOrder, toast } = useApp();
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!copiedCode) return;
    const timeout = window.setTimeout(() => setCopiedCode(false), 1600);
    return () => window.clearTimeout(timeout);
  }, [copiedCode]);

  if (!idx || !snap) return null;
  const cat = idx.catById.get(item.categoryId)!;
  const st = statusOf(item, idx);
  const dt = cat.displayType;
  const displayName = dt === "photo_paper" ? item.name.replace(/\s+cm$/i, "") : item.name;
  const kids = idx.children.get(item.id) ?? [];
  const adjustable = isAdjustable(item, idx);
  const orderable = isOrderable(item, idx);
  const tint = color ?? cat.color;
  const userName = (id: number | null) => snap.users.find((u) => u.id === id)?.name;

  const displayUnit = dt === "rolls" ? "rul." : item.unit;
  const orderedQty = st.order?.qty;
  const qtyBlock = (
    <div className="mt-3">
      <div className="flex items-baseline gap-2">
        <span className="qty-big">{fmt(item.qty)}</span>
        <span className="text-lg font-semibold text-muted">{displayUnit}</span>
        {st.ordered && orderedQty != null && orderedQty > 0 && (
          <span className="qty-big-ordered text-ord">+{fmt(orderedQty)}</span>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        {st.missing > 0 && !st.unused && (
          <span className="font-bold text-crit">Trūksta {fmt(st.missing)} {displayUnit}</span>
        )}
        <span>Min. rezervas: <b className="font-semibold">{fmt(item.minReserve)} {displayUnit}</b></span>
      </div>
    </div>
  );

  const copyItemCode = async () => {
    if (!item.code) return;
    try {
      await navigator.clipboard.writeText(item.code);
      setCopiedCode(true);
    } catch {
      toast("Nepavyko nukopijuoti kodo", "err");
    }
  };

  const header = (
    <div className="flex min-w-0 items-start gap-3">
      <div className="min-w-0 flex-1">
        <h3 className="text-[1.7rem] font-extrabold leading-tight tracking-tight">{displayName}</h3>
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
          {item.code && (
            <button
              type="button"
              onClick={copyItemCode}
              title={copiedCode ? "Kodas nukopijuotas" : "Nukopijuoti prekės kodą"}
              aria-label={`Nukopijuoti prekės kodą ${item.code}`}
              aria-live="polite"
              className={`inline-flex max-w-full items-center gap-2 rounded-lg border border-dashed px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                copiedCode
                  ? "border-emerald-500/50 text-emerald-500"
                  : "text-muted hover:text-accent"
              }`}
              style={{ backgroundColor: "transparent", borderColor: copiedCode ? undefined : "color-mix(in oklab, var(--muted) 55%, var(--line))" }}
            >
              <span className="truncate">{item.code}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="8" y="8" width="12" height="12" rx="2" />
                <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
              </svg>
            </button>
          )}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <StatusBadges st={st} showStock={false} />
          </div>
        </div>
      </div>
      <AdminMenu item={item} show={isAdmin} />
    </div>
  );

  const footer = (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {adjustable && <button className="btn btn-primary flex-1" onClick={() => openModal({ type: "adjust", itemId: item.id })}>✏️ Koreguoti</button>}
      {orderable && (
        <button className={`btn flex-1 ${st.ordered ? "btn-amber" : "btn-ghost"}`} onClick={() => openOrder(item.id)}>
          {st.ordered ? "🛒 Užsakyta" : "🛒 Užsakyti"}
        </button>
      )}
      {item.supplierUrl && (
        <a
          href={item.supplierUrl}
          target="_blank"
          rel="noreferrer"
          className="btn btn-ghost !flex-none !px-3"
          title="Atidaryti tiekėjo nuorodą"
          aria-label="Atidaryti tiekėjo nuorodą"
        >
          <Ic name="link" size={16} />
        </a>
      )}
    </div>
  );

  return (
    <article className={`icard s-${cardState(st)} ${focusId === item.id ? "focused" : ""}`} style={{ "--cat": tint } as CSSProperties} id={`item-${item.id}`}>
      <div className="p-5 pt-6">
        {header}
        {item.description && <p className="mt-0.5 text-sm text-muted">{item.description}</p>}
        {qtyBlock}

        {dt === "tanks" && <div className="mt-4"><TankViz qty={item.qty} color={item.params.color} small={!!item.params.small} /></div>}
        {dt === "bottles" && <div className="mt-4"><BottleViz qty={item.qty} color={item.params.color} minReserve={item.minReserve} /></div>}
        {dt === "baguettes" && <BaguetteInfo item={item} />}
        {dt === "rolls" && <RollsBlock item={item} rolls={kids} color={tint} idx={idx} />}
        {dt === "sheets" && <SheetsBlock item={item} offcuts={kids} />}
        {dt === "variants" && <VariantsBlock item={item} sizes={kids} idx={idx} focusId={focusId} />}

        <OrderLine st={st} creator={userName(st.order?.createdBy ?? null)} unit={item.unit} />
        {item.notes && <p className="mt-3 text-sm italic text-muted">📝 {item.notes}</p>}
        {footer}
      </div>
    </article>
  );
}

/* ----------------------------- per-type blocks ----------------------------- */

function BaguetteInfo({ item }: { item: Item }) {
  const len = Number(item.params.length) || 0;
  return (
    <div className="mt-4 rounded-2xl bg-surface2 p-3 text-sm">
      <div className="font-semibold">
        {fmt(item.qty)} vnt. × {fmt(len)} m = <span className="text-lg font-extrabold">{fmt(round(item.qty * len, 2))} m</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {Array.from({ length: Math.min(12, Math.floor(item.qty)) }).map((_, i) => (
          <div key={i} className="h-2.5 w-12 rounded-full" style={{ background: "linear-gradient(90deg,#b45309,#d97706)" }} />
        ))}
      </div>
      <div className="mt-1 text-xs text-muted">Vieno bageto ilgis nustatomas prekės parametruose.</div>
    </div>
  );
}

function RollsBlock({ item, rolls, color, idx }: { item: Item; rolls: Item[]; color: string; idx: Index }) {
  const { isAdmin, openModal, call, toast } = useApp();
  void idx;
  const sum = rollSummary(rolls);
  return (
    <div className="mt-4">
      <div className="mt-3 grid gap-2">
        {rolls.length === 0 && <p className="text-sm text-muted">Rulonų nėra{isAdmin ? " – pridėkite pirmą." : "."}</p>}
        {rolls.map((r) => (
          <div key={r.id} className="subrow !items-center">
            <RollRing roll={r} color={color} />
            <div className="min-w-0 flex-1">
              <div className="font-bold">{r.name}</div>
              <div className="text-2xl font-extrabold leading-none">{fmt(r.qty, 1)} %</div>
                <div className="mt-1 text-[11px] text-muted">
                 Ø {fmt(Number(r.params.curD))} cm
                </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <button className="btn btn-primary btn-sm" onClick={() => openModal({ type: "diameter", itemId: r.id })}>✏️ Koreguoti</button>
              {isAdmin && (
                <span className="flex">
                  <button className="icon-btn" onClick={() => openModal({ type: "item", itemId: r.id })} aria-label="Redaguoti"><Ic name="edit" size={15} /></button>
                  <button
                    className="icon-btn danger"
                    aria-label="Šalinti"
                    onClick={() =>
                      openModal({
                        type: "confirm",
                        title: "Pašalinti rulonį?",
                        text: `${r.name} bus pašalintas iš apskaitos.`,
                        confirmLabel: "Pašalinti",
                        danger: true,
                        onConfirm: async () => {
                          const x = await call("itemDelete", { id: r.id });
                          x.ok ? toast("Rulonas pašalintas", "info") : toast(x.error || "Nepavyko", "err");
                        },
                      })
                    }
                  >
                    <Ic name="trash" size={15} />
                  </button>
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
      {isAdmin && <button className="btn btn-soft btn-sm mt-3" onClick={() => openModal({ type: "item", parentId: item.id })}><Ic name="plus" size={14} /> Pridėti rulonį</button>}
    </div>
  );
}

function SheetsBlock({ item, offcuts }: { item: Item; offcuts: Item[] }) {
  const { openModal, call, toast } = useApp();
  const a = Number(item.params.a);
  const b = Number(item.params.b);
  const fullArea = sheetArea(a, b, item.qty);
  const offArea = round(offcuts.reduce((s, o) => s + sheetArea(Number(o.params.a), Number(o.params.b), o.qty), 0), 3);
  const offCount = offcuts.reduce((s, o) => s + o.qty, 0);
  const Stat = ({ k, v }: { k: string; v: ReactNode }) => (
    <div className="rounded-xl bg-surface2 p-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">{k}</div>
      <div className="font-extrabold">{v}</div>
    </div>
  );
  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
        <span className="grid h-8 w-10 place-items-center rounded-md bg-[var(--cat)] text-[10px] font-bold text-white opacity-80">A×B</span>
        <b>Pilna plokštė: {fmt(a)} × {fmt(b)} cm</b>
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <Stat k="Pilnų plokščių plotas" v={`${fmt(fullArea, 2)} m²`} />
        <Stat k="Bendras plotas" v={`${fmt(round(fullArea + offArea, 3), 2)} m²`} />
      </div>
      <div className="mt-3">
        <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted">Atraižos ({fmt(offArea, 2)} m²)</div>
        <div className="grid gap-1.5">
          {offcuts.length === 0 && <p className="text-sm text-muted">Atraižų nėra.</p>}
          {offcuts.map((o) => (
            <div key={o.id} className="subrow">
              <div className="flex-1">
                <b>{fmt(Number(o.params.a))} × {fmt(Number(o.params.b))} cm</b>
                <div className="text-[11px] text-muted">{fmt(sheetArea(Number(o.params.a), Number(o.params.b), o.qty), 3)} m²</div>
              </div>
              <span className="text-lg font-extrabold">{fmt(o.qty)}</span>
              <span className="text-xs text-muted">vnt.</span>
              <button className="icon-btn" aria-label="Tvarkyti atraižą" title="Tvarkyti atraižą" onClick={() => openModal({ type: "item", itemId: o.id })}><Ic name="edit" size={15} /></button>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn btn-soft btn-sm" onClick={() => openModal({ type: "item", parentId: item.id })}><Ic name="plus" size={14} /> Pridėti atraižą</button>
        </div>
      </div>
    </div>
  );
}

function VariantsBlock({ item, sizes, idx, focusId }: { item: Item; sizes: Item[]; idx: Index; focusId?: number }) {
  const { isAdmin, openModal, openOrder } = useApp();
  return (
    <div className="mt-4">
      <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted">Dydžiai ({sizes.length})</div>
      <div className="grid gap-1.5">
        {sizes.length === 0 && <p className="text-sm text-muted">Dydžių dar nėra{isAdmin ? " – pridėkite pirmą." : "."}</p>}
        {sizes.map((s) => {
          const st = statusOf(s, idx);
          const cls = st.unused ? "r-unused" : st.critical ? "r-critical" : st.ordered ? "r-ordered" : "";
          return (
            <div key={s.id} id={`item-${s.id}`} className={`subrow flex-wrap ${cls} ${focusId === s.id ? "focused" : ""}`}>
              <div className="min-w-[5.5rem] flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <b className="text-base">{s.name}</b>
                  {st.critical && <span className="badge b-crit !text-[10px] !px-1.5 !py-0">kritinė</span>}
                  {st.ordered && <span className="badge b-ord !text-[10px] !px-1.5 !py-0">užsakyta</span>}
                </div>
                <div className="font-mono text-[11px] opacity-70">{s.code}</div>
                {st.order?.comment && <div className="text-[11px] italic opacity-80">„{st.order.comment}“</div>}
              </div>
              <div className="text-right">
                <div className="text-xl font-extrabold leading-none">{fmt(s.qty)} <span className="text-xs font-semibold opacity-70">{s.unit}</span></div>
                <div className="text-[11px] opacity-70">min. {fmt(s.minReserve)}{st.missing > 0 && !st.unused ? ` · trūksta ${fmt(st.missing)}` : ""}</div>
              </div>
              <div className="flex items-center gap-1">
                <button className="btn btn-primary btn-sm" onClick={() => openModal({ type: "adjust", itemId: s.id })}>✏️</button>
                <button className={`btn btn-sm ${st.ordered ? "btn-amber" : "btn-ghost"}`} onClick={() => openOrder(s.id)} title="Užsakyti">🛒</button>
                {isAdmin && (
                  <>
                    <button className="icon-btn" aria-label="Redaguoti" onClick={() => openModal({ type: "item", itemId: s.id })}><Ic name="edit" size={15} /></button>
                    <DeleteIcon item={s} />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {isAdmin && <button className="btn btn-soft btn-sm mt-3" onClick={() => openModal({ type: "item", parentId: item.id })}><Ic name="plus" size={14} /> Pridėti dydį</button>}
    </div>
  );
}

function DeleteIcon({ item }: { item: Item }) {
  const a = useAdminActions(item);
  return <button className="icon-btn danger" aria-label="Ištrinti" onClick={a.remove}><Ic name="trash" size={15} /></button>;
}

/* ----------------------------- table view ----------------------------- */

export function ItemTable({ items, dense = false }: { items: Item[]; dense?: boolean }) {
  const { idx, isAdmin, openModal, openOrder } = useApp();
  if (!idx) return null;
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-muted">
            <th className="px-4 py-3">Pavadinimas</th>
            <th className="px-2 py-3">Kodas</th>
            <th className="px-2 py-3 text-right">Kiekis</th>
            <th className="px-2 py-3 text-right">Min.</th>
            {dense && <th className="px-2 py-3">Pastabos</th>}
            <th className="px-2 py-3">Būsena</th>
            <th className="px-4 py-3 text-right">Veiksmai</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => {
            const st = statusOf(it, idx);
            const kids = idx.children.get(it.id) ?? [];
            const adj = isAdjustable(it, idx);
            const ord = isOrderable(it, idx);
            const unit = idx.catById.get(it.categoryId)?.displayType === "rolls" ? "rul." : it.unit;
            return (
              <tr key={it.id} className={`border-b border-line/60 last:border-0 ${st.unused ? "opacity-50 grayscale" : st.critical ? "bg-[var(--crit-bg)]" : st.ordered ? "bg-[var(--ord-bg)]" : "hover:bg-surface2"}`}>
                <td className={`px-4 ${dense ? "py-1.5" : "py-3"}`}>
                  <Link href={`/item/${it.id}`} className="font-bold hover:underline">{it.name}</Link>
                  {kids.length > 0 && <span className="ml-2 text-xs text-muted">({kids.length})</span>}
                </td>
                <td className="px-2 font-mono text-xs text-muted">{it.code}</td>
                <td className="px-2 text-right text-base font-extrabold tabular-nums">{fmt(it.qty)} <span className="text-xs font-medium text-muted">{unit}</span></td>
                <td className="px-2 text-right tabular-nums text-muted">{fmt(it.minReserve)}</td>
                {dense && <td className="max-w-[16rem] truncate px-2 text-xs italic text-muted">{it.notes}</td>}
                <td className="px-2"><span className="flex flex-wrap gap-1"><StatusBadges st={st} size="sm" /></span></td>
                <td className="px-4 text-right">
                  <span className="inline-flex items-center gap-1">
                    {adj && <button className="btn btn-primary btn-sm" onClick={() => openModal({ type: "adjust", itemId: it.id })}>Koreguoti</button>}
                    {ord && <button className={`btn btn-sm ${st.ordered ? "btn-amber" : "btn-ghost"}`} onClick={() => openOrder(it.id)}>🛒</button>}
                    {isAdmin && <button className="icon-btn" aria-label="Redaguoti" onClick={() => openModal({ type: "item", itemId: it.id })}><Ic name="edit" size={15} /></button>}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export { Emo };
