"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/store";
import { Emo, Ic, Skeleton } from "@/components/ui";
import { StatusBadges } from "@/components/ItemCard";
import { fmt, fmtDateTime, itemLabel, listAlerts, searchItems, SECTIONS, statusOf } from "@/lib/calc";
import type { LabDay } from "@/lib/types";

function greeting(h: number) {
  if (h < 5) return { t: "Labos nakties", e: "🌙" };
  if (h < 11) return { t: "Labas rytas", e: "🌅" };
  if (h < 18) return { t: "Laba diena", e: "☀️" };
  return { t: "Labas vakaras", e: "🌆" };
}

function vocativeName(name: string) {
  const firstName = name.trim().split(/\s+/)[0];
  const known: Record<string, string> = {
    Andrius: "Andriau",
    Gabrielė: "Gabriele",
    Gabriele: "Gabriele",
    Ingrida: "Ingrida",
    Vakarė: "Vakare",
    Vakare: "Vakare",
    Mindaugas: "Mindaugai",
  };
  return known[firstName] ?? firstName;
}
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

function labStatus(hours: LabDay[], now: Date) {
  const dayIndex = (now.getDay() + 6) % 7;
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const today = hours[dayIndex];

  if (today && !today.closed) {
    const opening = toMin(today.open);
    const closing = toMin(today.close);
    if (currentMinute >= opening && currentMinute < closing) {
      return {
        open: true,
        remainingMinutes: closing - currentMinute,
        progress: Math.max(0, Math.min(1, (currentMinute - opening) / (closing - opening))),
      };
    }
  }

  // Poilsio intervalas: nuo paskutinio uždarymo iki kito atidarymo.
  const previousClose = new Date(now);
  let foundPrevious = false;
  for (let offset = 0; offset <= 7; offset++) {
    const date = new Date(now);
    date.setDate(now.getDate() - offset);
    const day = hours[(date.getDay() + 6) % 7];
    if (!day || day.closed) continue;
    const closeMinute = toMin(day.close);
    const candidate = new Date(date);
    candidate.setHours(Math.floor(closeMinute / 60), closeMinute % 60, 0, 0);
    if (candidate.getTime() <= now.getTime()) {
      previousClose.setTime(candidate.getTime());
      foundPrevious = true;
      break;
    }
  }

  const nextOpen = new Date(now);
  let foundNext = false;
  for (let offset = 0; offset <= 7; offset++) {
    const date = new Date(now);
    date.setDate(now.getDate() + offset);
    const day = hours[(date.getDay() + 6) % 7];
    if (!day || day.closed) continue;
    const openMinute = toMin(day.open);
    const candidate = new Date(date);
    candidate.setHours(Math.floor(openMinute / 60), openMinute % 60, 0, 0);
    if (candidate.getTime() > now.getTime()) {
      nextOpen.setTime(candidate.getTime());
      foundNext = true;
      break;
    }
  }

  if (!foundPrevious || !foundNext) {
    return { open: false, remainingMinutes: 0, progress: 0 };
  }

  const total = nextOpen.getTime() - previousClose.getTime();
  const elapsed = now.getTime() - previousClose.getTime();
  return {
    open: false,
    remainingMinutes: Math.max(0, Math.ceil((nextOpen.getTime() - now.getTime()) / 60000)),
    progress: total > 0 ? Math.max(0, Math.min(1, elapsed / total)) : 0,
  };
}
function relativeEventTime(value: string | Date, now = new Date()) {
  const eventTime = new Date(value).getTime();
  if (!Number.isFinite(eventTime)) return "";

  const elapsedMs = Math.max(0, now.getTime() - eventTime);
  const minutes = Math.floor(elapsedMs / 60_000);

  if (minutes < 60) {
    return `prieš ${Math.max(1, minutes)} min.`;
  }

  const hours = Math.floor(elapsedMs / 3_600_000);
  if (hours < 24) {
    return `prieš ${hours}h`;
  }

  const days = Math.floor(elapsedMs / 86_400_000);
  return days === 1 ? "prieš 1 dieną" : `prieš ${days} dienas`;
}

function remainingLabel(minutes: number) {
  return minutes < 60 ? `${minutes} min.` : `${Math.floor(minutes / 60)} val.`;
}

