"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/store";
import { Emo, Empty, Ic, Skeleton } from "@/components/ui";
import { fmt, fmtDateTime, isOrderable, itemLabel, searchItems, SECTIONS } from "@/lib/calc";
import type { Order } from "@/lib/types";

export default function OrdersPage() {
  const { snap, idx, openModal, openOrder, call, toast, checkSync } = useApp();
  const [q, setQ] = useState("");
  useEffect(() => {
    checkSync();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const found = useMemo(() => (snap && idx && q.trim() ? searchItems(snap, idx, q, 8).filter((i) => isOrderable(i, idx)) : []), [snap, idx, q]);

  if (!snap || !idx) return <div className="space-y-4"><Skeleton className="h-16" /><Skeleton className="h-48" /><Skeleton className="h-48" /></div>;
  const who = (id: number | null) => snap.users.find((u) => u.id === id)?.name ?? "—";
  const active = snap.orders.filter((o) => o.status === "active");
  const history = snap.orders.filter((o) => o.status !== "active").slice(0, 30);
  const cats = SECTIONS.flatMap((s) => snap.categories.filter((c) => c.section === s.key));
  const label = (o: Order) => {
    const it = o.itemId ? idx.byId.get(o.itemId) : undefined;
    return it ? itemLabel(it, idx) : o.title || "—";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight"><span className="hoverable"><Emo>🛒</Emo></span> Užsakomos medžiagos</h1>
        <button className="btn btn-primary" onClick={() => openModal({ type: "general" })}><Ic name="plus" size={16} /> Bendras užsakymas</button>
      </div>

      <div className="panel p-4">
        <div className="label">Užsakyti prekę</div>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><Ic name="search" /></span>
          <input className="input !pl-10" placeholder="Ieškokite prekės ar dydžio…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {found.length > 0 && (
          <div className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line">
            {found.map((it) => (
              <button key={it.id} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface2" onClick={() => { openOrder(it.id); setQ(""); }}>
                <span className="flex-1 font-semibold">{itemLabel(it, idx)}</span>
                <span className="text-sm text-muted">{fmt(it.qty)} {it.unit}</span>
                {idx.orderByItem.has(it.id) ? <span className="badge b-ord">užsakyta</span> : <span className="badge b-info">+ užsakyti</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {active.length === 0 ? (
        <Empty emoji="🎉" title="Aktyvių užsakymų nėra" text="Prekių užsakymus kurkite iš prekių kortelių, o bendrus priminimus – mygtuku viršuje." />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {cats.map((c) => {
            const items = active.filter((o) => o.categoryId === c.id && o.type === "item");
            const gen = active.filter((o) => o.categoryId === c.id && o.type === "general");
            if (!items.length && !gen.length) return null;
            return (
              <section key={c.id} className="panel overflow-hidden">
                <div className="flex items-center gap-2 border-b border-line px-4 py-3" style={{ background: `color-mix(in oklab, ${c.color} 10%, transparent)` }}>
                  <span className="text-xl"><Emo>{c.icon}</Emo></span>
                  <h2 className="flex-1 font-extrabold">{c.name}</h2>
                  <span className="text-xs text-muted">{SECTIONS.find((s) => s.key === c.section)?.label}</span>
                </div>
                <div className="space-y-2 p-3">
                  {items.map((o) => (
                    <div key={o.id} className="subrow r-ordered flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold">{label(o)}</div>
                        <div className="text-xs text-muted">
                          {o.qty != null ? `${fmt(o.qty)} ${idx.byId.get(o.itemId!)?.unit ?? ""} · ` : ""}{who(o.createdBy)} · {fmtDateTime(o.createdAt)}
                        </div>
                        {o.comment && <div className="text-xs italic">„{o.comment}“</div>}
                      </div>
                      <button className="btn btn-green btn-sm" onClick={() => openOrder(o.itemId!)}>📦 Gauta</button>
                      <button className="icon-btn" aria-label="Redaguoti" onClick={() => openOrder(o.itemId!)}><Ic name="edit" size={15} /></button>
                    </div>
                  ))}
                  {gen.map((o) => (
                    <div key={o.id} className="subrow flex-wrap !border-dashed">
                      <span className="badge b-info">priminimas</span>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold">{o.title}</div>
                        <div className="text-xs text-muted">{who(o.createdBy)} · {fmtDateTime(o.createdAt)}</div>
                        {o.comment && <div className="text-xs italic">„{o.comment}“</div>}
                      </div>
                      <button className="btn btn-green btn-sm" onClick={async () => { const r = await call("generalDone", { id: o.id }); r.ok ? toast("Pažymėta kaip atlikta") : toast(r.error || "Nepavyko", "err"); }}>✓ Atlikta</button>
                      <button className="icon-btn" aria-label="Redaguoti" onClick={() => openModal({ type: "general", orderId: o.id })}><Ic name="edit" size={15} /></button>
                      <button
                        className="icon-btn danger"
                        aria-label="Šalinti"
                        onClick={() =>
                          openModal({
                            type: "confirm",
                            title: "Pašalinti užsakymą?",
                            text: `„${o.title}“ bus ištrintas.`,
                            confirmLabel: "Pašalinti",
                            danger: true,
                            onConfirm: async () => { const r = await call("generalDelete", { id: o.id }); r.ok ? toast("Pašalinta", "info") : toast(r.error || "Nepavyko", "err"); },
                          })
                        }
                      >
                        <Ic name="trash" size={15} />
                      </button>
                    </div>
                  ))}
                  <button className="btn btn-ghost btn-sm w-full" onClick={() => openModal({ type: "general", categoryId: c.id })}><Ic name="plus" size={14} /> Bendras užsakymas šiai kategorijai</button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {history.length > 0 && (
        <details className="panel group">
          <summary className="cursor-pointer select-none px-4 py-3 font-bold">📜 Istorija ({history.length})</summary>
          <div className="divide-y divide-line border-t border-line">
            {history.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
                <span className={`badge ${o.status === "received" || o.status === "done" ? "b-ok" : "b-gray"}`}>
                  {o.status === "received" ? "gauta" : o.status === "done" ? "atlikta" : "atšaukta"}
                </span>
                <span className="flex-1 font-semibold">{label(o)}</span>
                {o.status === "received" && <span className="text-xs">gauta {fmt(o.receivedQty)}</span>}
                <span className="text-xs text-muted">užsakė {who(o.createdBy)} · {fmtDateTime(o.createdAt)}</span>
                {o.receivedAt && <span className="text-xs text-muted">· {who(o.receivedBy)} {fmtDateTime(o.receivedAt)}</span>}
              </div>
            ))}
          </div>
        </details>
      )}
      <Link href="/" className="hidden" />
    </div>
  );
}
