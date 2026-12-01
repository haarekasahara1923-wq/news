import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { NewsDesk } from "@/components/admin/news-desk";

export const instant = false;

export default async function AdminNewsDeskPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <NewsDesk />
    </AppShell>
  );
}
