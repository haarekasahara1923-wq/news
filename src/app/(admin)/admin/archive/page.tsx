import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { ArchiveView } from "@/components/admin/archive-view";

export const instant = false;

export default async function ArchivePage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <ArchiveView />
    </AppShell>
  );
}
