import { getSessionUser } from "@/server/auth";
import { getRev, touchSeen } from "@/server/data";

export const dynamic = "force-dynamic";

// Cheap change check: a single row read (+ presence heartbeat).
export async function GET() {
  const me = await getSessionUser();
  if (!me) return Response.json({ ok: false, error: "Neprisijungta" }, { status: 401 });
  const [rev] = await Promise.all([getRev(), touchSeen(me.id)]);
  return Response.json({ ok: true, rev });
}
