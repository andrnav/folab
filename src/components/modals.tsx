"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useApp } from "./store";
import { Field, Modal } from "./ui";
import {
  DISPLAY_TYPES,
  fmt,
  fmtDateTime,
  itemLabel,
  parseNum,
  rollPct,
  round,
  SECTIONS,
  stepsFor,
  TANK_COLORS,
} from "@/lib/calc";

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

function ErrorBox({ text }: { text: string }) {
  if (!text) return null;
  return <div role="alert" className="mt-3 rounded-xl border border-[var(--crit-bd)] bg-[var(--crit-bg)] px-3 py-2 text-sm font-medium text-crit">⚠️ {text}</div>;
}

export default function ModalHost() {
  const { modal, closeModal } = useApp();
  if (!modal) return null;
  switch (modal.type) {
    case "adjust":
      return <AdjustModal itemId={modal.itemId} onClose={closeModal} />;
    case "diameter":
      return <DiameterModal itemId={modal.itemId} onClose={closeModal} />;
    case "order":
      return <OrderModal itemId={modal.itemId} onClose={closeModal} />;
    case "general":
      return <GeneralModal orderId={modal.orderId} categoryId={modal.categoryId} onClose={closeModal} />;
    case "item":
      return <ItemFormModal itemId={modal.itemId} categoryId={modal.categoryId} parentId={modal.parentId} onClose={closeModal} />;
    case "offcutUse":
      return <OffcutUseModal itemId={modal.itemId} onClose={closeModal} />;
    case "confirm":
      return <ConfirmModal {...modal} onClose={closeModal} />;
  }
}

/* ------------------------------ confirm ------------------------------ */
function ConfirmModal({ title, text, confirmLabel, danger, onConfirm, onClose }: { title: string; text: string; confirmLabel?: string; danger?: boolean; onConfirm: () => Promise<void> | void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Atšaukti</button>
          <button
            className={`btn ${danger ? "btn-red" : "btn-primary"}`}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm();
              onClose();
            }}
          >
            {busy && <span className="spinner" />} {confirmLabel || "Patvirtinti"}
          </button>
        </>
      }
    >
      <p className="text-sm">{text}</p>
    </Modal>
  );
}

