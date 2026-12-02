import Link from "next/link";
import { ArrowRight, CheckCircle2, Image as ImageIcon, Newspaper, Users } from "lucide-react";
import { getVerifiedUser } from "@/lib/auth-guard";
import { getPublicBrand, getPublishedGallery, getSitePage } from "@/lib/cms";
import { getServerI18n } from "@/lib/i18n/server";
import { PublicShell } from "@/components/public/public-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const instant = false;

export default async function HomePage() {
  const { locale, t } = await getServerI18n();
  const [user, page, gallery, brand] = await Promise.all([
    getVerifiedUser().catch(() => null),
    getSitePage("home", locale),
    getPublishedGallery(6),
    getPublicBrand(),
  ]);

  const extra = page.extraJson as {
    badgeText?: string;
    ctaPrimary?: string;
    ctaSecondary?: string;
    highlights?: Array<{ title: string; desc: string }>;
  };

  const highlights = Array.isArray(extra.highlights) ? extra.highlights : [];

  return (
    <PublicShell
      channelName={brand?.channelName || "Goonj"}
      tagline={brand?.tagline || "सच की गूंज"}
      whatsappNumber={brand?.socialHandles?.whatsapp || "918962678915"}
      socialLinks={brand?.socialHandles ?? undefined}
      reporterLoggedIn={user?.role === "reporter"}
    >
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-primary/5 via-background to-background">
        <div className="mx-auto max-w-6xl px-4 py-12 md:py-20 grid gap-10 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 space-y-5">
            <Badge variant="accent" className="px-3 py-1 text-xs">
              {extra.badgeText || "Goonj News Network"}
            </Badge>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
              {page.title}
            </h1>
            <p className="text-base text-muted-foreground leading-relaxed">
              {page.subtitle}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link href="/gallery">
                <Button size="lg" variant="default">
                  <ImageIcon className="h-4 w-4" />
                  {extra.ctaPrimary || "गैलरी देखें"}
                </Button>
              </Link>
              <Link href="/signup">
                <Button size="lg" variant="accent">
                  <Users className="h-4 w-4" />
                  {extra.ctaSecondary || "रिपोर्टर बनें"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={page.heroImageUrl || "/images/hero-newsroom.svg"}
                alt={page.title}
                className="w-full h-auto object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Highlights */}
      {highlights.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-14 space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Newspaper className="h-5 w-5 text-primary" />
              {t.pillarsTitle}
            </h2>
            <p className="text-sm text-muted-foreground">{page.body}</p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {highlights.map((h, idx) => (
              <Card key={idx} className="bg-card/80">
                <CardContent className="p-6 space-y-2">
                  <CheckCircle2 className="h-6 w-6 text-accent" />
                  <h3 className="font-bold text-base">{h.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {h.desc}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Latest Gallery Preview */}
      <section className="border-t border-border bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-14 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">
                {t.latestGalleryTitle}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t.latestGallerySubtitle}
              </p>
            </div>
            <Link href="/gallery">
              <Button variant="outline" size="sm">
                {t.viewAll} <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>

          {gallery.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                गैलरी में नई तस्वीरें, वीडियो और PDF जल्द ही जुड़ेंगे।
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {gallery.map((item) => (
                <Card key={item.id} className="overflow-hidden">
                  <div className="aspect-video bg-muted flex items-center justify-center overflow-hidden">
                    {item.kind === "image" ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.mediaUrl}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                    ) : item.kind === "video" ? (
                      <video
                        src={item.mediaUrl}
                        controls
                        preload="metadata"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <a
                        href={item.mediaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-primary underline"
                      >
                        Open PDF: {item.title}
                      </a>
                    )}
                  </div>
                  <CardContent className="p-3.5">
                    <p className="font-semibold text-sm truncate">{item.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.category || "General"}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </section>
    </PublicShell>
  );
}
