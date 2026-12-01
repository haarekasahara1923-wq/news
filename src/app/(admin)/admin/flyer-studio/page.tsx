import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { FlyerStudio } from "@/components/admin/flyer-studio";

export const instant = false;

export default async function FlyerStudioPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <FlyerStudio />
    </AppShell>
  );
}
