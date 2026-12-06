"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { useApp } from "@/components/store";
import { Emo, Empty, Ic, Modal, Skeleton } from "@/components/ui";
import { fmt, itemLabel, norm } from "@/lib/calc";
import type { Item } from "@/lib/types";

function QrImg({ url, size = 120 }: { url: string; size?: number }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, { margin: 1, width: size * 3, errorCorrectionLevel: "M" }).then((d) => live && setSrc(d));
    return () => {
      live = false;
    };
  }, [url, size]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="QR kodas" width={size} height={size} style={{ width: size, height: size }} /> : <div className="skeleton" style={{ width: size, height: size }} />;
}

function Scanner({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let done = false;
    const canvas = document.createElement("canvas");
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const tick = () => {
          if (done) return;
          if (v.readyState === v.HAVE_ENOUGH_DATA) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
            ctx.drawImage(v, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(img.data, img.width, img.height);
            if (code?.data) {
              try {
                const u = new URL(code.data, window.location.origin);
                if (u.origin === window.location.origin && u.pathname.startsWith("/item/")) {
                  done = true;
                  // Kiekvienas nuskaitymas gauna unikalų identifikatorių,
                  // kad puslapio perkrovimas neatliktų to paties nurašymo dar kartą.
                  if (u.searchParams.get("qr") === "1") {
                    u.searchParams.set("scan", `${Date.now()}-${Math.random().toString(36).slice(2)}`);
                  }
                  router.push(u.pathname + u.search);
                  onClose();
                  return;
                }
                setErr("Šis QR kodas nepriklauso sandėlio sistemai.");
              } catch {
                setErr("Neatpažintas QR kodas.");
              }
            }
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        setErr("Nepavyko pasiekti kameros. Leiskite naudoti kamerą arba skenuokite telefono kamera.");
      }
    })();
    return () => {
      done = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [router, onClose]);
  return (
    <Modal title="📷 Skenuoti QR kodą" onClose={onClose}>
      <div className="overflow-hidden rounded-2xl bg-black">
        <video ref={video} playsInline muted className="aspect-square w-full object-cover" />
      </div>
      {err ? <p className="mt-3 text-sm font-medium text-crit">{err}</p> : <p className="mt-3 text-sm text-muted">Nukreipkite kamerą į QR kodą…</p>}
    </Modal>
  );
}

