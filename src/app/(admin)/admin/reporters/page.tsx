import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { ReportersManager } from "@/components/admin/reporters-manager";

export const instant = false;

export default async function AdminReportersPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <ReportersManager />
    </AppShell>
  );
}