function RollingNumber({ value, className = "" }: { value: number; className?: string }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    let frame = 0;
    const duration = 2400;
    const start = performance.now();
    const animate = (time: number) => {
      const t = Math.min(1, (time - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(value * eased));
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span className={className}>{shown}</span>;
}

function LabTimeline({ progress, open }: { progress: number; open: boolean }) {
  const [shownProgress, setShownProgress] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setShownProgress(progress), 120);
    return () => clearTimeout(timer);
  }, [progress]);

  const percent = Math.round(progress * 100);

  return (
    <div className="mt-3 flex items-center gap-2.5">
      <span className="shrink-0 text-xl" aria-hidden="true">
        {open ? "🧑‍💻" : "🏠"}
      </span>
      <div className="relative h-11 min-w-0 flex-1" aria-label={`Praėjo ${percent}% ${open ? "darbo" : "poilsio"} laiko`}>
        <div className="absolute inset-x-0 top-1/2 h-5 -translate-y-1/2 overflow-hidden rounded-full border border-white/15 bg-black/20 shadow-inner">
          <div
            className="absolute inset-y-0 left-0 rounded-full"
            style={{
              width: `${shownProgress * 100}%`,
              background: open
                ? "linear-gradient(90deg, rgba(255,255,255,.18), rgba(255,255,255,.42))"
                : "linear-gradient(90deg, rgba(255,255,255,.12), rgba(255,255,255,.28))",
              transition: "width 2.2s cubic-bezier(.2,.75,.25,1)",
            }}
          />
        </div>
        <div
          className="absolute top-1/2 z-10 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-300/45 blur-lg animate-pulse"
          style={{ left: `clamp(18px, ${shownProgress * 100}%, calc(100% - 18px))`, transition: "left 2.2s cubic-bezier(.2,.75,.25,1)" }}
          aria-hidden="true"
        />
        <div
          className="absolute top-1/2 z-20 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-white text-[11px] font-black leading-none tabular-nums text-slate-800 shadow-[0_2px_5px_rgba(15,23,42,0.28)]"
          style={{ left: `clamp(18px, ${shownProgress * 100}%, calc(100% - 18px))`, transition: "left 2.2s cubic-bezier(.2,.75,.25,1)" }}
        >
          {percent}%
        </div>
      </div>
      <span className="shrink-0 text-xl" aria-hidden="true">
        {open ? "🏠" : "🧑‍💻"}
      </span>
    </div>
  );
}

