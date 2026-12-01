import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { NewsEditor } from "@/components/editor/news-editor";

export const instant = false;

export default async function EditorPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const admin = await requirePageUser("admin");
  const { projectId } = await params;

  return (
    <AppShell user={admin}>
      <NewsEditor projectId={projectId} />
    </AppShell>
  );
}
