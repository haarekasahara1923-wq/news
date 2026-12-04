import { requirePageUser } from "@/lib/auth-guard";
import { TimelineEditorShell } from "@/components/video-timeline/TimelineEditorShell";

export const instant = false;

export default async function ProjectTimelinePage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  await requirePageUser("admin");
  const { projectId } = await params;

  return <TimelineEditorShell legacyProjectId={projectId} />;
}
