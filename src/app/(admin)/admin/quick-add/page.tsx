import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { QuickAddForm } from "@/components/admin/quick-add-form";

export const instant = false;

export default async function QuickAddPage({
  searchParams,
}: {
  searchParams: Promise<{ shared?: string }>;
}) {
  const admin = await requirePageUser("admin");
  const sp = await searchParams;

  return (
    <AppShell user={admin}>
      <QuickAddForm isShared={sp.shared === "1"} />
    </AppShell>
  );
}
