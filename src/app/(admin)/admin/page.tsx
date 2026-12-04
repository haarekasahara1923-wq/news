import { desc, isNull } from "drizzle-orm";
import { requirePageUser } from "@/lib/auth-guard";
import { getDb, projects } from "@/db";
import { AppShell } from "@/components/shared/app-shell";
import { QuickActionHub } from "@/components/admin/quick-action-hub";

export const instant = false;

export default async function AdminDashboardPage() {
  const admin = await requirePageUser("admin");
  const db = getDb();

  const [latestProject] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(isNull(projects.deletedAt))
    .orderBy(desc(projects.updatedAt))
    .limit(1);

  return (
    <AppShell user={admin}>
      <QuickActionHub
        adminName={admin.name}
        latestProjectId={latestProject?.id ?? null}
      />
    </AppShell>
  );
}
