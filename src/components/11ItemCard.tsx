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
      {st.critical ? <span className={`badge b-crit ${cls}`}>⚠ Kritinė</span> : showStock ? <span className={`badge b-ok ${cls}`}>● Sandėlyje</span> : null}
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

function AdminIcons({ item, show }: { item: Item; show: boolean }) {
  const a = useAdminActions(item);
  if (!show) return null;
  return (
    <span className="flex items-center">
      <button className="icon-btn" onClick={a.edit} title="Redaguoti" aria-label="Redaguoti"><Ic name="edit" size={16} /></button>
      {a.canDelete && <button className="icon-btn danger" onClick={a.remove} title="Ištrinti" aria-label="Ištrinti"><Ic name="trash" size={16} /></button>}
    </span>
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
    <div className="w-full min-w-0">
      {/* Plati spausdintuvo kasetė per visą prekės kortelės turinio plotį */}
      <div
        className="relative h-10 w-full overflow-hidden rounded-[5px] border-2"
        style={{
          borderColor: c,
          background: "linear-gradient(110deg, rgba(255,255,255,.18), rgba(255,255,255,.04) 42%, rgba(255,255,255,.12))",
          boxShadow: "inset 0 0 0 1px rgba(255,255,255,.10), inset 5px 0 8px rgba(255,255,255,.05), 0 3px 8px rgba(0,0,0,.18)",
        }}
      >
        {/* Kasetės korpuso viršutinė briauna */}
        <div
          className="absolute inset-x-0 top-0 z-[4] h-1 border-b"
          style={{ borderColor: `${c}99`, background: "rgba(255,255,255,.12)" }}
        />

        {/* Užpildymas juda iš kairės į dešinę */}
        <div
          className="liquid absolute inset-y-0 left-0"
          style={{
            width: `${fill}%`,
            background: `linear-gradient(90deg, ${c}bb, ${c})`,
            transition: "width .6s ease",
          }}
        />

        {/* Minimalių atsargų riba */}
        {reserve > 0 && (
          <div
            className="absolute inset-y-0 z-[5] border-l-2 border-dashed border-white/90"
            style={{ left: `${reserve}%` }}
          />
        )}

        {/* Siauras plastiko atspindys */}
        <div className="absolute inset-y-1 left-1.5 z-[6] w-1 rounded-full bg-white/25" />

        {overfilled && (
          <div className="absolute inset-0 z-10 flex items-center justify-center px-2 text-center text-[10px] font-bold leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            Turime pilną spalvos kasetę ({fmt(qty)} %)
          </div>
        )}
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
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
          <h3 className="text-2xl font-extrabold leading-tight tracking-tight">{displayName}</h3>
          {item.code && (
            <button
              type="button"
              onClick={copyItemCode}
              title={copiedCode ? "Kodas nukopijuotas" : "Nukopijuoti prekės kodą"}
              aria-label={`Nukopijuoti prekės kodą ${item.code}`}
              aria-live="polite"
              className={`rounded-md px-1.5 py-0.5 font-mono text-xs font-semibold transition-all duration-200 ${
                copiedCode
                  ? "scale-105 bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/40"
                  : "bg-surface2 text-muted hover:text-accent"
              }`}
            >
              {copiedCode ? "✓ Nukopijuota" : item.code}
            </button>
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <StatusBadges st={st} showStock={false} />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Link href={`/item/${item.id}`} className="whitespace-nowrap text-xs font-semibold text-accent hover:underline">Atidaryti →</Link>
        <AdminIcons item={item} show={isAdmin} />
      </div>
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
      <div className="rounded-2xl bg-surface2 p-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold">Bendras likutis ({sum.count} rul.)</span>
          <span className="text-xl font-extrabold">{fmt(sum.pct, 1)} %</span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--line)]">
          <div className="liquid h-full rounded-full" style={{ width: `${Math.min(100, sum.pct)}%`, background: color, transition: "width .7s" }} />
        </div>
        <div className="mt-1.5 text-xs text-muted">
          ≈ {fmt(sum.equiv)} pilno rulono ekvivalento{sum.meters != null && <> · naudingas kiekis ≈ <b>{fmt(sum.meters, 1)} m</b></>}
        </div>
      </div>
      <div className="mt-3 grid gap-2">
        {rolls.length === 0 && <p className="text-sm text-muted">Rulonų nėra{isAdmin ? " – pridėkite pirmą." : "."}</p>}
        {rolls.map((r) => (
          <div key={r.id} className="subrow !items-center">
            <RollRing roll={r} color={color} />
            <div className="min-w-0 flex-1">
              <div className="font-bold">{r.name}</div>
              <div className="text-2xl font-extrabold leading-none">{fmt(r.qty, 1)} %</div>
              <div className="mt-1 text-[11px] text-muted">
                Ø {fmt(Number(r.params.curD))} / {fmt(Number(r.params.newD))} (tuščia {fmt(Number(r.params.emptyD))})
                {Number(r.params.length) > 0 && ` · ${fmt(Number(r.params.length))} m`}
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
        <Stat k="Pilnos plokštės" v={`${fmt(item.qty)} vnt.`} />
        <Stat k="Atraižos" v={`${fmt(offCount)} vnt.`} />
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
              <button className="btn btn-soft btn-sm" onClick={() => openModal({ type: "adjust", itemId: o.id })}>±</button>
              <button className="icon-btn" aria-label="Redaguoti" onClick={() => openModal({ type: "item", itemId: o.id })}><Ic name="edit" size={15} /></button>
              <button
                className="icon-btn danger"
                aria-label="Pašalinti"
                onClick={() =>
                  openModal({
                    type: "confirm",
                    title: "Pašalinti atraižas?",
                    text: `Grupė ${fmt(Number(o.params.a))}×${fmt(Number(o.params.b))} cm (${fmt(o.qty)} vnt.) bus pašalinta.`,
                    confirmLabel: "Pašalinti",
                    danger: true,
                    onConfirm: async () => {
                      const x = await call("itemDelete", { id: o.id });
                      x.ok ? toast("Atraižos pašalintos", "info") : toast(x.error || "Nepavyko", "err");
                    },
                  })
                }
              >
                <Ic name="trash" size={15} />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn btn-soft btn-sm" onClick={() => openModal({ type: "item", parentId: item.id })}><Ic name="plus" size={14} /> Atraižų grupė</button>
          {offCount > 0 && <button className="btn btn-ghost btn-sm" onClick={() => openModal({ type: "offcutUse", itemId: item.id })}>✂️ Panaudota atraiža</button>}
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
