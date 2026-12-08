"use client";

import { useState } from "react";
import { useApp } from "@/components/store";
import { Emo, Field, Ic, Modal, Skeleton } from "@/components/ui";
import { DISPLAY_TYPES, SECTIONS, TRACKING_TYPES } from "@/lib/calc";
import type { Category, LabDay, UserLite } from "@/lib/types";

const TABS = [
  { k: "look", l: "🎨 Išvaizda" },
  { k: "users", l: "👥 Vartotojai" },
  { k: "stock", l: "📦 Sandėlis" },
  { k: "lab", l: "🔬 Laboratorija" },
] as const;
const THEMES = [
  { k: "violet", l: "Violetinė", g: "linear-gradient(135deg,#7c3aed,#3b82f6)" },
  { k: "ocean", l: "Vandenynas", g: "linear-gradient(135deg,#0284c7,#0d9488)" },
  { k: "emerald", l: "Smaragdas", g: "linear-gradient(135deg,#059669,#65a30d)" },
] as const;
const EMOJIS = [
  "😼", "🥷", "🧙", "🕶️", "🎃", "⚡", "🐺", "🦊", "🐻", "🦉", "🦖", "🐼", "🐨", "🐸", "🥑", "🍉", "🥸", "👑", "💩", "🤓", "😎", "🤪", "😈", "🎅", "😄", "😂", "🥲", "😍", "😏", "🫡", "👻", "💀", "🤠", "👩‍💻", "🐶", "🐱"
];
const ICONS = ["📜", "🧪", "📦", "🧻", "🎨", "☕", "📃", "🧩", "🟫", "📏", "🔩", "🖼️", "✨", "🖨️", "📸", "🧴", "✂️", "🏷️", "🎞️", "💡"];
const COLORS = ["#ec4899", "#3b82f6", "#10b981", "#f97316", "#8b5cf6", "#14b8a6", "#eab308", "#64748b", "#a16207", "#0ea5e9", "#d946ef", "#ef4444"];
const DAY_NAMES = ["Pirmadienis", "Antradienis", "Trečiadienis", "Ketvirtadienis", "Penktadienis", "Šeštadienis", "Sekmadienis"];

export default function SettingsPage() {
  const { snap } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]["k"]>("look");
  if (!snap) return <div className="space-y-4"><Skeleton className="h-12" /><Skeleton className="h-80" /></div>;
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-extrabold tracking-tight"><span className="hoverable"><Emo>⚙️</Emo></span> Nustatymai</h1>
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.k} onClick={() => setTab(t.k)} className={`btn ${tab === t.k ? "btn-primary" : "btn-ghost"}`}>{t.l}</button>
        ))}
      </div>
      {tab === "look" && <Look />}
      {tab === "users" && <Users />}
      {tab === "stock" && <Stock />}
      {tab === "lab" && <Lab />}
    </div>
  );
}

function AdminOnly() {
  return <div className="panel p-6 text-center text-muted">🔒 Šiuos nustatymus gali keisti tik administratorius.</div>;
}

