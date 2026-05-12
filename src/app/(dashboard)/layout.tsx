import { AppShell } from "@/components/app-shell";
import { requireAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAdminSession();

  return <AppShell email={session.user.email}>{children}</AppShell>;
}
