"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { buildIndex, type Index } from "@/lib/calc";
import type { Me, Prefs, Snapshot } from "@/lib/types";

export type ModalState =
  | { type: "adjust"; itemId: number }
  | { type: "diameter"; itemId: number }
  | { type: "order"; itemId: number }
  | { type: "general"; orderId?: number; categoryId?: number }
  | { type: "item"; itemId?: number; categoryId?: number; parentId?: number }
  | { type: "offcutUse"; itemId: number }
  | { type: "confirm"; title: string; text: string; confirmLabel?: string; danger?: boolean; onConfirm: () => Promise<void> | void }
  | null;

type OpResult = { ok: boolean; data?: any; error?: string; conflict?: boolean }; // eslint-disable-line @typescript-eslint/no-explicit-any

type Ctx = {
  me: Me;
  isAdmin: boolean;
  snap: Snapshot | null;
  idx: Index | null;
  prefs: Prefs;
  syncing: boolean;
  lastSync: number;
  modal: ModalState;
  openModal: (m: ModalState) => void;
  closeModal: () => void;
  refresh: () => Promise<void>;
  checkSync: () => Promise<void>;
  call: (op: string, payload?: Record<string, unknown>) => Promise<OpResult>;
  toast: (text: string, kind?: "ok" | "err" | "info") => void;
  savePrefs: (p: Partial<Prefs>, emoji?: string) => Promise<void>;
  openOrder: (itemId: number) => void;
  logout: () => Promise<void>;
};

const AppCtx = createContext<Ctx>(null as never);
export const useApp = () => useContext(AppCtx);

export const DEFAULT_PREFS: Prefs = { theme: "emerald", mode: "auto", darkFrom: "18:00", darkTo: "09:00", view: "cards", performanceMode: false };

function isDark(p: Prefs) {
  if (p.mode !== "auto") return p.mode === "dark";
  const n = new Date();
  const c = n.getHours() * 60 + n.getMinutes();
  const [fh, fm] = p.darkFrom.split(":").map(Number);
  const [th, tm] = p.darkTo.split(":").map(Number);
  const a = fh * 60 + fm;
  const b = th * 60 + tm;
  return a <= b ? c >= a && c < b : c >= a || c < b;
}
function applyTheme(p: Prefs) {
  const d = document.documentElement;
  d.dataset.theme = p.theme;
  d.dataset.mode = isDark(p) ? "dark" : "light";
  d.dataset.performance = p.performanceMode ? "true" : "false";
}

export function AppProvider({ user, children }: { user: Me; children: ReactNode }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [me, setMe] = useState<Me>(user);
  const [prefs, setPrefs] = useState<Prefs>({ ...DEFAULT_PREFS, ...user.prefs });
  const [modal, setModal] = useState<ModalState>(null);
  const [toasts, setToasts] = useState<{ id: number; text: string; kind: string }[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState(0);
  const revRef = useRef(-1);
  const lastCheck = useRef(Date.now());
  const lastActive = useRef(Date.now());
  const idxRef = useRef<Index | null>(null);

  const idx = useMemo(() => {
    const i = snap ? buildIndex(snap) : null;
    idxRef.current = i;
    return i;
  }, [snap]);

  const toast = useCallback((text: string, kind: "ok" | "err" | "info" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "err" ? 5000 : 3000);
  }, []);

  const toLogin = () => {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
  };

  const refresh = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/data", { cache: "no-store" });
      if (res.status === 401) return toLogin();
      const j = await res.json();
      if (j.ok) {
        revRef.current = j.data.rev;
        setSnap(j.data);
        setMe(j.data.me);
        setLastSync(Date.now());
        lastCheck.current = Date.now();
      }
    } catch {
      /* offline – keep showing last data */
    } finally {
      setSyncing(false);
    }
  }, []);

  const checkSync = useCallback(async () => {
    lastCheck.current = Date.now();
    try {
      const res = await fetch("/api/sync", { cache: "no-store" });
      if (res.status === 401) return toLogin();
      const j = await res.json();
      if (j.ok) {
        if (j.rev !== revRef.current) {
          await refresh();
          toast("Duomenys atnaujinti 🔄", "info");
        } else setLastSync(Date.now());
      }
    } catch {
      /* ignore */
    }
  }, [refresh, toast]);

  const call = useCallback(
    async (op: string, payload: Record<string, unknown> = {}): Promise<OpResult> => {
      try {
        const res = await fetch("/api/op", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op, ...payload }),
        });
        if (res.status === 401) {
          toLogin();
          return { ok: false, error: "Sesija pasibaigė" };
        }
        const j: OpResult = await res.json().catch(() => ({ ok: false, error: "Serverio klaida" }));
        if (j.ok || j.conflict) await refresh();
        return j;
      } catch {
        return { ok: false, error: "Nėra ryšio su serveriu. Bandykite dar kartą." };
      }
    },
    [refresh],
  );

  // initial load
  useEffect(() => {
    refresh();
  }, [refresh]);

  // sync policy: every 5 min, only while the tab is visible and the user is active
  useEffect(() => {
    const touch = () => (lastActive.current = Date.now());
    const evs = ["pointerdown", "keydown", "touchstart"] as const;
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const tick = () => {
      if (document.hidden) return;
      if (Date.now() - lastActive.current > 10 * 60_000) return;
      if (Date.now() - lastCheck.current >= 5 * 60_000 - 1000) checkSync();
    };
    const iv = setInterval(tick, 5 * 60_000);
    const vis = () => {
      if (!document.hidden && Date.now() - lastCheck.current >= 5 * 60_000) checkSync();
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(iv);
      evs.forEach((e) => window.removeEventListener(e, touch));
      document.removeEventListener("visibilitychange", vis);
    };
  }, [checkSync]);

  // theme application (+ auto day/night)
  useEffect(() => {
    applyTheme(prefs);
    try {
      localStorage.setItem("fl_prefs", JSON.stringify(prefs));
    } catch {}
    if (prefs.mode !== "auto") return;
    const iv = setInterval(() => applyTheme(prefs), 60_000);
    return () => clearInterval(iv);
  }, [prefs]);

  const savePrefs = useCallback(
    async (p: Partial<Prefs>, emoji?: string) => {
      const next = { ...prefs, ...p };
      setPrefs(next);
      const r = await call("savePrefs", { prefs: next, emoji });
      if (!r.ok) toast(r.error || "Nepavyko išsaugoti nustatymų", "err");
    },
    [prefs, call, toast],
  );

  const openOrder = useCallback((itemId: number) => setModal({ type: "order", itemId }), []);
  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }, []);

  const value: Ctx = {
    me,
    isAdmin: me.role === "admin",
    snap,
    idx,
    prefs,
    syncing,
    lastSync,
    modal,
    openModal: setModal,
    closeModal: () => setModal(null),
    refresh,
    checkSync,
    call,
    toast,
    savePrefs,
    openOrder,
    logout,
  };

  return (
    <AppCtx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast-in pointer-events-auto rounded-2xl border px-4 py-2.5 text-sm font-semibold shadow-xl ${
              t.kind === "err" ? "b-crit" : t.kind === "info" ? "b-info" : "b-ok"
            }`}
            style={{ backdropFilter: "blur(8px)" }}
          >
            {t.kind === "err" ? "⚠️ " : t.kind === "ok" ? "✅ " : ""}
            {t.text}
          </div>
        ))}
      </div>
    </AppCtx.Provider>
  );
}
