import { getSessionUser } from "@/server/auth";
import { getSnapshot, touchSeen } from "@/server/data";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getSessionUser();
  if (!me) return Response.json({ ok: false, error: "Neprisijungta" }, { status: 401 });
  const [snap] = await Promise.all([getSnapshot(me), touchSeen(me.id)]);
  return Response.json({ ok: true, data: snap });
}
