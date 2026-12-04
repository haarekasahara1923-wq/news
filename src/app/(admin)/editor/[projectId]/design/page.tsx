import { requirePageUser } from "@/lib/auth-guard";
import { DesignEditorShell } from "@/components/design-editor/design-editor-shell";

export const instant = false;

export default async function ProjectDesignPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  await requirePageUser("admin");
  const { projectId } = await params;

  return <DesignEditorShell projectId={projectId} />;
}