export default function Overview() {
  const { snap, idx, me } = useApp();
  const [q, setQ] = useState("");
  const [now, setNow] = useState<Date | null>(null);
  const inp = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNow(new Date());
    const iv = setInterval(() => setNow(new Date()), 30_000);
    inp.current?.focus();
    return () => clearInterval(iv);
  }, []);

  const results = useMemo(() => (snap && idx ? searchItems(snap, idx, q) : []), [snap, idx, q]);
  const alerts = useMemo(() => (snap && idx ? listAlerts(snap, idx) : null), [snap, idx]);

  if (!snap || !idx || !alerts) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-36" />
        <Skeleton className="h-24" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-72" /><Skeleton className="h-72" /><Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  const g = greeting(now?.getHours() ?? 12);
  const lab = now ? labStatus(snap.settings.labHours, now) : null;
  const userName = (id: number | null) => snap.users.find((u) => u.id === id)?.name ?? "—";
  const userEmoji = (id: number | null) => snap.users.find((u) => u.id === id)?.emoji ?? "👤";
  const orderedItems = alerts.ordered;
  // Apžvalgoje rodomos tik kritinės prekės, kurioms dar nėra aktyvaus užsakymo.
  // Sandėlio kategorijų būsenos neliečiamos: ten prekė ir toliau lieka kritinė bei užsakyta.
  const criticalItems = alerts.critical.filter((item) => !statusOf(item, idx).ordered);
  const recentLogs = [...snap.log]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 10);

  const categoryCards = SECTIONS.map((section) => {
    const categories = snap.categories.filter((c) => c.section === section.key);
    const categoryIds = new Set(categories.map((c) => c.id));
    const low = criticalItems.filter((it) => categoryIds.has(it.categoryId)).length;
    const orders = orderedItems.filter((it) => categoryIds.has(it.categoryId)).length;
    return { ...section, low, orders };
  }).filter((section) => section.low > 0 || section.orders > 0);

  const activeOrders = snap.orders.filter((o) => o.status === "active");
  const orderRows = [...activeOrders]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 10);

  const todayKey = now
    ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
    : "";
  const todayLogs = snap.log.filter((log) => {
    const date = new Date(log.createdAt);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return key === todayKey;
  });
  const todayAdded = todayLogs.filter((log) => log.delta > 0).length;
  const todayRemoved = todayLogs.filter((log) => log.delta < 0).length;

  return (
    <div className="space-y-6">
      {/* Pasisveikinimas */}
      <section
        className="relative overflow-hidden rounded-[1.75rem] p-6 text-white shadow-xl sm:p-8"
        style={{ background: "linear-gradient(125deg,var(--accent),var(--accent2))" }}
      >
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-[0.18em] opacity-80">
              {now?.toLocaleDateString("lt-LT", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </div>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {g.t}, {vocativeName(me.name)}! <Emo>{g.e}</Emo>
            </h1>
            {lab && (
              <div className="mt-4 max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/10 px-3 py-2 text-sm font-semibold backdrop-blur">
                  <span className={lab.open ? "animate-pulse" : "emo-bob"}>{lab.open ? "🟢" : "😴"}</span>
                  {lab.open
                    ? `Laboratorija dirbs dar ${remainingLabel(lab.remainingMinutes)}`
                    : lab.remainingMinutes > 0
                      ? `Laboratorija ilsisi dar ${remainingLabel(lab.remainingMinutes)}`
                      : "Laboratorija ilsisi"}
                </div>
                <LabTimeline
                  progress={lab.progress}
                  open={lab.open}
                />
              </div>
            )}
          </div>
          <div className="grid w-full min-w-0 grid-cols-3 gap-2 sm:min-w-[330px] sm:w-auto">
            <div className="rounded-2xl border border-white/30 bg-slate-950/15 px-3 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_5px_16px_rgba(15,23,42,0.12)] backdrop-blur-sm">
              <div className="mb-1.5 flex items-center justify-between gap-1"><span className="text-lg">⚠️</span><span className="rounded-full border border-white/20 bg-white/15 px-1.5 py-0.5 text-[9px] font-bold">DĖMESIO</span></div>
              <div className="text-3xl font-extrabold tabular-nums"><RollingNumber value={criticalItems.length} /></div>
              <div className="mt-1 text-[10px] font-bold uppercase leading-tight tracking-wide opacity-90">Neužsakyta</div>
            </div>
            <div className="rounded-2xl border border-white/30 bg-slate-950/15 px-3 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_5px_16px_rgba(15,23,42,0.12)] backdrop-blur-sm">
              <div className="mb-1.5 flex items-center justify-between gap-1"><span className="text-lg">🚚</span><span className="rounded-full border border-white/20 bg-white/15 px-1.5 py-0.5 text-[9px] font-bold">TIEKIAMA</span></div>
              <div className="text-3xl font-extrabold tabular-nums"><RollingNumber value={activeOrders.length} /></div>
              <div className="mt-1 text-[10px] font-bold uppercase leading-tight tracking-wide opacity-90">Atvyksta</div>
            </div>
            <div className="rounded-2xl border border-white/30 bg-slate-950/15 px-3 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_5px_16px_rgba(15,23,42,0.12)] backdrop-blur-sm">
              <div className="mb-1.5 flex items-center justify-between gap-1"><span className="text-lg">🔄</span><span className="rounded-full border border-white/20 bg-white/15 px-1.5 py-0.5 text-[9px] font-bold">ŠIANDIEN</span></div>
              <div className="flex items-baseline gap-1 text-xl font-extrabold tabular-nums">
                <span className="text-emerald-100">+<RollingNumber value={todayAdded} /></span>
                <span className="opacity-70">/</span>
                <span className="text-rose-100">−<RollingNumber value={todayRemoved} /></span>
              </div>
              <div className="mt-1 text-[10px] font-bold uppercase leading-tight tracking-wide opacity-90">Pokyčiai</div>
            </div>
          </div>
        </div>
      </section>

      {/* Greita paieška */}
      <section>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"><Ic name="search" size={22} /></span>
          <input
            ref={inp}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ieškoti prekės pagal pavadinimą, kodą ar dydį…"
            className="input !rounded-2xl !py-4 !pl-12 !text-base shadow-sm"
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
                <Link key={it.id} href={`/item/${it.id}`} className={`flex flex-wrap items-center gap-3 px-4 py-3 transition hover:bg-surface2 ${st.unused ? "opacity-55 grayscale" : ""}`}>
                  <span className="grid h-10 w-10 place-items-center rounded-xl text-xl" style={{ background: `color-mix(in oklab, ${cat.color} 18%, transparent)` }}><Emo>{cat.icon}</Emo></span>
                  <div className="min-w-0 flex-1"><div className="truncate font-bold">{itemLabel(it, idx)}</div><div className="text-xs text-muted">{cat.name}{it.code ? ` · ${it.code}` : ""}</div></div>
                  <div className="text-right"><div className="text-lg font-extrabold">{fmt(it.qty)} <span className="text-xs font-medium text-muted">{it.unit}</span></div><div className="text-[11px] text-muted">rezervas {fmt(it.minReserve)}</div></div>
                  <StatusBadges st={st} size="sm" />
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Kategorijos: rodomos tik tos, kuriose yra įspėjimų arba aktyvių užsakymų */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-2">
          <div><h2 className="text-xl font-extrabold">Reikalauja dėmesio</h2></div>
          <span className="text-xs text-muted">{categoryCards.length} aktualios skiltys</span>
        </div>
        {categoryCards.length === 0 ? (
          <div className="panel flex items-center gap-3 p-5 text-sm font-medium text-ok"><span className="text-2xl">✅</span>Šiuo metu visose kategorijose likučiai pakankami ir nėra laukiamų užsakymų.</div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {categoryCards.map((section) => (
              <Link
                key={section.key}
                href={section.href}
                className="group relative isolate overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface2)] p-3 text-[var(--fg)] shadow-sm transition duration-200 hover:border-[var(--accent)] hover:shadow-md active:translate-y-0"
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--accent)] via-[var(--accent2)] to-transparent opacity-80" />
                <div className="flex items-center gap-2.5">
                  <div
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-[var(--surface)] text-2xl shadow-inner"
                    aria-hidden="true"
                  >
                    <Emo>{section.emoji}</Emo>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-extrabold leading-snug">{section.label}</p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  {section.orders > 0 && (
                    <div
                      className="min-w-0 rounded-lg border px-2.5 py-2"
                      style={{
                        background: "color-mix(in srgb, var(--ord-bg) 58%, var(--surface))",
                        borderColor: "color-mix(in srgb, var(--ord-fg) 24%, var(--line))",
                      }}
                    >
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide" style={{ color: "var(--ord-fg)" }}>
                        <span aria-hidden="true">📦</span>
                        <span>Užsakytos prekės</span>
                      </div>
                      <div className="mt-0.5 text-xl font-extrabold leading-none tabular-nums" style={{ color: "var(--ord-fg)" }}>
                        {section.orders}
                      </div>
                    </div>
                  )}

                  {section.low > 0 && (
                    <div
                      className="min-w-0 rounded-lg border px-2.5 py-2"
                      style={{
                        background: "color-mix(in srgb, var(--crit-bg) 58%, var(--surface))",
                        borderColor: "color-mix(in srgb, var(--crit-fg) 24%, var(--line))",
                      }}
                    >
                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide" style={{ color: "var(--crit-fg)" }}>
                        <span aria-hidden="true">⚠️</span>
                        <span>Žemi likučiai</span>
                      </div>
                      <div className="mt-0.5 text-xl font-extrabold leading-none tabular-nums" style={{ color: "var(--crit-fg)" }}>
                        {section.low}
                      </div>
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Trys informaciniai stulpeliai */}
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <section className="panel min-w-0 p-4 sm:p-5">
          <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold">
            <span>⚠️</span> Neužsakyta
            <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: "var(--crit-bg)", color: "var(--crit-fg)" }}>{criticalItems.length}</span>
          </h2>
          {criticalItems.length === 0 ? (
            <p className="rounded-xl px-3 py-3 text-sm font-medium" style={{ background: "var(--ok-bg)", color: "var(--ok-fg)" }}>✅ Visų prekių likučiai pakankami.</p>
          ) : (
            <ul className="space-y-1.5">
              {criticalItems.slice(0, 12).map((it) => {
                const cat = idx.catById.get(it.categoryId);
                return (
                  <li key={it.id}>
                    <Link href={`/item/${it.id}`} className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition hover:brightness-[0.98]" style={{ background: "color-mix(in srgb, var(--crit-bg) 48%, var(--surface))", borderColor: "color-mix(in srgb, var(--crit-fg) 22%, var(--line))" }}>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{itemLabel(it, idx)}</span>
                        <span className="block truncate text-xs text-muted">{cat?.name ?? "Prekė"}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-base font-extrabold leading-none" style={{ color: "var(--crit-fg)" }}>{fmt(it.qty)} <span className="text-xs font-semibold">{it.unit}</span></span>
                        <span className="text-[11px] font-semibold" style={{ color: "var(--ord-fg)" }}>min kiekis {fmt(it.minReserve)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel min-w-0 p-4 sm:p-5">
          <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold">
            <span>🚚</span> Atvyksta
            <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: "var(--ord-bg)", color: "var(--ord-fg)" }}>{activeOrders.length}</span>
          </h2>
          {orderRows.length === 0 ? (
            <p className="rounded-xl px-3 py-3 text-sm font-medium" style={{ background: "var(--ok-bg)", color: "var(--ok-fg)" }}>✅ Šiuo metu nėra užsakytų medžiagų.</p>
          ) : (
            <ul className="space-y-2">
              {orderRows.map((o) => {
                const category = idx.catById.get(o.categoryId);
                const item = o.itemId ? idx.byId.get(o.itemId) : undefined;
                const href = item ? `/item/${item.id}` : category ? `/s/${category.section}` : "/orders";
                const creator = userName(o.createdBy);
                return (
                  <li key={o.id}>
                    <Link href={href} className="block rounded-xl border px-3 py-2.5 transition hover:brightness-[0.98]" style={{ background: "color-mix(in srgb, var(--ord-bg) 52%, var(--surface))", borderColor: "color-mix(in srgb, var(--ord-fg) 24%, var(--line))" }}>
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0 text-sm font-bold leading-snug">{o.title || (item ? itemLabel(item, idx) : "Bendras užsakymas")}</span>
                        <span className="shrink-0 text-sm font-extrabold" style={{ color: "var(--ord-fg)" }}>{o.qty != null ? `${fmt(o.qty)} ${item?.unit ?? ""}` : "Užsakyta"}</span>
                      </span>
                      {o.comment && <span className="mt-1.5 block rounded-lg border px-2.5 py-2 text-xs font-bold leading-relaxed" style={{ background: "color-mix(in srgb, var(--ord-bg) 38%, var(--surface))", borderColor: "color-mix(in srgb, var(--ord-fg) 28%, var(--line))", color: "var(--fg)" }}>💬 {o.comment}</span>}
                      <span className="mt-1.5 block text-[11px] leading-relaxed text-muted">
                        {category?.icon ?? "📦"} {category?.name ?? "Medžiaga"} · <Emo>{userEmoji(o.createdBy)}</Emo> {creator} · {relativeEventTime(o.createdAt, now ?? new Date())}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <Link href="/orders" className="mt-3 inline-flex text-xs font-bold text-[var(--accent)] hover:underline">Visi užsakymai →</Link>
        </section>

        <section className="panel min-w-0 p-4 sm:p-5">
          <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold"><span>🕒</span> Įvykiai</h2>
          {recentLogs.length === 0 ? (
            <p className="text-sm text-muted">Dar nėra veiksmų.</p>
          ) : (
            <ul className="space-y-2.5">
              {recentLogs.map((log) => {
                const item = idx.byId.get(log.itemId);
                if (!item) return null;
                const added = log.delta > 0;
                return (
                  <li key={log.id} className="flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm transition-colors" style={{ background: "color-mix(in srgb, #60a5fa 16%, var(--surface))", borderColor: "color-mix(in srgb, #60a5fa 32%, var(--line))" }}>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{itemLabel(item, idx)}</span>
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-muted"><Emo>{userEmoji(log.userId)}</Emo> {userName(log.userId)} · {relativeEventTime(log.createdAt, now ?? new Date())}</span>
                    </span>
                    <span className="shrink-0 rounded-lg px-2 py-1 text-xs font-extrabold" style={log.delta > 0 ? { background: "var(--ok-bg)", color: "var(--ok-fg)" } : log.delta < 0 ? { background: "color-mix(in srgb, var(--crit-bg) 28%, var(--surface))", color: "var(--crit-fg)" } : { background: "var(--surface)", color: "var(--muted)" }}>
                      {log.delta > 0 ? "+" : ""}{fmt(log.delta)} {item.unit}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
