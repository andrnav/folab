import { getSessionUser } from "@/server/auth";
import { OpError, runOp } from "@/server/ops";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const me = await getSessionUser();
  if (!me) return Response.json({ ok: false, error: "Sesija pasibaigė. Prisijunkite iš naujo." }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: "Neteisinga užklausa" }, { status: 400 });
  }
  try {
    const data = await runOp(me, body);
    return Response.json({ ok: true, data });
  } catch (e) {
    if (e instanceof OpError) return Response.json({ ok: false, error: e.message }, { status: 400 });
    const code = (e as { code?: string; cause?: { code?: string } })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;
    if (code === "23505") return Response.json({ ok: false, error: "Toks įrašas jau egzistuoja (pvz., aktyvus užsakymas). Duomenys atnaujinti.", conflict: true }, { status: 409 });
    console.error("op failed", body.op, e);
    return Response.json({ ok: false, error: "Serverio klaida. Bandykite dar kartą." }, { status: 500 });
  }
}
