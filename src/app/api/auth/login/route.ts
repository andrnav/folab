import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, SESSION_COOKIE, SESSION_DAYS, verifyPassword } from "@/server/auth";
import { ensureSeeded } from "@/server/seed";

export const dynamic = "force-dynamic";

// very small in-memory brute-force guard (per instance)
const attempts = new Map<string, { n: number; t: number }>();
const WINDOW = 10 * 60_000;
const MAX = 8;

export async function POST(req: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "Neteisinga užklausa" }, { status: 400 });
  }
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!email || !password) return Response.json({ ok: false, error: "Įveskite el. paštą ir slaptažodį" }, { status: 400 });

  const key = email;
  const now = Date.now();
  const rec = attempts.get(key);
  if (rec && now - rec.t < WINDOW && rec.n >= MAX) {
    return Response.json({ ok: false, error: "Per daug nesėkmingų bandymų. Pabandykite po kelių minučių." }, { status: 429 });
  }

  await ensureSeeded();
  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const u = rows[0];
  const valid = u ? verifyPassword(password, u.passwordHash) : false;
  if (!u || !valid) {
    attempts.set(key, { n: rec && now - rec.t < WINDOW ? rec.n + 1 : 1, t: rec && now - rec.t < WINDOW ? rec.t : now });
    return Response.json({ ok: false, error: "Neteisingas el. paštas arba slaptažodis" }, { status: 401 });
  }
  if (!u.active) return Response.json({ ok: false, error: "Ši paskyra išjungta. Kreipkitės į administratorių." }, { status: 403 });
  attempts.delete(key);

  const { token, expiresAt } = await createSession(u.id);
  await db.update(users).set({ lastSeen: new Date() }).where(eq(users.id, u.id));
  const secure = req.headers.get("x-forwarded-proto") === "https";
  const res = Response.json({ ok: true });
  res.headers.append(
    "Set-Cookie",
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}; Expires=${expiresAt.toUTCString()}${secure ? "; Secure" : ""}`,
  );
  return res;
}
