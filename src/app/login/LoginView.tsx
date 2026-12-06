"use client";

import { useCallback, useEffect, useRef, useState, useId, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { Ic } from "@/components/ui";

function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export type AnimalId = "panda" | "fox" | "cat";
export type Focus = "none" | "user" | "pass";
export type Mood = "neutral" | "sad" | "cheer";

export const ANIMALS: { id: AnimalId; emoji: string; label: string }[] = [
  { id: "panda", emoji: "🐼", label: "Panda" },
  { id: "fox", emoji: "🦊", label: "Lapė" },
  { id: "cat", emoji: "🐱", label: "Katinas" },
];

interface Palette {
  face: string;
  ear: string;
  earInner: string;
  patch: string | null;
  muzzle: string;
  nose: string;
  line: string;
  iris: string;
  paw: string;
  pawStroke: string;
  toes: string;
  cheek: string;
  pointedEars: boolean;
}

const PALETTES: Record<AnimalId, Palette> = {
  panda: {
    face: "#fafafa",
    ear: "#1c1b22",
    earInner: "#1c1b22",
    patch: "#1c1b22",
    muzzle: "#fafafa",
    nose: "#1c1b22",
    line: "#1c1b22",
    iris: "#1c1b22",
    paw: "#23222b",
    pawStroke: "rgba(255,255,255,0.2)",
    toes: "#4a4958",
    cheek: "#fda4af",
    pointedEars: false,
  },
  fox: {
    face: "#fb923c",
    ear: "#f97316",
    earInner: "#fff1e0",
    patch: null,
    muzzle: "#fff7ed",
    nose: "#2a1208",
    line: "#5a2410",
    iris: "#3b1d0e",
    paw: "#3a1a0b",
    pawStroke: "rgba(0,0,0,0.3)",
    toes: "#7c3a1a",
    cheek: "#fb7185",
    pointedEars: true,
  },
  cat: {
    face: "#cbd5e1",
    ear: "#b4c0d0",
    earInner: "#fbcfe8",
    patch: null,
    muzzle: "#f1f5f9",
    nose: "#f472b6",
    line: "#475569",
    iris: "#0f766e",
    paw: "#d3dbe6",
    pawStroke: "rgba(71,85,105,0.5)",
    toes: "#f9a8d4",
    cheek: "#fda4af",
    pointedEars: true,
  },
};

const L = 68; // left eye x
const R = 132; // right eye x
const EY = 106; // eye y
const MOUTH_OPEN = "M 85 132 Q 100 140 115 132 Q 112 160 100 162 Q 88 160 85 132 Z";

interface PawPose {
  x: number;
  y: number;
  r: number;
}

function Eye({
  cx,
  px,
  py,
  closed,
  arcColor,
  iris,
}: {
  cx: number;
  px: number;
  py: number;
  closed: boolean;
  arcColor: string;
  iris: string;
}) {
  return (
    <g>
      <g style={{ opacity: closed ? 0 : 1, transition: "opacity .15s" }}>
        <g className="mascot-blink">
          <circle cx={cx} cy={EY} r="11" fill="#fff" />
          <g
            style={{
              transform: `translate(${px}px, ${py}px)`,
              transition: "transform .22s ease-out",
            }}
          >
            <circle cx={cx} cy={EY} r="6.3" fill={iris} />
            <circle cx={cx + 2.2} cy={EY - 2.4} r="2.1" fill="#fff" />
          </g>
        </g>
      </g>
      <path
        d={`M ${cx - 9} ${EY + 4} Q ${cx} ${EY - 9} ${cx + 9} ${EY + 4}`}
        fill="none"
        stroke={arcColor}
        strokeWidth="4"
        strokeLinecap="round"
        style={{ opacity: closed ? 1 : 0, transition: "opacity .15s" }}
      />
    </g>
  );
}

function Paw({ cx, pose, p }: { cx: number; pose: PawPose; p: Palette }) {
  return (
    <g
      style={{
        transform: `translate(${pose.x}px, ${pose.y}px) rotate(${pose.r}deg)`,
        transformBox: "fill-box",
        transformOrigin: "center",
        transition: "transform .55s cubic-bezier(.34,1.45,.64,1)",
      }}
    >
      <ellipse cx={cx} cy={EY} rx="21" ry="26" fill={p.paw} stroke={p.pawStroke} strokeWidth="1.5" />
      <path
        d={`M ${cx - 9} ${EY - 14} v7 M ${cx} ${EY - 17} v9 M ${cx + 9} ${EY - 14} v7`}
        stroke={p.toes}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </g>
  );
}

interface Spark {
  id: number;
  emoji: string;
  x: number;
  r: number;
}

interface MascotProps {
  animal: AnimalId;
  focus: Focus;
  textLength: number;
  showPassword: boolean;
  mood: Mood;
  pulse: number;
}

export function Mascot({ animal, focus, textLength, showPassword, mood, pulse }: MascotProps) {
  const p = PALETTES[animal];
  const mascotId = useId().replace(/:/g, "");
  const animalEmoji = ANIMALS.find((a) => a.id === animal)?.emoji ?? "🐼";

  const frameRef = useRef<HTMLDivElement>(null);
  const bounceRef = useRef<HTMLDivElement>(null);
  const sparkId = useRef(0);
  const prevAnimal = useRef(animal);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const [sparks, setSparks] = useState<Spark[]>([]);

  const addSparks = useCallback(
    (count: number) => {
      const pool = [animalEmoji, "✨", "📸", "🎞️", "💛", "⭐"];
      const created: Spark[] = Array.from({ length: count }, () => ({
        id: ++sparkId.current,
        emoji: pool[Math.floor(Math.random() * pool.length)],
        x: Math.round((Math.random() - 0.5) * 150),
        r: Math.round((Math.random() - 0.5) * 60),
      }));
      setSparks((s) => [...s, ...created].slice(-14));
      window.setTimeout(() => {
        setSparks((s) => s.filter((x) => !created.some((c) => c.id === x.id)));
      }, 1500);
    },
    [animalEmoji],
  );

  const bounce = useCallback(() => {
    bounceRef.current?.animate(
      [
        { transform: "scale(1,1) translateY(0)" },
        { transform: "scale(1.07,.93) translateY(2px)", offset: 0.25 },
        { transform: "scale(.96,1.05) translateY(-8px)", offset: 0.6 },
        { transform: "scale(1,1) translateY(0)" },
      ],
      { duration: 380, easing: "ease-out" },
    );
  }, []);

  // Pelės sekimas – akys seka žymeklį, kai nieko nerašoma
  useEffect(() => {
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = frameRef.current?.getBoundingClientRect();
        if (!r) return;
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        const m = Math.min(1, dist / 260);
        setMouse({ x: (dx / dist) * m, y: (dy / dist) * m });
      });
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Kiekvienas įvestas simbolis – šūktelėjimas ir emoji
  useEffect(() => {
    if (pulse === 0) return;
    bounce();
    addSparks(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pulse]);

  // Pakeitus gyvūną
  useEffect(() => {
    if (prevAnimal.current === animal) return;
    prevAnimal.current = animal;
    bounce();
    addSparks(5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animal]);

  // Sėkmingas prisijungimas
  useEffect(() => {
    if (mood === "cheer") addSparks(12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mood]);

  const sad = mood === "sad";
  const cheer = mood === "cheer";
  const hiding = !sad && !cheer && focus === "pass" && !showPassword;
  const peeking = !sad && !cheer && focus === "pass" && showPassword;
  const typing = !sad && !cheer && focus === "user";
  const happy = cheer || (typing && textLength > 0);
  const progress = Math.min(textLength, 24) / 24;

  let px = 0;
  let py = 0;
  let tilt = 0;
  let hx = 0;
  let hy = 0;
  if (hiding) {
    hy = 7;
  } else if (typing) {
    px = (-0.6 + 1.6 * progress) * 4.2;
    py = 3.4;
    tilt = (-0.5 + 1.2 * progress) * 5;
    hy = 3;
  } else if (peeking || sad) {
    py = 3.5;
    hy = 2;
  } else if (!cheer) {
    px = mouse.x * 4.2;
    py = mouse.y * 3.6;
    tilt = mouse.x * 3;
    hx = mouse.x * 3;
    hy = mouse.y * 2;
  }

  const leftPaw: PawPose = cheer
    ? { x: -42, y: 36, r: -28 }
    : hiding
      ? { x: 0, y: 0, r: 10 }
      : peeking
        ? { x: 0, y: 48, r: -6 }
        : { x: 0, y: 94, r: 0 };
  const rightPaw: PawPose = cheer
    ? { x: 42, y: 36, r: 28 }
    : hiding || peeking
      ? { x: 0, y: 0, r: -10 }
      : { x: 0, y: 94, r: 0 };

  const mouth: "open" | "smile" | "sad" = happy ? "open" : sad ? "sad" : "smile";
  const cheekOpacity = happy ? 0.95 : hiding ? 0.65 : typing ? 0.6 : 0.35;
  const arcColor = p.patch ? "#fff" : p.line;

  const headStyle: CSSProperties = {
    transform: `translate(${hx}px, ${hy}px) rotate(${tilt}deg)`,
    transformOrigin: "100px 175px",
    transition: "transform .4s cubic-bezier(.22,1,.36,1)",
  };

  return (
    <div className="relative h-36 w-36">
      <div ref={bounceRef} className="h-full w-full will-change-transform">
        <div className={cn("relative h-full w-full", sad ? "anim-shake" : cheer ? "anim-jump" : "anim-bob")}>
          <div
            ref={frameRef}
            className={cn(
              "h-full w-full overflow-hidden rounded-full border border-white/15 bg-[radial-gradient(circle_at_50%_30%,#43305a_0%,#1b1424_72%)] transition-shadow duration-500",
              happy
                ? "shadow-[0_0_70px_-4px_rgba(251,191,36,0.7)]"
                : "shadow-[0_0_45px_-10px_rgba(251,191,36,0.3)]",
            )}
          >
            <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden="true">
              <defs>
                <clipPath id={`${mascotId}-head`}>
                  <ellipse cx="100" cy="110" rx="72" ry="62" />
                </clipPath>
                <clipPath id={`${mascotId}-mouth`}>
                  <path d={MOUTH_OPEN} />
                </clipPath>
                <radialGradient id={`${mascotId}-shade`} cx="35%" cy="25%" r="85%">
                  <stop offset="0%" stopColor="#fff" stopOpacity="0.32" />
                  <stop offset="55%" stopColor="#fff" stopOpacity="0" />
                  <stop offset="100%" stopColor="#000" stopOpacity="0.14" />
                </radialGradient>
              </defs>

              <g style={headStyle}>
                {/* Ausys */}
                {p.pointedEars ? (
                  <g strokeLinejoin="round" strokeWidth="10">
                    <path d="M 34 92 L 40 24 L 92 58 Z" fill={p.ear} stroke={p.ear} />
                    <path d="M 166 92 L 160 24 L 108 58 Z" fill={p.ear} stroke={p.ear} />
                    <path d="M 47 84 L 47 46 L 80 63 Z" fill={p.earInner} stroke={p.earInner} strokeWidth="6" />
                    <path d="M 153 84 L 153 46 L 120 63 Z" fill={p.earInner} stroke={p.earInner} strokeWidth="6" />
                  </g>
                ) : (
                  <g fill={p.ear}>
                    <circle cx="46" cy="54" r="25" />
                    <circle cx="154" cy="54" r="25" />
                  </g>
                )}

                {/* Galva */}
                <ellipse cx="100" cy="110" rx="72" ry="62" fill={p.face} />

                {animal === "fox" && (
                  <g clipPath={`url(#${mascotId}-head)`}>
                    <path
                      d="M 28 120 Q 64 134 100 118 Q 136 134 172 120 L 172 180 L 28 180 Z"
                      fill={p.muzzle}
                    />
                  </g>
                )}

                {animal === "cat" && (
                  <>
                    <g stroke="#94a3b8" strokeWidth="4" strokeLinecap="round">
                      <path d="M 100 52 v 14" />
                      <path d="M 87 54 l 3 12" />
                      <path d="M 113 54 l -3 12" />
                    </g>
                    <circle cx="88" cy="135" r="14" fill={p.muzzle} />
                    <circle cx="112" cy="135" r="14" fill={p.muzzle} />
                  </>
                )}

                <ellipse cx="100" cy="110" rx="72" ry="62" fill={`url(#${mascotId}-shade)`} />

                {/* Panda akių dėmės */}
                {p.patch && (
                  <g fill={p.patch}>
                    <ellipse cx={L - 4} cy={EY + 2} rx="17" ry="22" transform={`rotate(26 ${L - 4} ${EY + 2})`} />
                    <ellipse cx={R + 4} cy={EY + 2} rx="17" ry="22" transform={`rotate(-26 ${R + 4} ${EY + 2})`} />
                  </g>
                )}

                {/* Skruostai */}
                <g
                  fill={p.cheek}
                  style={{ opacity: cheekOpacity, transition: "opacity .3s" }}
                >
                  <ellipse cx="46" cy="130" rx="10" ry="6.5" />
                  <ellipse cx="154" cy="130" rx="10" ry="6.5" />
                </g>

                {/* Akys */}
                <Eye cx={L} px={px} py={py} closed={cheer} arcColor={arcColor} iris={p.iris} />
                <Eye cx={R} px={px} py={py} closed={cheer} arcColor={arcColor} iris={p.iris} />

                {/* Nosis */}
                <path
                  d="M 91 118 Q 100 113 109 118 Q 106 127 100 128.5 Q 94 127 91 118 Z"
                  fill={p.nose}
                />

                {/* Šypsena */}
                <g
                  fill="none"
                  stroke={p.line}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ opacity: mouth === "smile" ? 1 : 0, transition: "opacity .2s" }}
                >
                  <path d="M 100 128 L 100 133" />
                  <path d="M 88 134 Q 94 142 100 133 Q 106 142 112 134" />
                </g>

                {/* Plati šypsena */}
                <g
                  style={{
                    opacity: mouth === "open" ? 1 : 0,
                    transform: mouth === "open" ? "scale(1)" : "scale(.5)",
                    transformBox: "fill-box",
                    transformOrigin: "50% 0%",
                    transition: "opacity .2s, transform .35s cubic-bezier(.34,1.56,.64,1)",
                  }}
                >
                  <path d={MOUTH_OPEN} fill="#4a1d2b" />
                  <g clipPath={`url(#${mascotId}-mouth)`}>
                    <ellipse cx="100" cy="160" rx="9" ry="7" fill="#fb7185" />
                  </g>
                </g>

                {/* Liūdna burna */}
                <g
                  fill="none"
                  stroke={p.line}
                  strokeWidth="3"
                  strokeLinecap="round"
                  style={{ opacity: mouth === "sad" ? 1 : 0, transition: "opacity .2s" }}
                >
                  <path d="M 89 142 Q 100 131 111 142" />
                </g>
              </g>

              {/* Letenos */}
              <Paw cx={L} pose={leftPaw} p={p} />
              <Paw cx={R} pose={rightPaw} p={p} />
            </svg>
          </div>

          <span
            className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-[#17131c] text-base shadow-lg"
            aria-hidden="true"
          >
            📷
          </span>
        </div>
      </div>

      {sparks.map((s) => (
        <span
          key={s.id}
          className="anim-particle pointer-events-none absolute left-1/2 top-3 -ml-3 select-none text-xl"
          style={{ "--x": `${s.x}px`, "--r": `${s.r}deg` } as CSSProperties}
          aria-hidden="true"
        >
          {s.emoji}
        </span>
      ))}
    </div>
  );
}


function getGreetingName(value: string) {
  const first = value.trim().split(/[\s._@-]+/)[0] ?? "";
  if (!first) return "";
  return (first.charAt(0).toUpperCase() + first.slice(1)).slice(0, 14);
}

export default function LoginView({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "ok">("idle");
  const [error, setError] = useState("");
  const [animal, setAnimal] = useState<AnimalId>("panda");
  const [focus, setFocus] = useState<Focus>("none");
  const [pulse, setPulse] = useState(0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (state !== "idle") return;
    setError("");
    setFocus("none");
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
      <style jsx global>{`
        .login-bg {
          background:
            radial-gradient(ellipse at 18% 18%, rgba(124,58,237,.22), transparent 42%),
            radial-gradient(ellipse at 82% 76%, rgba(236,72,153,.17), transparent 40%),
            linear-gradient(135deg, #090914 0%, #111025 48%, #090b18 100%);
          isolation: isolate;
        }
        .login-bg::before {
          content: "";
          position: absolute;
          inset: -25%;
          z-index: -1;
          pointer-events: none;
          background:
            radial-gradient(circle at 25% 35%, rgba(124,58,237,.19), transparent 24%),
            radial-gradient(circle at 72% 62%, rgba(236,72,153,.14), transparent 25%),
            radial-gradient(circle at 55% 18%, rgba(14,165,233,.10), transparent 22%);
          filter: blur(35px);
          animation: login-atmosphere 20s ease-in-out infinite alternate;
        }
        .login-bg::after {
          content: "";
          position: absolute;
          inset: 0;
          z-index: -1;
          pointer-events: none;
          opacity: .18;
          background-image: linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px);
          background-size: 54px 54px;
          mask-image: radial-gradient(ellipse at center, black, transparent 78%);
        }
        .login-orbit {
          position: absolute;
          width: min(58vw, 760px);
          aspect-ratio: 1;
          border: 1px solid rgba(167,139,250,.10);
          border-radius: 50%;
          pointer-events: none;
          animation: login-orbit-drift 70s linear infinite;
        }
        .login-orbit::before, .login-orbit::after {
          content: "";
          position: absolute;
          inset: 9%;
          border: 1px solid rgba(244,114,182,.09);
          border-radius: 50%;
        }
        .login-orbit::after { inset: 20%; border-color: rgba(56,189,248,.08); }
        @keyframes login-atmosphere {
          from { transform: translate3d(-2%, -1%, 0) scale(.96) rotate(0deg); }
          to { transform: translate3d(2%, 2%, 0) scale(1.06) rotate(8deg); }
        }
        @keyframes login-orbit-drift { to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) {
          .login-bg::before, .login-orbit { animation: none !important; }
        }
      `}</style>
      <div className="login-orbit left-[-18%] top-[8%]" aria-hidden="true" />
      <div className="login-orbit right-[-22%] bottom-[-18%]" aria-hidden="true" />

      <style jsx global>{`
        @keyframes login-mascot-bob {
          0%, 100% { transform: translateY(0) rotate(-1deg); }
          50% { transform: translateY(-4px) rotate(1deg); }
        }
        .anim-bob { animation: login-mascot-bob 3s ease-in-out infinite; }
        .anim-jump { animation: login-mascot-jump .55s ease-out; }
        .anim-shake { animation: login-mascot-shake .35s ease-in-out; }
        .anim-particle { animation: login-mascot-particle 1.5s ease-out forwards; }
        .login-mascot-bubble { animation: login-mascot-pop .22s ease-out both; }
        @keyframes login-mascot-pop {
          from { opacity: 0; transform: translateY(5px) scale(.94); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes login-mascot-jump {
          0%, 100% { transform: translateY(0); }
          35% { transform: translateY(-13px); }
          65% { transform: translateY(2px); }
        }
        @keyframes login-mascot-shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-4px); }
          75% { transform: translateX(4px); }
        }
        @keyframes login-mascot-particle {
          from { opacity: 0; transform: translate(0, 0) rotate(0); }
          15% { opacity: 1; }
          to { opacity: 0; transform: translate(var(--x), -85px) rotate(var(--r)); }
        }
        @media (prefers-reduced-motion: reduce) {
          .anim-bob, .anim-jump, .anim-shake, .anim-particle, .login-mascot-bubble { animation: none !important; }
        }
      `}</style>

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
            <div className="flex translate-y-2 flex-col items-center">
              <Mascot
                animal={animal}
                focus={state === "loading" || state === "ok" ? "none" : focus}
                textLength={email.length}
                showPassword={show}
                mood={state === "ok" ? "cheer" : error ? "sad" : "neutral"}
                pulse={pulse}
              />
              <div
                key={`${focus}-${getGreetingName(email)}-${state}-${show}`}
                aria-live="polite"
                className="login-mascot-bubble mt-4 rounded-full border border-white/15 bg-[#211b2a]/95 px-4 py-2 text-sm font-semibold text-white/90 shadow-xl backdrop-blur"
              >
                {state === "ok"
                  ? `Sveiki sugrįžę${getGreetingName(email) ? `, ${getGreetingName(email)}` : ""}! 🎉`
                  : state === "loading"
                    ? "Atidarau sandėlio duris… 📦"
                    : error
                      ? "Patikrinkime duomenis dar kartą 🥺"
                      : focus === "password" && !show
                        ? "Nežiūriu, pažadu! 🙈"
                        : focus === "password" && show
                          ? "Gerai, žiūriu tik viena akimi 👀"
                          : focus === "email"
                            ? getGreetingName(email)
                              ? `Labas, ${getGreetingName(email)}! 👋`
                              : "Kaip tave vadinti? 🤔"
                            : getGreetingName(email)
                              ? `Sveiki, ${getGreetingName(email)}! 👋`
                              : "Sveiki! Prisijunkime 👋"}
              </div>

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
          <h2 className="shimmer-text text-4xl font-extrabold leading-tight">Popierius niekur nepabėgs. Mes jį prižiūrim. 📸</h2>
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
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-white/50" htmlFor="email">Vartotojo vardas</label>
              <input
                id="email"
                type="text"
                name="username"
                autoComplete="username"
                spellCheck={false}
                autoFocus
                className="login-input"
                placeholder="Įveskite savo vartotojo vardą"
                value={email}
                onFocus={() => setFocus("user")}
                onBlur={() => setFocus("none")}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setPulse((n) => n + 1);
                }}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-white/50" htmlFor="password">Slaptažodis</label>
              <div className="relative">
                <input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  className="login-input pr-12"
                  placeholder="••••••••"
                  value={password}
                  onFocus={() => setFocus("pass")}
                  onBlur={() => setFocus("none")}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPulse((n) => n + 1);
                  }}
                />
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
        </div>
      </section>
    </main>
  );
}
