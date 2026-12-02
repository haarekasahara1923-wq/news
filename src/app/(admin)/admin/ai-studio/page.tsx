import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { AiStudio } from "@/components/admin/ai-studio";

export const instant = false;

export default async function AiStudioPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <AiStudio />
    </AppShell>
  );
}
