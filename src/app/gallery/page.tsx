import { getVerifiedUser } from "@/lib/auth-guard";
import { getPublicBrand, getPublishedGallery } from "@/lib/cms";
import { PublicShell } from "@/components/public/public-shell";
import { GalleryBrowser } from "@/components/public/gallery-browser";

export const instant = false;

export default async function GalleryPage() {
  const [user, items, brand] = await Promise.all([
    getVerifiedUser().catch(() => null),
    getPublishedGallery(100),
    getPublicBrand(),
  ]);

  return (
    <PublicShell
      channelName={brand?.channelName || "Goonj"}
      tagline={brand?.tagline || "सच की गूंज"}
      whatsappNumber={brand?.socialHandles?.whatsapp || "918962678915"}
      socialLinks={brand?.socialHandles ?? undefined}
      reporterLoggedIn={user?.role === "reporter"}
    >
      <div className="mx-auto max-w-6xl px-4 py-12 space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight">
            Goonj Media Gallery
          </h1>
          <p className="text-sm text-muted-foreground">
            Photos, Videos, and PDF News Bulletins published by Goonj News Desk.
          </p>
        </div>

        <GalleryBrowser items={items} />
      </div>
    </PublicShell>
  );
}
