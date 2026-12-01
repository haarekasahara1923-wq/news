import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { GuidelinesManager } from "@/components/admin/guidelines-manager";

export const instant = false;

export default async function GuidelinesPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <GuidelinesManager />
    </AppShell>
  );
}
