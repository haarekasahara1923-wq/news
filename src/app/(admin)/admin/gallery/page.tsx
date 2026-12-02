import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { GalleryManager } from "@/components/admin/gallery-manager";

export const instant = false;

export default async function AdminGalleryPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <GalleryManager />
    </AppShell>
  );
}