/* ------------------------------ adjust ------------------------------ */
function AdjustModal({ itemId, onClose }: { itemId: number; onClose: () => void }) {
  const { idx, call, toast } = useApp();
  const item = idx?.byId.get(itemId);
  const cat = item ? idx?.catById.get(item.categoryId) : undefined;
  // Tuščias laukas reiškia, kad naudotojas dar neįvedė naujo tikslaus likučio.
  const [amount, setAmount] = useState("");
  const amountInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const opId = useRef(uid());

  // Mobiliajame telefone neatidarome klaviatūros automatiškai.
  // Platesniuose ekranuose išlaikomas ankstesnis automatinis fokusavimas.
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) return;
    amountInputRef.current?.focus();
  }, []);

  if (!item || !cat || !idx) return null;

  const tracking = item.kind === "offcut" ? "whole" : cat.trackingType;
  const steps = stepsFor(tracking);
  const hasValue = amount.trim() !== "";
  const target = hasValue ? parseNum(amount) : item.qty;
  const valid = hasValue && Number.isFinite(target) && target >= 0 &&
    (tracking !== "whole" || Number.isInteger(target));
  const negative = valid && target < 0;
  const delta = valid ? round(target - item.qty) : 0;

  // Greitieji mygtukai keičia dabartinį sandėlio kiekį, o ne įveda papildomą delta.
  // Jei lauke jau yra įrašytas tikslus kiekis, skaičiuojame nuo jo.
  const quick = (step: number) => {
    const base = hasValue && Number.isFinite(parseNum(amount)) ? parseNum(amount) : item.qty;
    const next = round(base + step);
    if (next < 0) {
      setErr("Likutis negali būti neigiamas");
      return;
    }
    setAmount(String(next));
    setErr("");
  };

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    const r = await call("adjust", { id: item!.id, delta, opId: opId.current });
    setBusy(false);
    if (!r.ok) return setErr(r.error || "Nepavyko");
    toast(`${item!.name}: ${fmt(item!.qty)} → ${fmt(r.data?.qty ?? target)} ${item!.unit}`);
    onClose();
  }

  return (
    <Modal
      title={<span>Koreguoti: {itemLabel(item, idx)}</span>}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Atšaukti</button>
          <button className="btn btn-primary" disabled={!valid || busy} onClick={submit}>
            {busy && <span className="spinner" />} Išsaugoti likutį
          </button>
        </>
      }
    >
      <div className="rounded-2xl bg-surface2 p-4 text-center">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted">Dabartinis likutis</div>
        <div className="qty-big mt-1">{fmt(item.qty)} <span className="text-lg font-semibold text-muted">{item.unit}</span></div>
        {item.minReserve > 0 && <div className="mt-1 text-xs text-muted">Min. rezervas: {fmt(item.minReserve)} {item.unit}</div>}
      </div>

      <div className="mt-4">
        <Field label={`Naujas tikslus kiekis (${item.unit})`} hint="Įrašykite galutinį likutį. Jei nieko neįvedate, galite naudoti greituosius mygtukus.">
          <input
            className="input !text-xl !font-bold"
            inputMode="decimal"
            ref={amountInputRef}
            placeholder={fmt(item.qty)}
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setErr(""); }}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
        </Field>
        <div className="mt-1 text-xs text-muted">Pilkai rodomas skaičius yra dabartinis likutis. Pradėjus rašyti, jis automatiškai pakeičiamas.</div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-2">
          {steps.map((step) => (
            <button key={`plus${step}`} className="btn btn-soft" onClick={() => quick(step)}>+{fmt(step)}</button>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          {steps.map((step) => (
            <button key={`minus${step}`} className="btn btn-danger" disabled={item.qty === 0 && !hasValue} onClick={() => quick(-step)}>−{fmt(step)}</button>
          ))}
        </div>
      </div>

      <div className={`mt-4 rounded-2xl border p-3 text-center ${valid ? "b-ok" : "border-line bg-surface2 text-muted"}`}>
        <div className="text-xs font-semibold uppercase tracking-wider opacity-80">Galutinis likutis</div>
        <div className="text-3xl font-extrabold">{valid ? fmt(target) : fmt(item.qty)} <span className="text-base">{item.unit}</span></div>
        {valid && item.minReserve > 0 && target < item.minReserve && <div className="text-xs font-semibold">Bus žemiau minimalaus rezervo</div>}
        {hasValue && !valid && <div className="text-xs font-semibold">{tracking === "whole" ? "Įveskite sveiką neneigiamą skaičių" : "Įveskite neneigiamą skaičių"}</div>}
      </div>
      <ErrorBox text={err} />
    </Modal>
  );
}

/* ------------------------------ roll diameter ------------------------------ */
function DiameterModal({ itemId, onClose }: { itemId: number; onClose: () => void }) {
  const { idx, call, toast } = useApp();
  const roll = idx?.byId.get(itemId);
  const [val, setVal] = useState(roll ? String(roll.params.curD ?? "") : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!roll || !idx) return null;
  const newD = Number(roll.params.newD);
  const emptyD = Number(roll.params.emptyD);
  const cur = parseNum(val);
  const ok = Number.isFinite(cur) && cur >= emptyD && cur <= newD;
  const pct = ok ? rollPct(newD, emptyD, cur) : null;
  async function submit() {
    if (!ok || busy) return;
    setBusy(true);
    const r = await call("setDiameter", { id: roll!.id, curD: cur });
    setBusy(false);
    if (!r.ok) return setErr(r.error || "Nepavyko");
    toast(`${roll!.name}: likutis ${fmt(r.data?.qty, 1)} %`);
    onClose();
  }
  return (
    <Modal
      title={`Rulono likutis: ${itemLabel(roll, idx)}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Atšaukti</button>
          <button className="btn btn-primary" disabled={!ok || busy} onClick={submit}>{busy && <span className="spinner" />} Išsaugoti</button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-xl bg-surface2 p-2"><div className="text-xs text-muted">Naujas</div><b>{fmt(newD)}</b></div>
        <div className="rounded-xl bg-surface2 p-2"><div className="text-xs text-muted">Tuščia ritė</div><b>{fmt(emptyD)}</b></div>
        <div className="rounded-xl bg-surface2 p-2"><div className="text-xs text-muted">Dabar likutis</div><b>{fmt(roll.qty, 1)} %</b></div>
      </div>
      <div className="mt-4">
        <Field label="Dabartinis skersmuo" hint="Išmatuokite rulono skersmenį tomis pačiomis vienetais kaip naujo ir tuščio rulono.">
          <input className="input !text-xl !font-bold" inputMode="decimal" autoFocus value={val} onChange={(e) => { setVal(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && submit()} />
        </Field>
      </div>
      <div className={`mt-4 rounded-2xl border p-3 text-center ${ok ? "b-ok" : "border-line bg-surface2 text-muted"}`}>
        <div className="text-xs font-semibold uppercase tracking-wider">Naujas likutis</div>
        <div className="text-3xl font-extrabold">{pct === null ? "–" : `${fmt(pct, 1)} %`}</div>
        {val && !ok && <div className="text-xs font-semibold">Skersmuo turi būti tarp {fmt(emptyD)} ir {fmt(newD)}</div>}
      </div>
      <ErrorBox text={err} />
    </Modal>
  );
}

/* ------------------------------ item order ------------------------------ */
function OrderModal({ itemId, onClose }: { itemId: number; onClose: () => void }) {
  const { idx, snap, call, toast, openModal } = useApp();
  const item = idx?.byId.get(itemId);
  const existing = idx?.orderByItem.get(itemId);
  const [qty, setQty] = useState(existing?.qty != null ? String(existing.qty) : "");
  const [comment, setComment] = useState(existing?.comment ?? "");
  const [recv, setRecv] = useState(existing?.qty != null ? String(existing.qty) : "");
  const [receiving, setReceiving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!item || !idx || !snap) return null;
  const cat = idx.catById.get(item.categoryId)!;
  const creator = existing ? snap.users.find((u) => u.id === existing.createdBy) : undefined;
  const isRolls = cat.displayType === "rolls" && item.kind === "item";

  const qtyNum = qty.trim() === "" ? null : parseNum(qty);
  const qtyBad = qtyNum !== null && !(qtyNum > 0);

  async function save() {
    if (qtyBad || busy) return;
    setBusy(true);
    setErr("");
    const r = existing
      ? await call("orderUpdate", { id: existing.id, qty: qtyNum, comment })
      : await call("orderCreate", { itemId: item!.id, qty: qtyNum, comment });
    setBusy(false);
    if (!r.ok && !r.conflict) return setErr(r.error || "Nepavyko");
    if (r.data?.existing || r.conflict) {
      toast("Šiai prekei jau yra aktyvus užsakymas – atidarytas esamas", "info");
      setBusy(false);
      return; // modal re-renders with the existing order
    }
    toast(existing ? "Užsakymas atnaujintas" : "Užsakymas sukurtas 🛒");
    onClose();
  }
  async function cancelOrder() {
    openModal({
      type: "confirm",
      title: "Atšaukti užsakymą?",
      text: `Užsakymas „${itemLabel(item!, idx!)}“ bus pažymėtas kaip atšauktas.`,
      confirmLabel: "Atšaukti užsakymą",
      danger: true,
      onConfirm: async () => {
        const r = await call("orderCancel", { id: existing!.id });
        if (r.ok) toast("Užsakymas atšauktas", "info");
        else toast(r.error || "Nepavyko", "err");
      },
    });
  }
  const recvNum = parseNum(recv);
  const recvOk = Number.isFinite(recvNum) && recvNum > 0 && ((cat.trackingType !== "whole" && item.kind !== "variant" && !isRolls) || Number.isInteger(recvNum));
  async function receive() {
    if (!existing || !recvOk || busy) return;
    setBusy(true);
    const r = await call("orderReceive", { id: existing.id, receivedQty: recvNum });
    setBusy(false);
    if (!r.ok) return setErr(r.error || "Nepavyko");
    toast(`Gauta: ${fmt(recvNum)} ${isRolls ? "rul." : item!.unit}. Likutis atnaujintas 📦`);
    onClose();
  }

  return (
    <Modal
      title={existing ? "🛒 Aktyvus užsakymas" : "🛒 Naujas užsakymas"}
      onClose={onClose}
      footer={
        receiving ? (
          <>
            <button className="btn btn-ghost" onClick={() => setReceiving(false)}>Atgal</button>
            <button className="btn btn-green" disabled={!recvOk || busy} onClick={receive}>{busy && <span className="spinner" />} Patvirtinti gavimą</button>
          </>
        ) : (
          <>
            {existing && <button className="btn btn-danger mr-auto" onClick={cancelOrder}>Atšaukti užsakymą</button>}
            {existing && <button className="btn btn-green" onClick={() => setReceiving(true)}>📦 Gauta</button>}
            <button className="btn btn-primary" disabled={qtyBad || busy} onClick={save}>{busy && <span className="spinner" />} {existing ? "Išsaugoti" : "Sukurti užsakymą"}</button>
          </>
        )
      }
    >
      <div className="mb-3 rounded-2xl bg-surface2 p-3">
        <div className="text-lg font-bold">{itemLabel(item, idx)}</div>
        <div className="text-xs text-muted">{cat.icon} {cat.name} · likutis {fmt(item.qty)} {item.unit} · rezervas {fmt(item.minReserve)}</div>
        {existing && <div className="mt-1 text-xs text-muted">Užsakė <b>{creator?.name ?? "—"}</b> · {fmtDateTime(existing.createdAt)}</div>}
      </div>
      {receiving && existing ? (
        <div>
          <Field label={isRolls ? "Faktiškai gauta rulonų (vnt.)" : `Faktiškai gautas kiekis (${item.unit})`} hint={isRolls ? "Bus sukurti nauji pilni rulonai." : "Šis kiekis bus pridėtas prie sandėlio likučio."}>
            <input className="input !text-xl !font-bold" inputMode="decimal" autoFocus value={recv} onChange={(e) => { setRecv(e.target.value); setErr(""); }} />
          </Field>
          {existing.qty != null && <p className="mt-2 text-sm text-muted">Užsakyta: {fmt(existing.qty)} {item.unit}</p>}
          {recvOk && !isRolls && <p className="mt-2 text-sm font-semibold text-ok">Naujas likutis: {fmt(item.qty + recvNum)} {item.unit}</p>}
        </div>
      ) : (
        <div className="space-y-3">
          <Field label={`Užsakomas kiekis (neprivaloma)`}>
            <input className="input" inputMode="decimal" placeholder="pvz., 10" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
          <Field label="Komentaras (neprivaloma)">
            <textarea className="input" rows={3} placeholder="pvz., tiekėjas pažadėjo pristatyti antradienį" value={comment} onChange={(e) => setComment(e.target.value)} />
          </Field>
          {item.supplierUrl && <a className="text-sm font-semibold text-accent underline" href={item.supplierUrl} target="_blank" rel="noreferrer">🔗 Tiekėjo nuoroda</a>}
        </div>
      )}
      <ErrorBox text={err} />
    </Modal>
  );
}

/* ------------------------------ general order ------------------------------ */
function GeneralModal({ orderId, categoryId, onClose }: { orderId?: number; categoryId?: number; onClose: () => void }) {
  const { snap, call, toast } = useApp();
  const order = snap?.orders.find((o) => o.id === orderId);
  const [cat, setCat] = useState(order?.categoryId ?? categoryId ?? snap?.categories[0]?.id ?? 0);
  const [title, setTitle] = useState(order?.title ?? "");
  const [comment, setComment] = useState(order?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!snap) return null;
  async function save() {
    if (!title.trim() || busy) return setErr("Įveskite užsakymo pavadinimą");
    setBusy(true);
    const r = order ? await call("generalUpdate", { id: order.id, title, comment }) : await call("generalCreate", { categoryId: cat, title, comment });
    setBusy(false);
    if (!r.ok) return setErr(r.error || "Nepavyko");
    toast(order ? "Užsakymas atnaujintas" : "Bendras užsakymas sukurtas");
    onClose();
  }
  return (
    <Modal
      title={order ? "Redaguoti bendrą užsakymą" : "Naujas bendras užsakymas"}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Atšaukti</button>
          <button className="btn btn-primary" disabled={busy} onClick={save}>{busy && <span className="spinner" />} Išsaugoti</button>
        </>
      }
    >
      <p className="mb-3 text-xs text-muted">Bendras užsakymas – tik priminimas kategorijai. Jis neturi kiekio ir nekeičia sandėlio likučio.</p>
      <div className="space-y-3">
        <Field label="Kategorija">
          <select className="input" disabled={!!order} value={cat} onChange={(e) => setCat(Number(e.target.value))}>
            {SECTIONS.map((s) => (
              <optgroup key={s.key} label={s.label}>
                {snap.categories.filter((c) => c.section === s.key).map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label="Užsakymo pavadinimas">
          <input className="input" autoFocus placeholder="pvz., Užsakyti baltų rėmelių" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Komentaras / pastaba">
          <textarea className="input" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
      </div>
      <ErrorBox text={err} />
    </Modal>
  );
}

/* ------------------------------ offcut use ------------------------------ */
function OffcutUseModal({ itemId, onClose }: { itemId: number; onClose: () => void }) {
  const { idx, call, toast } = useApp();
  const groups = (idx?.children.get(itemId) ?? []).filter((k) => k.kind === "offcut" && k.qty > 0);
  const [sel, setSel] = useState<number>(groups[0]?.id ?? 0);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const aN = parseNum(a);
  const bN = parseNum(b);
  const hasRem = a.trim() !== "" || b.trim() !== "";
  const remOk = !hasRem || (aN > 0 && bN > 0);
  async function submit() {
    if (!sel || !remOk || busy) return;
    setBusy(true);
    const r = await call("offcutUse", { id: sel, a: hasRem ? aN : 0, b: hasRem ? bN : 0 });
    setBusy(false);
    if (!r.ok) return setErr(r.error || "Nepavyko");
    toast(hasRem ? `Atraiža panaudota, liko ${fmt(aN)}×${fmt(bN)} cm` : "Atraiža panaudota");
    onClose();
  }
  return (
    <Modal
      title="✂️ Panaudota atraiža"
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Atšaukti</button>
          <button className="btn btn-primary" disabled={!sel || !remOk || busy} onClick={submit}>{busy && <span className="spinner" />} Patvirtinti</button>
        </>
      }
    >
      {groups.length === 0 ? (
        <p className="text-sm text-muted">Atraižų nėra.</p>
      ) : (
        <div className="space-y-3">
          <Field label="Kuri atraiža panaudota?">
            <div className="grid gap-2">
              {groups.map((g) => (
                <button key={g.id} onClick={() => setSel(g.id)} className={`subrow justify-between ${sel === g.id ? "!border-[var(--accent)] !bg-soft" : ""}`}>
                  <b>{fmt(Number(g.params.a))} × {fmt(Number(g.params.b))} cm</b>
                  <span className="text-sm text-muted">{fmt(g.qty)} vnt.</span>
                </button>
              ))}
            </div>
          </Field>
          <Field label="Likusios medžiagos matmenys (jei liko)" hint="Palikite tuščia, jei nieko nebeliko. Likutis bus įrašytas kaip nauja atraiža.">
            <div className="grid grid-cols-2 gap-2">
              <input className="input" inputMode="decimal" placeholder="A, cm" value={a} onChange={(e) => setA(e.target.value)} />
              <input className="input" inputMode="decimal" placeholder="B, cm" value={b} onChange={(e) => setB(e.target.value)} />
            </div>
          </Field>
        </div>
      )}
      <ErrorBox text={err} />
    </Modal>
  );
}

/* ------------------------------ item form ------------------------------ */
function Num({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <input className="input" inputMode="decimal" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}
function Row({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3">{children}</div>;
}

function ItemFormModal({ itemId, categoryId, parentId, onClose }: { itemId?: number; categoryId?: number; parentId?: number; onClose: () => void }) {
  const { idx, snap, call, toast, openModal } = useApp();
  const existing = itemId ? idx?.byId.get(itemId) : undefined;
  const parent = existing?.parentId ? idx?.byId.get(existing.parentId) : parentId ? idx?.byId.get(parentId) : undefined;
  const editable = useMemo(() => (snap?.categories ?? []).filter((c) => !c.locked), [snap]);
  const [catId, setCatId] = useState<number>(existing?.categoryId ?? parent?.categoryId ?? categoryId ?? editable[0]?.id ?? 0);
  const cat = idx?.catById.get(catId);
  const p = existing?.params ?? {};
  const pp = parent?.params ?? {};
  const s = (v: unknown) => (v === undefined || v === null ? "" : String(v));

  const [f, setF] = useState({
    name: existing ? (idx?.catById.get(existing.categoryId)?.displayType === "photo_paper" ? existing.name.replace(/\s+cm$/i, "") : existing.name) : "",
    code: existing?.code ?? "",
    description: existing?.description ?? "",
    unit: existing?.unit ?? cat?.defaultUnit ?? "vnt.",
    qty: existing?.kind === "offcut" ? String(existing.qty) : "",
    min: s(existing ? existing.minReserve : cat?.defaultMin ?? 0),
    notes: existing?.notes ?? "",
    supplierUrl: existing?.supplierUrl ?? "",
    qrEnabled: existing?.qrEnabled ?? false,
    qrMode: existing?.qrMode ?? "check",
    qrStep: s(existing?.qrStep ?? 1),
    color: s(p.color) || "blue",
    small: !!p.small,
    capacity: s(p.capacity),
    capacityUnit: s(p.capacityUnit) || "ml",
    length: s(p.length ?? (existing ? "" : pp.length)),
    a: s(p.a),
    b: s(p.b),
    newD: s(p.newD ?? pp.newD),
    emptyD: s(p.emptyD ?? pp.emptyD),
    curD: s(p.curD),
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((o) => ({ ...o, [k]: v }));
  const firstCat = useRef(true);
  useEffect(() => {
    if (existing || !cat) return;
    if (firstCat.current) {
      firstCat.current = false;
      return;
    }
    setF((o) => ({ ...o, unit: cat.defaultUnit, min: String(cat.defaultMin), color: cat.displayType === "bottles" ? "black" : "blue" }));
  }, [catId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!idx || !snap || !cat) return null;
  const dt = cat.displayType;
  const kind = existing?.kind ?? (parent ? (dt === "rolls" ? "roll" : dt === "sheets" ? "offcut" : "variant") : "item");
  const computed = kind === "item" && (dt === "variants" || dt === "rolls");
  const units = Array.from(new Set([...snap.settings.units, f.unit]));
  const tracking = kind === "variant" ? "whole" : cat.trackingType;

  const titles: Record<string, string> = { item: "prekė", variant: "dydis / variantas", roll: "rulonas", offcut: "atraižų grupė" };
  const title = `${existing ? "Redaguoti" : "Nauja"}: ${titles[kind]}${parent ? ` · ${parent.name}` : ""}`;

  async function submit() {
    setErr("");
    if (busy) return;
    const params: Record<string, unknown> = {};
    if (dt === "tanks") Object.assign(params, { color: f.color, small: f.small });
    if (dt === "bottles") Object.assign(params, { color: f.color, capacity: f.capacity, capacityUnit: f.capacityUnit });
    if (dt === "baguettes") params.length = f.length;
    if (dt === "sheets" || kind === "offcut") Object.assign(params, { a: f.a, b: f.b });
    if (dt === "rolls") Object.assign(params, { newD: f.newD, emptyD: f.emptyD, length: f.length, curD: f.curD || f.newD });
    setBusy(true);
    const r = await call("itemSave", {
      id: existing?.id,
      categoryId: catId,
      parentId: parent?.id,
      name: f.name,
      code: f.code,
      description: f.description,
      unit: f.unit,
      qty: f.qty,
      minReserve: f.min,
      notes: f.notes,
      supplierUrl: f.supplierUrl,
      qrEnabled: f.qrEnabled,
      qrMode: computed ? "check" : f.qrMode,
      qrStep: f.qrStep,
      params,
    });
    setBusy(false);
    if (!r.ok) return setErr(r.error || "Nepavyko išsaugoti");
    toast(existing ? "Pakeitimai išsaugoti" : kind === "item" && dt === "variants" ? "Prekė sukurta – dabar kortelėje pridėkite dydžius" : "Sukurta ✨");
    onClose();
  }

  const qrBlock = (
    <div className="rounded-2xl border border-line bg-surface2 p-3">
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={f.qrEnabled} onChange={(e) => set("qrEnabled", e.target.checked)} /> 📱 QR kodas įjungtas
      </label>
      {f.qrEnabled && !computed && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="QR režimas">
            <select className="input" value={f.qrMode} onChange={(e) => set("qrMode", e.target.value as "check" | "adjust")}>
              <option value="check">Likučio tikrinimas</option>
              <option value="adjust">Likučio koregavimas</option>
            </select>
          </Field>
          {f.qrMode === "adjust" && <Field label="Kiekis vienam skenavimui"><Num value={f.qrStep} onChange={(v) => set("qrStep", v)} /></Field>}
        </div>
      )}
    </div>
  );

  const body = (() => {
    if (kind === "roll")
      return (
        <div className="space-y-3">
          <Field label="Pavadinimas (neprivaloma)"><input className="input" placeholder="Rulonas #3" value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Row>
            <Field label="Naujo rulono skersmuo"><Num value={f.newD} onChange={(v) => set("newD", v)} /></Field>
            <Field label="Tuščios ritės skersmuo"><Num value={f.emptyD} onChange={(v) => set("emptyD", v)} /></Field>
          </Row>
          <Row>
            <Field label="Dabartinis skersmuo" hint="Tuščia = naujas rulonas"><Num value={f.curD} onChange={(v) => set("curD", v)} placeholder={f.newD} /></Field>
            <Field label="Rulono ilgis, m (nebūtina)"><Num value={f.length} onChange={(v) => set("length", v)} /></Field>
          </Row>
          {!existing && rollPct(parseNum(f.newD), parseNum(f.emptyD), parseNum(f.curD || f.newD)) > 0 && (
            <p className="text-sm font-semibold text-ok">Likutis: {fmt(rollPct(parseNum(f.newD), parseNum(f.emptyD), parseNum(f.curD || f.newD)), 1)} %</p>
          )}
        </div>
      );
    if (kind === "offcut")
      return (
        <div className="space-y-3">
          <Row>
            <Field label="A kraštinė, cm"><Num value={f.a} onChange={(v) => set("a", v)} /></Field>
            <Field label="B kraštinė, cm"><Num value={f.b} onChange={(v) => set("b", v)} /></Field>
          </Row>
          <Field label="Likutis (vnt.)"><Num value={f.qty} onChange={(v) => set("qty", v)} placeholder="1" /></Field>
          {Number(parseNum(f.a)) > 0 && Number(parseNum(f.b)) > 0 && <p className="text-sm text-muted">Vienos atraižos plotas: {fmt((parseNum(f.a) * parseNum(f.b)) / 10000, 3)} m²</p>}
        </div>
      );
    if (kind === "variant")
      return (
        <div className="space-y-3">
          <Field label="Dydis / variantas"><input className="input" autoFocus placeholder="pvz., 15x21" value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="Kodas" hint={`Palikus tuščią: ${parent?.code || "KODAS"}-${f.name || "dydis"}`}><input className="input" value={f.code} onChange={(e) => set("code", e.target.value)} /></Field>
          <Row>
            {!existing && <Field label="Pradinis likutis"><Num value={f.qty} onChange={(v) => set("qty", v)} placeholder="0" /></Field>}
            <Field label="Min. rezervas"><Num value={f.min} onChange={(v) => set("min", v)} /></Field>
          </Row>
          {qrBlock}
        </div>
      );

    // kind === item
    const locked = cat.locked;
    return (
      <div className="space-y-3">
        {!existing && !locked && (
          <Field label="Kategorija">
            <select className="input" value={catId} onChange={(e) => setCatId(Number(e.target.value))}>
              {SECTIONS.map((sec) => (
                <optgroup key={sec.key} label={sec.label}>
                  {editable.filter((c) => c.section === sec.key).map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name} · {DISPLAY_TYPES[c.displayType]}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
        )}
        {existing && !locked && (
          <Field label="Kategorija">
            <select className="input" value={catId} onChange={(e) => setCatId(Number(e.target.value))}>
              {editable.filter((c) => c.displayType === dt).map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
          </Field>
        )}
        <Row>
          <Field label="Pavadinimas"><input className="input" autoFocus={!existing} disabled={locked && dt !== "photo_paper"} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="Prekės kodas"><input className="input" disabled={locked && dt !== "photo_paper"} value={f.code} onChange={(e) => set("code", e.target.value)} /></Field>
        </Row>
        <Field label="Aprašymas"><input className="input" value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>

        {/* type-specific parameters */}
        {dt === "tanks" && (
          <div className="grid grid-cols-2 items-end gap-3">
            <Field label="Bako spalva">
              <select className="input" value={f.color} onChange={(e) => set("color", e.target.value)}>
                {["blue", "pink", "yellow", "green"].map((k) => <option key={k} value={k}>{TANK_COLORS[k].label}</option>)}
              </select>
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={f.small} onChange={(e) => set("small", e.target.checked)} /> Mažesnis bakas</label>
          </div>
        )}
        {dt === "bottles" && (
          <>
            <Field label="Spalva">
              <select className="input" value={f.color} onChange={(e) => set("color", e.target.value)}>
                {["magenta", "orange", "cyan", "lightBlack", "yellow", "lightMagenta", "black", "lightCyan"].map((k) => <option key={k} value={k}>{TANK_COLORS[k].label}</option>)}
              </select>
            </Field>
            <Row>
              <Field label="Talpa (neprivaloma)"><Num value={f.capacity} onChange={(v) => set("capacity", v)} placeholder="pvz., 700" /></Field>
              <Field label="Talpos vienetas"><input className="input" value={f.capacityUnit} onChange={(e) => set("capacityUnit", e.target.value)} /></Field>
            </Row>
          </>
        )}
        {dt === "baguettes" && <Field label="Vieno bageto ilgis, m" hint="Nustatomas čia – koreguojant kiekį nebereikia įvesti."><Num value={f.length} onChange={(v) => set("length", v)} placeholder="pvz., 3" /></Field>}
        {dt === "sheets" && (
          <Row>
            <Field label="Plokštės A, cm"><Num value={f.a} onChange={(v) => set("a", v)} /></Field>
            <Field label="Plokštės B, cm"><Num value={f.b} onChange={(v) => set("b", v)} /></Field>
          </Row>
        )}
        {dt === "rolls" && (
          <>
            <Row>
              <Field label="Naujo rulono skersmuo"><Num value={f.newD} onChange={(v) => set("newD", v)} /></Field>
              <Field label="Tuščios ritės skersmuo"><Num value={f.emptyD} onChange={(v) => set("emptyD", v)} /></Field>
            </Row>
            <Field label="Rulono ilgis, m (nebūtina)" hint="Rulonus pridėsite kortelėje arba jie atsiras gavus užsakymą."><Num value={f.length} onChange={(v) => set("length", v)} /></Field>
          </>
        )}
        {dt === "variants" && <p className="rounded-xl bg-info-bg px-3 py-2 text-sm b-info">Dydžius / variantus pridėsite sukūrus prekę – tiesiai jos kortelėje. Bendras likutis skaičiuojamas automatiškai.</p>}

        <Row>
          {!existing && !computed && <Field label={`Pradinis likutis (${f.unit})`} hint={tracking === "whole" ? "Sveikas skaičius" : undefined}><Num value={f.qty} onChange={(v) => set("qty", v)} placeholder="0" /></Field>}
          <Field label="Min. rezervas"><Num value={f.min} onChange={(v) => set("min", v)} /></Field>
        </Row>
        {!locked && (
          <Field label="Matavimo vienetas">
            <select className="input" value={f.unit} onChange={(e) => set("unit", e.target.value)}>
              {units.map((u) => <option key={u}>{u}</option>)}
            </select>
          </Field>
        )}
        <Field label="Pastabos"><textarea className="input" rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
        <Field label="Tiekėjo nuoroda"><input className="input" placeholder="https://…" value={f.supplierUrl} onChange={(e) => set("supplierUrl", e.target.value)} /></Field>
        {qrBlock}
      </div>
    );
  })();

  return (
    <Modal
      title={title}
      wide
      onClose={onClose}
      footer={
        <>
          {existing?.kind === "offcut" && (
            <button
              className="btn btn-red mr-auto"
              disabled={busy}
              onClick={() => openModal({
                type: "confirm",
                title: "Ištrinti atraižą?",
                text: `Atraižų grupė ${existing.name} (${fmt(existing.qty)} vnt.) bus ištrinta.`,
                confirmLabel: "Ištrinti",
                danger: true,
                onConfirm: async () => {
                  const result = await call("itemDelete", { id: existing.id });
                  if (result.ok) toast("Atraiža ištrinta", "info");
                  else toast(result.error || "Nepavyko ištrinti", "err");
                },
              })}
            >
              Ištrinti atraižą
            </button>
          )}
          <button className="btn btn-ghost" onClick={onClose}>Atšaukti</button>
          <button className="btn btn-primary" disabled={busy} onClick={submit}>{busy && <span className="spinner" />} Išsaugoti</button>
        </>
      }
    >
      {body}
      <ErrorBox text={err} />
    </Modal>
  );
}
