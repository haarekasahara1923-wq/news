import { requirePageUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { MusicLibrary } from "@/components/admin/music-library";

export const instant = false;

export default async function LibrariesPage() {
  const admin = await requirePageUser("admin");

  return (
    <AppShell user={admin}>
      <MusicLibrary />
    </AppShell>
  );
}
