"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ic } from "@/components/ui";

export default function LoginView({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "ok">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state !== "idle") return;
    setError("");
    setState("loading");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) {
        setError(j.error || "Nepavyko prisijungti. Bandykite dar kartą.");
        setState("idle");
        return;
      }
      setState("ok");
      router.replace(next);
      router.refresh();
    } catch {
      setError("Nepavyko pasiekti serverio. Patikrinkite interneto ryšį.");
      setState("idle");
    }
  }

  return (
    <main className="login-bg relative min-h-screen overflow-hidden lg:grid lg:grid-cols-[1.15fr_1fr]">
      {/* animated light spots */}
      <div className="blob" style={{ width: 520, height: 520, background: "#7c3aed", top: "-12%", left: "-10%" }} />
      <div className="blob" style={{ width: 460, height: 460, background: "#ec4899", bottom: "-15%", left: "20%", animationDelay: "-5s" }} />
      <div className="blob" style={{ width: 380, height: 380, background: "#0ea5e9", top: "30%", right: "-8%", animationDelay: "-9s", opacity: 0.4 }} />

      {/* decorative composition */}
      <section className="relative hidden min-h-screen items-center justify-center lg:flex">
        <div className="relative h-[560px] w-[560px]">
          <svg viewBox="0 0 400 400" className="aperture absolute inset-0 h-full w-full opacity-90">
            <defs>
              <linearGradient id="ap" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#a78bfa" />
                <stop offset="0.5" stopColor="#f472b6" />
                <stop offset="1" stopColor="#38bdf8" />
              </linearGradient>
            </defs>
            {[190, 150, 110, 70].map((r, i) => (
              <circle key={r} cx="200" cy="200" r={r} fill="none" stroke="url(#ap)" strokeWidth={i === 0 ? 2 : 1} strokeDasharray={i % 2 ? "4 8" : "none"} opacity={0.7 - i * 0.1} />
            ))}
            {Array.from({ length: 8 }).map((_, i) => (
              <path key={i} d="M200 200 L200 10 A190 190 0 0 1 334 66 Z" fill="url(#ap)" opacity="0.06" transform={`rotate(${i * 45} 200 200)`} />
            ))}
            {Array.from({ length: 8 }).map((_, i) => (
              <line key={i} x1="200" y1="200" x2="200" y2="40" stroke="url(#ap)" strokeWidth="1" opacity="0.4" transform={`rotate(${i * 45 + 22} 200 200)`} />
            ))}
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <div className="grid h-28 w-28 place-items-center rounded-full text-6xl shadow-[0_0_80px_10px_rgba(167,139,250,0.55)]" style={{ background: "radial-gradient(circle at 30% 30%, #6d28d9, #1e1b4b)" }}>
              <span className="emo-bob">📸</span>
            </div>
          </div>
          {[
            { t: "SILK", c: "#ec4899", s: { top: "2%", left: "4%", ["--r" as string]: "-8deg" }, d: "0s" },
            { t: "LUSTRE", c: "#3b82f6", s: { top: "14%", right: "-4%", ["--r" as string]: "6deg" }, d: "-2s" },
            { t: "GLOSSY", c: "#10b981", s: { bottom: "6%", left: "8%", ["--r" as string]: "5deg" }, d: "-4s" },
          ].map((c) => (
            <div key={c.t} className="glass float-card absolute rounded-2xl px-5 py-3" style={{ ...c.s, animationDelay: c.d, boxShadow: `0 0 40px -8px ${c.c}` }}>
              <div className="text-[10px] uppercase tracking-[0.25em] text-white/50">Foto popierius</div>
              <div className="text-xl font-extrabold" style={{ color: c.c, textShadow: `0 0 18px ${c.c}` }}>{c.t}</div>
              <div className="mt-1 h-1.5 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${c.c}, transparent)` }} />
            </div>
          ))}
          <div className="glass float-card absolute bottom-[14%] right-[-2%] rounded-2xl px-4 py-3" style={{ animationDelay: "-1s", ["--r" as string]: "-4deg" }}>
            <div className="flex items-end gap-1.5">
              {[0.9, 0.55, 0.3].map((h, i) => (
                <div key={i} className="relative h-12 w-6 overflow-hidden rounded-md border border-white/20">
                  <div className="absolute bottom-0 w-full" style={{ height: `${h * 100}%`, background: ["#2563eb", "#ec4899", "#eab308"][i] }} />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="absolute bottom-10 left-12 max-w-md">
          <h2 className="shimmer-text text-4xl font-extrabold leading-tight">Kiekvienas lapas ir rulonas – po ranka.</h2>
          <p className="mt-2 text-white/55">Foto laboratorijos sandėlio sistema: likučiai, užsakymai ir QR kodai vienoje vietoje.</p>
        </div>
      </section>

      {/* form side */}
      <section className="relative z-10 flex min-h-screen items-center justify-center px-5 py-10 lg:justify-start lg:px-10">
        <div className="glass w-full max-w-md rounded-[2rem] p-7 shadow-[0_30px_80px_-20px_rgba(124,58,237,0.5)] sm:p-9 lg:-ml-6">
          <div className="mb-8 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl text-2xl shadow-[0_0_30px_rgba(167,139,250,0.6)]" style={{ background: "linear-gradient(135deg,#7c3aed,#ec4899)" }}>
              <span className="emo-bob">📸</span>
            </div>
            <div>
              <div className="text-xl font-extrabold tracking-tight">FotoLab</div>
              <div className="text-xs uppercase tracking-[0.3em] text-white/45">Sandėlio sistema</div>
            </div>
          </div>
          <h1 className="text-3xl font-extrabold">Sveiki sugrįžę 👋</h1>
          <p className="mb-6 mt-1 text-sm text-white/55">Prisijunkite, kad galėtumėte tvarkyti sandėlį.</p>

          <form onSubmit={submit} className="space-y-4" noValidate>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-white/50" htmlFor="email">El. paštas</label>
              <input id="email" type="email" autoComplete="username" autoFocus className="login-input" placeholder="vardas@imone.lt" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-white/50" htmlFor="password">Slaptažodis</label>
              <div className="relative">
                <input id="password" type={show ? "text" : "password"} autoComplete="current-password" className="login-input pr-12" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Slėpti slaptažodį" : "Rodyti slaptažodį"} className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white">
                  <Ic name={show ? "eyeOff" : "eye"} />
                </button>
              </div>
            </div>
            {error && (
              <div role="alert" className="modal-in flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-sm text-rose-200">
                <span>⚠️</span>
                <span>{error}</span>
              </div>
            )}
            {state === "ok" && (
              <div className="modal-in flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-sm text-emerald-200">✅ Prisijungta! Nukreipiama…</div>
            )}
            <button type="submit" disabled={state !== "idle"} className="btn btn-primary w-full !py-3.5 !text-base disabled:opacity-70">
              {state === "loading" ? (<><span className="spinner" /> Jungiamasi…</>) : state === "ok" ? "Prisijungta ✓" : "Prisijungti"}
            </button>
          </form>
          <p className="mt-6 text-center text-xs text-white/35">Paskyras kuria administratorius · Duomenys prieinami tik prisijungusiems</p>
        </div>
      </section>
    </main>
  );
}
