import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { RecordStudio } from "@/components/admin/record-studio";

export const instant = false;

export default async function RecordStudioPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <RecordStudio />
    </AppShell>
  );
}
