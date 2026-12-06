import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSessionUser } from "@/server/auth";
import { AppProvider } from "@/components/store";
import Shell from "@/components/Shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return (
    <AppProvider user={{ id: user.id, name: user.name, email: user.email, role: user.role, emoji: user.emoji, prefs: user.prefs as never }}>
      <Shell>{children}</Shell>
    </AppProvider>
  );
}
