"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/store";
import { Emo, Ic, Skeleton } from "@/components/ui";
import { StatusBadges } from "@/components/ItemCard";
import { fmt, itemLabel, listAlerts, searchItems, SECTIONS, statusOf, timeAgo } from "@/lib/calc";
import type { LabDay } from "@/lib/types";

function greeting(h: number) {
  if (h < 5) return { t: "Labos nakties", e: "🌙" };
  if (h < 11) return { t: "Labas rytas", e: "🌅" };
  if (h < 18) return { t: "Laba diena", e: "☀️" };
  return { t: "Labas vakaras", e: "🌆" };
}
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const DAYS = ["pirmadienį", "antradienį", "trečiadienį", "ketvirtadienį", "penktadienį", "šeštadienį", "sekmadienį"];

function labStatus(hours: LabDay[], now: Date) {
  const di = (now.getDay() + 6) % 7;
  const d = hours[di];
  const cur = now.getHours() * 60 + now.getMinutes();
  if (d && !d.closed && cur >= toMin(d.open) && cur < toMin(d.close)) return { open: true, text: `Laboratorija dirba iki ${d.close}`, emoji: "📸" };
  if (d && !d.closed && cur < toMin(d.open)) return { open: false, text: `Laboratorija atsidaro šiandien ${d.open}`, emoji: "😴" };
  for (let i = 1; i <= 7; i++) {
    const n = hours[(di + i) % 7];
    if (n && !n.closed) return { open: false, text: `Laboratorija uždaryta – atsidaro ${i === 1 ? "rytoj" : DAYS[(di + i) % 7]} ${n.open}`, emoji: "🌙" };
  }
  return { open: false, text: "Laboratorija uždaryta", emoji: "🌙" };
}

