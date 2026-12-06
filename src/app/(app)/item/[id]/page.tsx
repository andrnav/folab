"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/store";
import { Emo, Empty, Skeleton } from "@/components/ui";
import { ItemCard } from "@/components/ItemCard";
import { fmt, isAdjustable, itemLabel, round, SECTIONS, statusOf } from "@/lib/calc";
import type { Item } from "@/lib/types";

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

function QrPanel({ item }: { item: Item }) {
  const { idx, openModal, call, toast } = useApp();
  if (!idx) return null;
  const st = statusOf(item, idx);
  const adjustable = isAdjustable(item, idx);
  const step = item.qrStep || 1;

  const act = (sign: 1 | -1) => {
    const next = round(item.qty + sign * step);
    if (next < 0) return toast("Likutis negali būti neigiamas", "err");
    const opId = uid();
    openModal({
      type: "confirm",
      title: sign > 0 ? "Papildyti likutį?" : "Paimti iš likučio?",
      text: `${itemLabel(item, idx)}: ${fmt(item.qty)} → ${fmt(next)} ${item.unit} (${sign > 0 ? "+" : "−"}${fmt(step)})`,
      confirmLabel: sign > 0 ? "Papildyti" : "Paimti",
      onConfirm: async () => {
        const r = await call("adjust", { id: item.id, delta: sign * step, opId });
        if (r.ok) toast(`Likutis atnaujintas: ${fmt(r.data?.qty ?? next)} ${item.unit}`);
        else toast(r.error || "Nepavyko", "err");
      },
    });
  };

  return (
    <div className={`panel p-5 ${st.critical ? "!border-[var(--crit-bd)]" : ""}`}>
      <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted">
        <Emo>📱</Emo> QR · {item.qrEnabled ? (item.qrMode === "adjust" ? "likučio koregavimas" : "likučio tikrinimas") : "išjungtas"}
      </div>
      <div className="text-2xl font-extrabold">{itemLabel(item, idx)}</div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="qty-big">{fmt(item.qty)}</span>
        <span className="text-lg font-semibold text-muted">{item.unit}</span>
        {st.critical && <span className="badge b-crit ml-2">⚠ Kritinė</span>}
        {st.ordered && <span className="badge b-ord">🛒 Užsakyta</span>}
      </div>
      {!item.qrEnabled && <p className="mt-3 text-sm text-muted">Šiai prekei QR funkcija išjungta – rodomas tik likutis. Pakeitimus galima daryti kortelėje žemiau.</p>}
      {item.qrEnabled && item.qrMode === "adjust" && adjustable && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button className="btn btn-green !py-4 !text-lg" onClick={() => act(1)}>➕ Papildyti {fmt(step)}</button>
          <button className="btn btn-red !py-4 !text-lg" onClick={() => act(-1)}>➖ Paimti {fmt(step)}</button>
        </div>
      )}
      {item.qrEnabled && item.qrMode === "check" && adjustable && (
        <div className="mt-4"><button className="btn btn-soft" onClick={() => openModal({ type: "adjust", itemId: item.id })}>✏️ Pereiti į koregavimą</button></div>
      )}
    </div>
  );
}

export default function ItemPage() {
  const { id } = useParams<{ id: string }>();
  const { snap, idx, checkSync, call, toast } = useApp();
  const [fromQr, setFromQr] = useState(false);
  const processedScans = useRef(new Set<string>());

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isQr = params.get("qr") === "1";
    const scanId = params.get("scan");
    setFromQr(isQr);
    checkSync();

    if (!isQr || !scanId || !snap || !idx) return;
    const scanKey = `${id}:${scanId}`;
    if (processedScans.current.has(scanKey)) return;
    processedScans.current.add(scanKey);

    const scannedItem = idx.byId.get(Number(id));
    if (!scannedItem || !scannedItem.qrEnabled || scannedItem.qrMode !== "adjust") return;
    if (!isAdjustable(scannedItem, idx)) return;

    const step = scannedItem.qrStep || 1;
    if (scannedItem.qty < step) {
      toast("Nepakanka likučio automatiniam nurašymui", "err");
      return;
    }

    void (async () => {
      const r = await call("adjust", {
        id: scannedItem.id,
        delta: -step,
        opId: `qr-${scanId}`,
      });
      if (r.ok) {
        toast(`Nurašyta ${fmt(step)} ${scannedItem.unit}. Liko ${fmt(r.data?.qty ?? scannedItem.qty - step)} ${scannedItem.unit}`);
      } else {
        toast(r.error || "Nepavyko nurašyti likučio", "err");
      }
    })();
  }, [id, snap, idx, checkSync, call, toast]);

  if (!snap || !idx) return <div className="mx-auto max-w-xl space-y-4"><Skeleton className="h-40" /><Skeleton className="h-72" /></div>;
  const item = idx.byId.get(Number(id));
  if (!item) return <Empty emoji="🕵️" title="Prekė nerasta" text="Ji galėjo būti ištrinta."><Link href="/" className="btn btn-primary mt-2">Į apžvalgą</Link></Empty>;
  const root = item.parentId ? idx.byId.get(item.parentId) ?? item : item;
  const cat = idx.catById.get(root.categoryId)!;
  const sec = SECTIONS.find((s) => s.key === cat.section);
  const showQr = fromQr || item.qrEnabled;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="text-sm text-muted">
        <Link href={sec?.href ?? "/"} className="font-semibold text-accent hover:underline">← {sec?.label}</Link> · {cat.icon} {cat.name}
      </div>
      {showQr && <QrPanel item={item} />}
      <ItemCard item={root} focusId={item.id !== root.id ? item.id : undefined} />
    </div>
  );
}
