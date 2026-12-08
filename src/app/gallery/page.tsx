import { getVerifiedUser } from "@/lib/auth-guard";
import { getPublicBrand, getPublishedGallery } from "@/lib/cms";
import { getServerI18n } from "@/lib/i18n/server";
import { PublicShell } from "@/components/public/public-shell";
import { GalleryBrowser } from "@/components/public/gallery-browser";

export const instant = false;

export default async function GalleryPage() {
  const { t } = await getServerI18n();
  const [user, items, brand] = await Promise.all([
    getVerifiedUser().catch(() => null),
    getPublishedGallery(100),
    getPublicBrand(),
  ]);

  return (
    <PublicShell
      channelName={brand?.channelName || "My Portal"}
      tagline={brand?.tagline || "My Portal"}
      whatsappNumber={brand?.socialHandles?.whatsapp || "918962678915"}
      socialLinks={brand?.socialHandles ?? undefined}
      reporterLoggedIn={user?.role === "reporter"}
    >
      <div className="mx-auto max-w-6xl px-4 py-12 space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight">
            {t.galleryTitle}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t.gallerySubtitle}
          </p>
        </div>

        <GalleryBrowser items={items} />
      </div>
    </PublicShell>
  );
}
