import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { WebsiteCms } from "@/components/admin/website-cms";

export const instant = false;

export default async function AdminWebsitePage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <WebsiteCms />
    </AppShell>
  );
}
