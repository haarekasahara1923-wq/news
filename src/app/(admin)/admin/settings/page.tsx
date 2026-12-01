import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { SettingsView } from "@/components/admin/settings-view";

export const instant = false;

export default async function SettingsPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <SettingsView />
    </AppShell>
  );
}