export default function Overview() {
  const { snap, idx, me } = useApp();
  const [q, setQ] = useState("");
  const [now, setNow] = useState<Date | null>(null);
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setNow(new Date());
    const iv = setInterval(() => setNow(new Date()), 60_000);
    inp.current?.focus();
    return () => clearInterval(iv);
  }, []);

  const results = useMemo(() => (snap && idx ? searchItems(snap, idx, q) : []), [snap, idx, q]);
  const alerts = useMemo(() => (snap && idx ? listAlerts(snap, idx) : null), [snap, idx]);

  if (!snap || !idx || !alerts) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-28" />
        <Skeleton className="h-16" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-40" />)}</div>
      </div>
    );
  }
  const g = greeting(now?.getHours() ?? 12);
  const lab = now ? labStatus(snap.settings.labHours, now) : null;
  const activeOrders = snap.orders.filter((o) => o.status === "active");
  const userName = (id: number | null) => snap.users.find((u) => u.id === id)?.name ?? "—";

  return (
    <div className="space-y-6">
      {/* hero */}
      <section className="hoverable relative overflow-hidden rounded-[1.75rem] p-6 text-white shadow-xl sm:p-8" style={{ background: "linear-gradient(135deg,var(--accent),var(--accent2))" }}>
        <div className="blob" style={{ width: 260, height: 260, background: "#fff", opacity: 0.18, right: -60, top: -80 }} />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold uppercase tracking-widest opacity-80">{now?.toLocaleDateString("lt-LT", { weekday: "long", day: "numeric", month: "long" })}</div>
            <h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">{g.t}, {me.name.split(" ")[0]}! <Emo>{g.e}</Emo></h1>
            {lab && <p className="mt-2 flex items-center gap-2 text-sm font-medium opacity-95"><span className="emo-bob text-2xl">{lab.emoji}</span>{lab.text}</p>}
          </div>
          <div className="flex gap-3">
            <Link href="/s/photo" className="rounded-2xl bg-white/15 px-4 py-3 text-center backdrop-blur transition hover:bg-white/25">
              <div className="text-3xl font-extrabold">{alerts.critical.length}</div>
              <div className="text-xs font-semibold uppercase tracking-wider opacity-90">Kritinių</div>
            </Link>
            <Link href="/orders" className="rounded-2xl bg-white/15 px-4 py-3 text-center backdrop-blur transition hover:bg-white/25">
              <div className="text-3xl font-extrabold">{activeOrders.length}</div>
              <div className="text-xs font-semibold uppercase tracking-wider opacity-90">Užsakymų</div>
            </Link>
          </div>
        </div>
      </section>

      {/* search */}
      <section>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"><Ic name="search" size={22} /></span>
          <input
            ref={inp}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Greita paieška: pavadinimas, kodas ar dydis (pvz., 15x21)…"
            className="input !rounded-2xl !py-4 !pl-12 !text-lg shadow-lg"
            aria-label="Greita paieška"
          />
          {q && <button className="icon-btn absolute right-3 top-1/2 -translate-y-1/2" onClick={() => setQ("")} aria-label="Išvalyti"><Ic name="x" /></button>}
        </div>
        {q.trim() && (
          <div className="panel mt-3 divide-y divide-line overflow-hidden">
            {results.length === 0 && <div className="p-6 text-center text-muted">🔎 Nieko nerasta pagal „{q}“</div>}
            {results.map((it) => {
              const st = statusOf(it, idx);
              const cat = idx.catById.get(it.categoryId)!;
              return (
                <Link key={it.id} href={`/item/${it.id}`} className={`hoverable flex flex-wrap items-center gap-3 px-4 py-3 transition hover:bg-surface2 ${st.unused ? "opacity-55 grayscale" : ""}`}>
                  <span className="grid h-10 w-10 place-items-center rounded-xl text-xl" style={{ background: `color-mix(in oklab, ${cat.color} 18%, transparent)` }}><Emo>{cat.icon}</Emo></span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">{itemLabel(it, idx)}</div>
                    <div className="text-xs text-muted">{cat.name}{it.code ? ` · ${it.code}` : ""}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold">{fmt(it.qty)} <span className="text-xs font-medium text-muted">{it.unit}</span></div>
                    <div className="text-[11px] text-muted">rezervas {fmt(it.minReserve)}</div>
                  </div>
                  <div className="flex gap-1"><StatusBadges st={st} size="sm" /></div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* summary by category */}
      <section className="space-y-5">
        <h2 className="text-xl font-extrabold">Kategorijų suvestinė</h2>
        {SECTIONS.map((sec) => {
          const cats = snap.categories.filter((c) => c.section === sec.key);
          if (!cats.length) return null;
          return (
            <div key={sec.key}>
              <Link href={sec.href} className="hoverable mb-2 inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted hover:text-fg">
                <Emo>{sec.emoji}</Emo> {sec.label}
              </Link>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {cats.map((c) => {
                  const crit = alerts.critical.filter((i) => i.categoryId === c.id);
                  const ord = alerts.ordered.filter((i) => i.categoryId === c.id);
                  const ok = !crit.length && !ord.length;
                  return (
                    <div key={c.id} className="panel hoverable p-4" style={{ borderColor: `color-mix(in oklab, ${c.color} 30%, var(--line))` }}>
                      <div className="mb-2 flex items-center gap-2">
                        <span className="grid h-9 w-9 place-items-center rounded-xl text-lg" style={{ background: `color-mix(in oklab, ${c.color} 18%, transparent)` }}><Emo>{c.icon}</Emo></span>
                        <div className="flex-1 font-bold">{c.name}</div>
                        {crit.length > 0 && <span className="badge b-crit">{crit.length} kritinės</span>}
                        {ord.length > 0 && <span className="badge b-ord">{ord.length} užsakyta</span>}
                      </div>
                      {ok ? (
                        <div className="flex items-center gap-2 rounded-xl bg-[var(--ok-bg)] px-3 py-2 text-sm font-semibold text-ok">✅ Viskas tvarkoje</div>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          {crit.map((i) => (
                            <Link key={`c${i.id}`} href={`/item/${i.id}`} className="subrow r-critical !py-1.5 text-sm font-semibold hover:brightness-95">
                              <span>⚠</span><span className="flex-1 truncate">{itemLabel(i, idx)}</span>
                              <span className="tabular-nums">{fmt(i.qty)} / {fmt(i.minReserve)}</span>
                            </Link>
                          ))}
                          {ord.map((i) => (
                            <Link key={`o${i.id}`} href={`/item/${i.id}`} className="subrow r-ordered !py-1.5 text-sm font-semibold text-ord hover:brightness-95">
                              <span>🛒</span><span className="flex-1 truncate">{itemLabel(i, idx)}</span>
                              <span className="text-xs opacity-80">{idx.orderByItem.get(i.id)?.qty != null ? `${fmt(idx.orderByItem.get(i.id)!.qty)} ${i.unit}` : "užsakyta"}</span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      {snap.log.length > 0 && (
        <section>
          <h2 className="mb-2 text-xl font-extrabold">Paskutiniai judėjimai</h2>
          <div className="panel divide-y divide-line">
            {snap.log.map((l) => {
              const it = idx.byId.get(l.itemId);
              if (!it) return null;
              return (
                <div key={l.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                  <span className={`badge ${l.delta >= 0 ? "b-ok" : "b-crit"}`}>{l.delta >= 0 ? "+" : ""}{fmt(l.delta)}</span>
                  <span className="flex-1 truncate font-semibold">{itemLabel(it, idx)}</span>
                  <span className="hidden text-xs text-muted sm:block">{userName(l.userId)}</span>
                  <span className="text-xs text-muted">{timeAgo(l.createdAt)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
