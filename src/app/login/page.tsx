import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth";
import { ensureSeeded } from "@/server/seed";
import LoginView from "./LoginView";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  await ensureSeeded();
  const sp = await searchParams;
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/";
  const user = await getSessionUser();
  if (user) redirect(next);
  return <LoginView next={next} />;
}
