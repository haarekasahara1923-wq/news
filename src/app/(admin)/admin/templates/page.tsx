import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { TemplateStudio } from "@/components/admin/template-studio";

export const instant = false;

export default async function TemplatesPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <TemplateStudio />
    </AppShell>
  );
}