export default function QrPage() {
  const { snap, idx, isAdmin, call, toast } = useApp();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [scan, setScan] = useState(false);
  const [origin, setOrigin] = useState("");
  const [printIds, setPrintIds] = useState<number[]>([]);
  useEffect(() => setOrigin(window.location.origin), []);

  const list = useMemo(() => {
    if (!snap || !idx) return [];
    const tokens = norm(q).split(/\s+/).filter(Boolean);
    return snap.items
      .filter((i) => i.kind === "item" || i.kind === "variant")
      .filter((i) => {
        if (!tokens.length) return true;
        const hay = norm(`${itemLabel(i, idx)} ${i.code} ${idx.catById.get(i.categoryId)?.name ?? ""}`);
        return tokens.every((t) => hay.includes(t));
      });
  }, [snap, idx, q]);

  if (!snap || !idx) return <div className="space-y-4"><Skeleton className="h-16" /><Skeleton className="h-96" /></div>;

  const url = (i: Item) => `${origin}/item/${i.id}?qr=1`;
  const toggleSel = (id: number) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const enabled = list.filter((i) => i.qrEnabled);
  const doPrint = (ids: number[]) => {
    const ok = ids.filter((id) => snap.items.find((i) => i.id === id)?.qrEnabled);
    if (!ok.length) return toast("Pasirinktoms prekėms QR kodas neįjungtas", "err");
    setPrintIds(ok);
    setTimeout(() => window.print(), 350);
  };
  async function bulk(ids: number[], payload: Record<string, unknown>) {
    const r = await call("qrSet", { ids, ...payload });
    r.ok ? toast("QR nustatymai atnaujinti") : toast(r.error || "Nepavyko", "err");
  }
  const printItems = snap.items.filter((i) => printIds.includes(i.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight"><span className="hoverable"><Emo>📱</Emo></span> QR kodai</h1>
        <button className="btn btn-primary" onClick={() => setScan(true)}><Ic name="camera" size={16} /> Skenuoti kamera</button>
      </div>
      <p className="text-sm text-muted">Nuskenavus QR telefono kamera atsidaro konkreti prekė (reikia prisijungti). Režimas „tikrinimas“ tik parodo likutį, „koregavimas“ leidžia papildyti / paimti nustatytą kiekį po patvirtinimo.</p>

      <div className="panel flex flex-wrap items-center gap-3 p-3">
        <div className="relative min-w-[14rem] flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><Ic name="search" /></span>
          <input className="input !pl-10" placeholder="Ieškoti pagal pavadinimą ar kodą…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn btn-ghost" onClick={() => setSel(new Set(list.map((i) => i.id)))}>Pažymėti visus</button>
        <button className="btn btn-ghost" onClick={() => setSel(new Set())} disabled={!sel.size}>Atžymėti</button>
        <button className="btn btn-soft" disabled={!sel.size} onClick={() => doPrint([...sel])}><Ic name="print" size={16} /> Spausdinti ({sel.size})</button>
        {isAdmin && (
          <>
            <button className="btn btn-ghost" disabled={!sel.size} onClick={() => bulk([...sel], { enabled: true })}>Įjungti</button>
            <button className="btn btn-ghost" disabled={!sel.size} onClick={() => bulk([...sel], { enabled: false })}>Išjungti</button>
          </>
        )}
      </div>

      {list.length === 0 ? (
        <Empty emoji="🔎" title="Prekių nerasta" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((i) => {
            const parentWithKids = i.kind === "item" && ["variants", "rolls"].includes(idx.catById.get(i.categoryId)?.displayType ?? "");
            return (
              <div key={i.id} className={`panel flex gap-3 p-3 ${i.qrEnabled ? "" : "opacity-70"}`}>
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--accent)]" checked={sel.has(i.id)} onChange={() => toggleSel(i.id)} aria-label="Pažymėti" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{itemLabel(i, idx)}</div>
                  <div className="font-mono text-xs text-muted">{i.code || "—"} · {fmt(i.qty)} {i.unit}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <label className={`flex items-center gap-1.5 text-xs font-semibold ${isAdmin ? "cursor-pointer" : ""}`}>
                      <input type="checkbox" disabled={!isAdmin} className="accent-[var(--accent)]" checked={i.qrEnabled} onChange={(e) => bulk([i.id], { enabled: e.target.checked })} /> QR
                    </label>
                    <select className="input !w-auto !py-1 !text-xs" disabled={!isAdmin || parentWithKids} value={parentWithKids ? "check" : i.qrMode} onChange={(e) => bulk([i.id], { mode: e.target.value })}>
                      <option value="check">Tikrinimas</option>
                      <option value="adjust">Koregavimas</option>
                    </select>
                    {i.qrMode === "adjust" && !parentWithKids && <span className="badge b-info">±{fmt(i.qrStep)}</span>}
                  </div>
                  {i.qrEnabled && <button className="btn btn-ghost btn-sm mt-2" onClick={() => doPrint([i.id])}><Ic name="print" size={14} /> Spausdinti</button>}
                </div>
                {i.qrEnabled && origin && <QrImg url={url(i)} size={92} />}
              </div>
            );
          })}
        </div>
      )}
      {enabled.length > 0 && <div className="flex justify-end"><button className="btn btn-soft" onClick={() => doPrint(enabled.map((i) => i.id))}><Ic name="print" size={16} /> Spausdinti visus įjungtus ({enabled.length})</button></div>}

      {/* print layout: only this block is visible when printing */}
      <div className="print-area">
        {printItems.filter((i) => i.qrEnabled).map((i) => (
          <div key={i.id} className="print-label">
            <QrImg url={url(i)} size={150} />
            <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>{itemLabel(i, idx)}</div>
            <div style={{ fontFamily: "monospace", fontSize: 12 }}>{i.code}</div>
          </div>
        ))}
      </div>
      {scan && <Scanner onClose={() => setScan(false)} />}
    </div>
  );
}
