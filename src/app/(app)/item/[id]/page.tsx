"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/store";
import { Empty, Skeleton } from "@/components/ui";
import { ItemCard } from "@/components/ItemCard";
import { fmt, isAdjustable, SECTIONS } from "@/lib/calc";

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export default function ItemPage() {
  const { id } = useParams<{ id: string }>();
  const { snap, idx, checkSync, call, toast } = useApp();
  const processedScans = useRef(new Set<string>());

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    checkSync();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!snap || !idx) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get("qr") !== "1") return;

    const item = idx.byId.get(Number(id));
    if (!item || !item.qrEnabled || item.qrMode !== "adjust" || !isAdjustable(item, idx)) return;

    // QR lipdukas turi pastovų URL. Sukuriame vienkartinį nuskaitymo ID ir
    // įrašome jį į URL, kad puslapio atnaujinimas nekartotų nurašymo.
    let scanId = params.get("scan");
    if (!scanId) {
      scanId = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : uid();
      params.set("scan", scanId);
      window.history.replaceState(window.history.state, "", `${window.location.pathname}?${params.toString()}`);
    }

    if (processedScans.current.has(scanId)) return;
    processedScans.current.add(scanId);

    const step = Math.max(0.01, item.qrStep || 1);
    void (async () => {
      const r = await call("adjust", { id: item.id, delta: -step, opId: `qr-${scanId}` });
      if (r.ok) {
        toast(`Nurašyta ${fmt(step)} ${item.unit}. Likutis: ${fmt(r.data?.qty ?? Math.max(0, item.qty - step))} ${item.unit}`);
        await checkSync();
      } else {
        toast(r.error || "Nepavyko nurašyti likučio", "err");
      }
    })();
  }, [id, snap, idx, call, toast, checkSync]);

  if (!snap || !idx) return <div className="mx-auto max-w-xl space-y-4"><Skeleton className="h-40" /><Skeleton className="h-72" /></div>;
  const item = idx.byId.get(Number(id));
  if (!item) return <Empty emoji="🕵️" title="Prekė nerasta" text="Ji galėjo būti ištrinta."><Link href="/" className="btn btn-primary mt-2">Į apžvalgą</Link></Empty>;
  const root = item.parentId ? idx.byId.get(item.parentId) ?? item : item;
  const cat = idx.catById.get(root.categoryId)!;
  const sec = SECTIONS.find((s) => s.key === cat.section);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="text-sm text-muted">
        <Link href={sec?.href ?? "/"} className="font-semibold text-accent hover:underline">← {sec?.label}</Link> · {cat.icon} {cat.name}
      </div>
      <ItemCard item={root} focusId={item.id !== root.id ? item.id : undefined} />
    </div>
  );
}
