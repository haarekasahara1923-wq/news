import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { getVerifiedUser } from "@/lib/auth-guard";
import { getPublicBrand, getSitePage } from "@/lib/cms";
import { getServerI18n } from "@/lib/i18n/server";
import { PublicShell } from "@/components/public/public-shell";
import { Card, CardContent } from "@/components/ui/card";

export const instant = false;

export default async function ContactPage() {
  const { locale, t } = await getServerI18n();
  const [user, page, brand] = await Promise.all([
    getVerifiedUser().catch(() => null),
    getSitePage("contact", locale),
    getPublicBrand(),
  ]);

  const extra = page.extraJson as {
    phone?: string;
    email?: string;
    address?: string;
    hours?: string;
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
            <p className="text-sm text-foreground/90 whitespace-pre-line leading-relaxed">
              {page.body}
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={page.heroImageUrl || "/images/contact-desk.svg"}
                alt={page.title}
                className="w-full h-auto object-cover"
              />
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardContent className="p-5 flex items-start gap-3">
              <Phone className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">{t.phoneHelpline}</p>
                <p className="font-semibold text-sm">
                  {extra.phone || brand?.phones || "+91 89626 78915"}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-start gap-3">
              <Mail className="h-5 w-5 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">{t.officialEmail}</p>
                <p className="font-semibold text-sm">
                  {extra.email || brand?.email || "desk@goonjnews.in"}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-start gap-3">
              <MapPin className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">{t.studioAddress}</p>
                <p className="font-semibold text-sm">
                  {extra.address || brand?.address || "Goonj News Studio"}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-start gap-3">
              <Clock className="h-5 w-5 text-accent shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">{t.deskHours}</p>
                <p className="font-semibold text-sm">
                  {extra.hours || "Mon – Sun: 8:00 AM – 10:00 PM"}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </PublicShell>
  );
}
