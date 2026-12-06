"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useApp } from "./store";
import { Emo, Ic } from "./ui";
import ModalHost from "./modals";
import { listAlerts, SECTIONS, timeAgo } from "@/lib/calc";

const NAV: { href: string; label: string; emoji: string; section?: string; group: string }[] = [
  { href: "/", label: "Apžvalga", emoji: "🏠", group: "Apžvalga" },
  { href: "/s/photo", label: "Foto medžiagos", emoji: "🧻", section: "photo", group: "Sandėlio kategorijos" },
  { href: "/s/wide", label: "Plačiaformatė spauda", emoji: "🖨️", section: "wide", group: "Sandėlio kategorijos" },
  { href: "/s/sublimation", label: "Sublimacija", emoji: "🫧", section: "sublimation", group: "Sandėlio kategorijos" },
  { href: "/s/poremiai", label: "Poremiai", emoji: "🔲", section: "poremiai", group: "Sandėlio kategorijos" },
  { href: "/s/framing", label: "Rėminimas", emoji: "📐", section: "framing", group: "Sandėlio kategorijos" },
  { href: "/s/walldecor", label: "Wall Decor", emoji: "🖼️", section: "walldecor", group: "Sandėlio kategorijos" },
  { href: "/s/other", label: "Kita", emoji: "📦", section: "other", group: "Sandėlio kategorijos" },
  { href: "/orders", label: "Užsakomos medžiagos", emoji: "🛒", group: "Valdymas" },
  { href: "/qr", label: "QR kodai", emoji: "📱", group: "Valdymas" },
  { href: "/settings", label: "Nustatymai", emoji: "⚙️", group: "Valdymas" },
];
void SECTIONS;

export default function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { me, snap, idx, syncing, lastSync, checkSync, logout, modal } = useApp();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    let orders = 0;
    if (snap && idx) {
      const { critical } = listAlerts(snap, idx);
      for (const it of critical) {
        const sec = idx.catById.get(it.categoryId)?.section;
        if (sec) m[sec] = (m[sec] ?? 0) + 1;
      }
      orders = snap.orders.filter((o) => o.status === "active").length;
    }
    return { m, orders };
  }, [snap, idx]);

  const online = (snap?.users ?? []).filter((u) => u.active && (u.id === me.id || (u.lastSeen && Date.now() - new Date(u.lastSeen).getTime() < 7 * 60_000)));

  const nav = (
    <nav className="flex flex-col gap-1">
      {NAV.map((n, index) => {
        const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
        const c = n.section ? counts.m[n.section] : n.href === "/orders" ? counts.orders : 0;
        const showGroup = index === 0 || NAV[index - 1].group !== n.group;
        return (
          <div key={n.href} className="flex flex-col gap-1">
            {showGroup && (
              <div className={`flex items-center gap-2 px-3 ${index === 0 ? "mb-1" : "mb-1 mt-4"}`}>
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">{n.group}</span>
                {index > 0 && <span className="h-px flex-1 bg-line" />}
              </div>
            )}
            <Link href={n.href} className={`navlink hoverable ${active ? "active" : ""}`}>
              <span className="w-6 text-center text-xl"><Emo>{n.emoji}</Emo></span>
              <span className="flex-1 truncate">{n.label}</span>
              {c > 0 && (
                <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold ${n.href === "/orders" ? "bg-amber-400 text-amber-950" : "bg-rose-500 text-white shadow-[0_0_10px_rgba(244,63,94,0.7)]"}`}>{c}</span>
              )}
            </Link>
          </div>
        );
      })}
    </nav>
  );

  const brand = (
    <Link href="/" className="hoverable mb-6 flex items-center gap-3 px-1">
      <div className="grid h-11 w-11 place-items-center rounded-2xl text-2xl text-white shadow-lg" style={{ background: "linear-gradient(135deg,var(--accent),var(--accent2))" }}>
        <Emo>📸</Emo>
      </div>
      <div className="leading-tight">
        <div className="text-lg font-extrabold tracking-tight">Folab</div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.25em] text-muted">Laboratorija</div>
      </div>
    </Link>
  );

  return (
    <div className="min-h-screen lg:pl-72">
      {/* desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-line bg-surface/80 p-5 backdrop-blur-xl lg:flex">
        {brand}
        <div className="-mr-2 flex-1 overflow-y-auto pr-2">{nav}</div>
        <div className="mt-4 rounded-2xl border border-line bg-surface2 p-3 text-xs text-muted">
          Atnaujinta {lastSync ? timeAgo(new Date(lastSync).toISOString()) : "…"}
        </div>
      </aside>

      {/* mobile drawer */}
      {open && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="overlay absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="drawer-in absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-surface p-5 shadow-2xl">
            <div className="mb-2 flex items-start justify-between">
              {brand}
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Uždaryti"><Ic name="x" /></button>
            </div>
            <div className="flex-1 overflow-y-auto">{nav}</div>
          </aside>
        </div>
      )}

      {/* top bar */}
      <header className="no-print sticky top-0 z-40 flex items-center gap-3 border-b border-line bg-surface/75 px-4 py-3 backdrop-blur-xl sm:px-6">
        <button className="icon-btn lg:hidden" onClick={() => setOpen(true)} aria-label="Meniu"><Ic name="menu" size={22} /></button>
        <div className="flex items-center gap-2 lg:hidden">
          <span className="text-xl"><Emo>📸</Emo></span>
          <span className="font-extrabold">FotoLab</span>
        </div>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <div className="hidden min-w-0 items-center gap-2 sm:flex">
            <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-muted">Prisijungę</span>
            <div className="flex max-w-[55vw] flex-row-reverse items-center justify-end gap-1.5 overflow-x-auto py-1">
              {online.map((u) => (
                <div
                  key={u.id}
                  className="hoverable inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface2 px-2.5 py-1.5 text-xs font-semibold text-main shadow-sm"
                >
                  <span className="text-base leading-none"><Emo>{u.emoji}</Emo></span>
                  <span className="whitespace-nowrap">{u.name}</span>
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.65)]" />
                </div>
              ))}
            </div>
          </div>
          <button className="icon-btn" onClick={() => checkSync()} title="Patikrinti atnaujinimus" aria-label="Atnaujinti">
            <span className={syncing ? "inline-block animate-spin" : "inline-block"}><Ic name="refresh" /></span>
          </button>
          <div className="relative">
            <button onClick={() => setMenu((m) => !m)} className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-2.5 py-1.5 hover:bg-surface2">
              <span className="text-lg">{me.emoji}</span>
              <span className="hidden text-sm font-semibold sm:block">{me.name}</span>
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
                <div className="modal-in panel absolute right-0 top-full z-50 mt-2 w-60 p-3">
                  <div className="px-2 pb-2">
                    <div className="font-bold">{me.name}</div>
                    <div className="truncate text-xs text-muted">{me.email}</div>
                    <span className={`badge mt-2 ${me.role === "admin" ? "b-info" : "b-gray"}`}>{me.role === "admin" ? "Administratorius" : "Darbuotojas"}</span>
                  </div>
                  <Link href="/settings" onClick={() => setMenu(false)} className="btn btn-ghost mb-2 w-full">⚙️ Nustatymai</Link>
                  <button onClick={logout} className="btn btn-danger w-full"><Ic name="logout" size={16} /> Atsijungti</button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <main key={pathname} className="page-enter mx-auto max-w-[1500px] px-4 py-5 sm:px-6 sm:py-7">{children}</main>
      {modal !== undefined && <ModalHost />}
    </div>
  );
}
