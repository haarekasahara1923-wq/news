import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { BrandingForm } from "@/components/admin/branding-form";

export const instant = false;

export default async function AdminBrandingPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <BrandingForm />
    </AppShell>
  );
}
