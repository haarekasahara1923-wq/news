import { CheckCircle2 } from "lucide-react";
import { getVerifiedUser } from "@/lib/auth-guard";
import { getPublicBrand, getSitePage } from "@/lib/cms";
import { getServerI18n } from "@/lib/i18n/server";
import { PublicShell } from "@/components/public/public-shell";
import { Card, CardContent } from "@/components/ui/card";

export const instant = false;

export default async function AboutPage() {
  const { locale, t } = await getServerI18n();
  const [user, page, brand] = await Promise.all([
    getVerifiedUser().catch(() => null),
    getSitePage("about", locale),
    getPublicBrand(),
  ]);

  const extra = page.extraJson as {
    missionTitle?: string;
    missionText?: string;
    values?: string[];
  };

  return (
    <PublicShell
      channelName={brand?.channelName || "My Portal"}
      tagline={brand?.tagline || "My Portal"}
      whatsappNumber={brand?.socialHandles?.whatsapp || "918962678915"}
      socialLinks={brand?.socialHandles ?? undefined}
      reporterLoggedIn={user?.role === "reporter"}
    >
      <div className="mx-auto max-w-5xl px-4 py-12 space-y-10">
        <div className="grid gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 space-y-4">
            <h1 className="text-3xl font-extrabold tracking-tight">{page.title}</h1>
            <p className="text-base text-muted-foreground leading-relaxed">
              {page.subtitle}
            </p>
            <div className="text-sm text-foreground/90 whitespace-pre-line leading-relaxed">
              {page.body}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={page.heroImageUrl || "/images/about-studio.svg"}
                alt={page.title}
                className="w-full h-auto object-cover"
              />
            </div>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardContent className="p-6 space-y-2">
              <h2 className="text-lg font-bold text-primary">
                {extra.missionTitle || "हमारा मिशन"}
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {extra.missionText}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 space-y-3">
              <h2 className="text-lg font-bold text-accent">{t.ourValues}</h2>
              <ul className="space-y-2 text-sm">
                {(extra.values ?? []).map((v, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span>{v}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        <div className="rounded-xl border border-border bg-muted/40 p-4 text-center text-xs text-muted-foreground">
          Developed by Scalevo
        </div>
      </div>
    </PublicShell>
  );
}