/* ------------------------------ appearance ------------------------------ */
function Look() {
  const { prefs, savePrefs, me } = useApp();
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="panel space-y-5 p-5">
        <div>
          <div className="label">Spalvų tema</div>
          <div className="grid grid-cols-3 gap-3">
            {THEMES.map((t) => (
              <button key={t.k} onClick={() => savePrefs({ theme: t.k })} className={`hoverable rounded-2xl border-2 p-2 text-sm font-bold transition ${prefs.theme === t.k ? "border-[var(--accent)] shadow-lg" : "border-line"}`}>
                <div className="mb-2 h-14 rounded-xl" style={{ background: t.g }} />
                {t.l} {prefs.theme === t.k && "✓"}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Būsenų spalvos (kritinė – rausva, užsakyta – geltona, sėkmė – žalia, informacija – mėlyna) nesikeičia.</p>
        </div>
        <div>
          <div className="label">Režimas</div>
          <div className="grid grid-cols-3 gap-2">
            {([["light", "☀️ Dienos"], ["dark", "🌙 Nakties"], ["auto", "🕒 Automatinis"]] as const).map(([k, l]) => (
              <button key={k} className={`btn ${prefs.mode === k ? "btn-primary" : "btn-ghost"}`} onClick={() => savePrefs({ mode: k })}>{l}</button>
            ))}
          </div>
          {prefs.mode === "auto" && (
            <div className="modal-in mt-3 grid grid-cols-2 gap-3 rounded-2xl bg-surface2 p-3">
              <Field label="Tamsus nuo"><input type="time" className="input" value={prefs.darkFrom} onChange={(e) => e.target.value && savePrefs({ darkFrom: e.target.value })} /></Field>
              <Field label="Šviesus nuo"><input type="time" className="input" value={prefs.darkTo} onChange={(e) => e.target.value && savePrefs({ darkTo: e.target.value })} /></Field>
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-line p-4">
          <button
            type="button"
            role="switch"
            aria-checked={!!prefs.performanceMode}
            onClick={() => savePrefs({ performanceMode: !prefs.performanceMode })}
            className="flex w-full items-center justify-between gap-4 text-left"
          >
            <span className="min-w-0">
              <span className="block font-bold">⚡ Našumo režimas</span>
              <span className="mt-1 block text-sm text-muted">Stiprus režimas senesniems kompiuteriams. Išjungia animacijas, šešėlius, blur, filtrus ir dalį gradientų.</span>
              <span className="mt-1 block text-xs text-muted">{prefs.performanceMode ? "Įjungtas: paliktos funkcijos ir būsenų spalvos, pašalinti dauguma vizualinių efektų." : "Išjungtas: rodomi visi įprasti vizualiniai efektai."}</span>
            </span>
            <span className={`relative h-8 w-14 shrink-0 rounded-full p-1 transition-colors ${prefs.performanceMode ? "bg-emerald-600" : "bg-surface2 border border-line"}`}>
              <span className={`block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${prefs.performanceMode ? "translate-x-6" : "translate-x-0"}`} />
            </span>
          </button>
        </div>
        <p className="text-xs text-muted">Išvaizda saugoma jūsų paskyroje ir šiame įrenginyje – kiti darbuotojai turi savo nustatymus.</p>
      </div>
      <div className="panel p-5">
        <div className="label">Avataras</div>
        <div className="flex flex-wrap gap-2">
          {EMOJIS.map((e) => (
            <button key={e} onClick={() => savePrefs({}, e)} className={`hoverable grid h-12 w-12 place-items-center rounded-2xl border-2 text-2xl ${me.emoji === e ? "border-[var(--accent)] bg-soft" : "border-line"}`}><Emo>{e}</Emo></button>
          ))}
        </div>
        <div className="mt-5 rounded-2xl p-4 text-white" style={{ background: "linear-gradient(135deg,var(--accent),var(--accent2))" }}>
          <div className="text-sm opacity-80">Peržiūra</div>
          <div className="text-xl font-extrabold">{me.emoji} {me.name}</div>
          <div className="mt-2 flex gap-2"><span className="badge bg-white/20 text-white">Aktyvi sritis</span><span className="badge bg-white/20 text-white">Mygtukai</span></div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ users ------------------------------ */
function Users() {
  const { snap, isAdmin, me, call, toast, openModal } = useApp();
  const [edit, setEdit] = useState<Partial<UserLite & { password: string }> | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (!snap) return null;
  if (!isAdmin) return <AdminOnly />;
  async function save() {
    if (!edit) return;
    setBusy(true);
    const r = await call("userSave", { ...edit });
    setBusy(false);
    if (!r.ok) return setErr(r.error || "Nepavyko");
    toast("Darbuotojas išsaugotas");
    setEdit(null);
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
      <div className="panel p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Darbuotojų paskyros</h2>
          <button className="btn btn-primary btn-sm" onClick={() => { setErr(""); setEdit({ role: "worker", active: true, emoji: "🙂", password: "" }); }}><Ic name="plus" size={14} /> Naujas</button>
        </div>
        <div className="divide-y divide-line">
          {snap.users.map((u) => (
            <div key={u.id} className={`flex flex-wrap items-center gap-3 py-2.5 ${u.active ? "" : "opacity-50"}`}>
              <span className="grid h-10 w-10 place-items-center rounded-full bg-soft text-xl">{u.emoji}</span>
              <div className="min-w-0 flex-1">
                <div className="font-bold">{u.name} {u.id === me.id && <span className="text-xs text-muted">(jūs)</span>}</div>
                <div className="truncate text-xs text-muted">{u.email}</div>
              </div>
              <span className={`badge ${u.role === "admin" ? "b-info" : "b-gray"}`}>{u.role === "admin" ? "Administratorius" : "Darbuotojas"}</span>
              {!u.active && <span className="badge b-crit">išjungta</span>}
              <button className="icon-btn" aria-label="Redaguoti" onClick={() => { setErr(""); setEdit({ ...u, password: "" }); }}><Ic name="edit" size={16} /></button>
              {u.id !== me.id && (
                <button
                  className="icon-btn danger"
                  aria-label="Šalinti"
                  onClick={() =>
                    openModal({
                      type: "confirm",
                      title: "Ištrinti darbuotoją?",
                      text: `${u.name} paskyra bus ištrinta. Užsakymų istorijoje vardas nebebus rodomas.`,
                      confirmLabel: "Ištrinti",
                      danger: true,
                      onConfirm: async () => { const r = await call("userDelete", { id: u.id }); r.ok ? toast("Paskyra ištrinta", "info") : toast(r.error || "Nepavyko", "err"); },
                    })
                  }
                >
                  <Ic name="trash" size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="panel p-4 text-sm">
        <h2 className="mb-2 text-lg font-extrabold">Rolių teisės</h2>
        <table className="w-full text-left">
          <thead><tr className="text-xs uppercase text-muted"><th className="py-1">Veiksmas</th><th>Admin.</th><th>Darb.</th></tr></thead>
          <tbody className="divide-y divide-line">
            {[["Peržiūrėti prekes", 1, 1], ["Koreguoti likučius", 1, 1], ["Užsakymai ir gavimas", 1, 1], ["Atraižų valdymas", 1, 1], ["Kurti / redaguoti / šalinti prekes", 1, 0], ["Kategorijos ir QR nustatymai", 1, 0], ["Darbuotojai ir nustatymai", 1, 0]].map(([a, x, y]) => (
              <tr key={String(a)}><td className="py-1.5">{a}</td><td>{x ? "✅" : "—"}</td><td>{y ? "✅" : "—"}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <Modal
          title={edit.id ? "Redaguoti darbuotoją" : "Naujas darbuotojas"}
          onClose={() => setEdit(null)}
          footer={<><button className="btn btn-ghost" onClick={() => setEdit(null)}>Atšaukti</button><button className="btn btn-primary" disabled={busy} onClick={save}>{busy && <span className="spinner" />} Išsaugoti</button></>}
        >
          <div className="space-y-3">
            <Field label="Vardas"><input className="input" autoFocus value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="El. paštas"><input className="input" type="email" value={edit.email ?? ""} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
            <Field label={edit.id ? "Naujas slaptažodis (neprivaloma)" : "Slaptažodis (bent 8 simboliai)"}><input className="input" type="text" autoComplete="off" value={edit.password ?? ""} onChange={(e) => setEdit({ ...edit, password: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Rolė">
                <select className="input" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as "admin" | "worker" })}>
                  <option value="worker">Darbuotojas</option>
                  <option value="admin">Administratorius</option>
                </select>
              </Field>
              <Field label="Būsena">
                <select className="input" value={edit.active ? "1" : "0"} onChange={(e) => setEdit({ ...edit, active: e.target.value === "1" })}>
                  <option value="1">Aktyvi</option>
                  <option value="0">Išjungta</option>
                </select>
              </Field>
            </div>
            <Field label="Avataras">
              <div className="flex flex-wrap gap-1.5">
                {EMOJIS.map((e) => <button key={e} type="button" onClick={() => setEdit({ ...edit, emoji: e })} className={`grid h-10 w-10 place-items-center rounded-xl border-2 text-xl ${edit.emoji === e ? "border-[var(--accent)] bg-soft" : "border-line"}`}>{e}</button>)}
              </div>
            </Field>
            {err && <div role="alert" className="b-crit rounded-xl border px-3 py-2 text-sm font-medium">⚠️ {err}</div>}
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ------------------------------ warehouse ------------------------------ */
type CatForm = Partial<Category>;
function Stock() {
  const { snap, isAdmin, call, toast, openModal } = useApp();
  const [edit, setEdit] = useState<CatForm | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [unit, setUnit] = useState("");
  if (!snap) return null;
  if (!isAdmin) return <AdminOnly />;
  const units = snap.settings.units;
  const saveUnits = async (u: string[]) => { const r = await call("settingsSave", { key: "units", value: u }); r.ok ? toast("Vienetai išsaugoti") : toast(r.error || "Nepavyko", "err"); };
  async function save() {
    if (!edit) return;
    setBusy(true);
    const r = await call("categorySave", { ...edit });
    setBusy(false);
    if (!r.ok) return setErr(r.error || "Nepavyko");
    toast("Kategorija išsaugota");
    setEdit(null);
  }
  const blank = (section: string): CatForm => ({ name: "", icon: "📦", color: "#7c3aed", section, displayType: "standard", trackingType: "whole", defaultUnit: "vnt.", defaultMin: 0 });
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-4">
        {SECTIONS.map((s) => {
          const cats = snap.categories.filter((c) => c.section === s.key);
          return (
            <div key={s.key} className="panel p-4">
              <div className="mb-2 flex items-center gap-2">
                <span className="text-xl"><Emo>{s.emoji}</Emo></span>
                <h3 className="flex-1 font-extrabold">{s.label}</h3>
                <button className="btn btn-soft btn-sm" onClick={() => { setErr(""); setEdit(blank(s.key)); }}><Ic name="plus" size={14} /> Kategorija</button>
              </div>
              {cats.length === 0 && <p className="text-sm text-muted">Kategorijų nėra.</p>}
              <div className="grid gap-1.5">
                {cats.map((c, i) => (
                  <div key={c.id} className="subrow">
                    <span className="grid h-8 w-8 place-items-center rounded-lg text-lg" style={{ background: `color-mix(in oklab, ${c.color} 22%, transparent)` }}>{c.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold">{c.name} {c.locked && <span title="Fiksuota">🔒</span>}</div>
                      <div className="text-[11px] text-muted">{DISPLAY_TYPES[c.displayType]} · {TRACKING_TYPES[c.trackingType].split(" (")[0]} · {c.defaultUnit}</div>
                    </div>
                    {!c.locked && (
                      <>
                        <button className="icon-btn" disabled={i === 0} aria-label="Aukštyn" onClick={() => call("categoryMove", { id: c.id, dir: -1 })}><Ic name="up" size={16} /></button>
                        <button className="icon-btn" disabled={i === cats.length - 1} aria-label="Žemyn" onClick={() => call("categoryMove", { id: c.id, dir: 1 })}><Ic name="down" size={16} /></button>
                        <button className="icon-btn" aria-label="Redaguoti" onClick={() => { setErr(""); setEdit({ ...c }); }}><Ic name="edit" size={16} /></button>
                        <button
                          className="icon-btn danger"
                          aria-label="Šalinti"
                          onClick={() => {
                            const n = snap.items.filter((x) => x.categoryId === c.id).length;
                            openModal({
                              type: "confirm",
                              title: "Ištrinti kategoriją?",
                              text: n ? `Kategorijoje yra ${n} įrašų – jie bus ištrinti kartu su kategorija.` : "Kategorija bus ištrinta.",
                              confirmLabel: "Ištrinti",
                              danger: true,
                              onConfirm: async () => { const r = await call("categoryDelete", { id: c.id }); r.ok ? toast("Kategorija ištrinta", "info") : toast(r.error || "Nepavyko", "err"); },
                            });
                          }}
                        >
                          <Ic name="trash" size={16} />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="space-y-4">
        <div className="panel p-4">
          <h3 className="mb-2 font-extrabold">Numatyti matavimo vienetai</h3>
          <div className="flex flex-wrap gap-2">
            {units.map((u) => (
              <span key={u} className="badge b-info !text-sm">{u}
                <button className="ml-1 opacity-70 hover:opacity-100" aria-label={`Šalinti ${u}`} onClick={() => units.length > 1 && saveUnits(units.filter((x) => x !== u))}>×</button>
              </span>
            ))}
          </div>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = unit.trim(); if (v && !units.includes(v)) saveUnits([...units, v]); setUnit(""); }}>
            <input className="input" placeholder="Naujas vienetas" value={unit} maxLength={12} onChange={(e) => setUnit(e.target.value)} />
            <button className="btn btn-primary">Pridėti</button>
          </form>
        </div>
        <div className="panel p-4 text-sm">
          <h3 className="mb-2 font-extrabold">Prekių atvaizdavimo tipai</h3>
          <ul className="space-y-1 text-muted">
            {Object.entries(DISPLAY_TYPES).map(([k, v]) => <li key={k}>• <b className="text-fg">{v}</b></li>)}
          </ul>
          <p className="mt-2 text-xs text-muted">Atvaizdavimo tipas (kaip rodoma) ir matavimo vienetas (kuo skaičiuojama) – atskiri nustatymai. Minimalų rezervą nustatysite kiekvienai prekei; numatytąjį galite nurodyti kategorijoje.</p>
        </div>
      </div>

      {edit && (
        <Modal
          title={edit.id ? "Redaguoti kategoriją" : "Nauja kategorija"}
          wide
          onClose={() => setEdit(null)}
          footer={<><button className="btn btn-ghost" onClick={() => setEdit(null)}>Atšaukti</button><button className="btn btn-primary" disabled={busy} onClick={save}>{busy && <span className="spinner" />} Išsaugoti</button></>}
        >
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Pavadinimas"><input className="input" autoFocus value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <Field label="Pagrindinė skiltis">
                <select className="input" value={edit.section} onChange={(e) => setEdit({ ...edit, section: e.target.value })}>
                  {SECTIONS.map((s) => <option key={s.key} value={s.key}>{s.emoji} {s.label}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Ikona">
              <div className="flex flex-wrap gap-1.5">
                {ICONS.map((i) => <button key={i} type="button" onClick={() => setEdit({ ...edit, icon: i })} className={`grid h-10 w-10 place-items-center rounded-xl border-2 text-xl ${edit.icon === i ? "border-[var(--accent)] bg-soft" : "border-line"}`}>{i}</button>)}
              </div>
            </Field>
            <Field label="Spalva">
              <div className="flex flex-wrap items-center gap-2">
                {COLORS.map((c) => <button key={c} type="button" aria-label={c} onClick={() => setEdit({ ...edit, color: c })} className={`h-8 w-8 rounded-full border-2 ${edit.color === c ? "border-fg scale-110" : "border-transparent"}`} style={{ background: c }} />)}
                <input type="color" value={edit.color ?? "#7c3aed"} onChange={(e) => setEdit({ ...edit, color: e.target.value })} className="h-8 w-10 cursor-pointer rounded" />
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Prekių atvaizdavimo tipas">
                <select className="input" value={edit.displayType} onChange={(e) => setEdit({ ...edit, displayType: e.target.value })}>
                  {Object.entries(DISPLAY_TYPES).filter(([k]) => k !== "photo_paper").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Likučių apskaitos tipas">
                <select className="input" value={edit.trackingType} onChange={(e) => setEdit({ ...edit, trackingType: e.target.value })}>
                  {Object.entries(TRACKING_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Numatytas matavimo vienetas">
                <select className="input" value={edit.defaultUnit} onChange={(e) => setEdit({ ...edit, defaultUnit: e.target.value })}>
                  {Array.from(new Set([...units, edit.defaultUnit ?? "vnt."])).map((u) => <option key={u}>{u}</option>)}
                </select>
              </Field>
              <Field label="Numatytas min. rezervas"><input className="input" inputMode="decimal" value={String(edit.defaultMin ?? 0)} onChange={(e) => setEdit({ ...edit, defaultMin: e.target.value as unknown as number })} /></Field>
            </div>
            {err && <div role="alert" className="b-crit rounded-xl border px-3 py-2 text-sm font-medium">⚠️ {err}</div>}
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ------------------------------ lab hours ------------------------------ */
function Lab() {
  const { snap, isAdmin, call, toast } = useApp();
  const [hours, setHours] = useState<LabDay[] | null>(null);
  const [busy, setBusy] = useState(false);
  if (!snap) return null;
  const h = hours ?? snap.settings.labHours;
  const upd = (i: number, p: Partial<LabDay>) => setHours(h.map((d, k) => (k === i ? { ...d, ...p } : d)));
  async function save() {
    setBusy(true);
    const r = await call("settingsSave", { key: "labHours", value: h });
    setBusy(false);
    if (r.ok) { toast("Darbo laikas išsaugotas"); setHours(null); } else toast(r.error || "Nepavyko", "err");
  }
  return (
    <div className="panel max-w-2xl p-5">
      <h2 className="mb-1 text-lg font-extrabold">🕘 Laboratorijos darbo laikas</h2>
      <p className="mb-3 text-sm text-muted">Rodomas apžvalgos puslapyje su animuota emoji.</p>
      <div className="space-y-2">
        {h.map((d, i) => (
          <div key={i} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface2 px-3 py-2">
            <div className="w-32 font-semibold">{DAY_NAMES[i]}</div>
            <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" disabled={!isAdmin} className="accent-[var(--accent)]" checked={d.closed} onChange={(e) => upd(i, { closed: e.target.checked })} /> Nedirbame</label>
            {!d.closed && (
              <div className="flex items-center gap-2">
                <input type="time" disabled={!isAdmin} className="input !w-auto" value={d.open} onChange={(e) => e.target.value && upd(i, { open: e.target.value })} />
                <span>–</span>
                <input type="time" disabled={!isAdmin} className="input !w-auto" value={d.close} onChange={(e) => e.target.value && upd(i, { close: e.target.value })} />
              </div>
            )}
          </div>
        ))}
      </div>
      {isAdmin ? <button className="btn btn-primary mt-4" disabled={busy || !hours} onClick={save}>{busy && <span className="spinner" />} Išsaugoti</button> : <p className="mt-3 text-xs text-muted">Keisti gali tik administratorius.</p>}
    </div>
  );
}
