import { getVerifiedUser } from "@/lib/auth-guard";
import { AppShell } from "@/components/shared/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const instant = false;

export default async function AboutPage() {
  const user = await getVerifiedUser();

  return (
    <AppShell user={user}>
      <div className="mx-auto max-w-2xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">
              <span className="text-primary">Goonj</span>{" "}
              <span className="text-accent">News Studio</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground leading-relaxed">
            <p>
              Goonj News Studio is a dedicated newsroom production and reporter
              intake platform built for fast, fact-checked regional and digital
              broadcasting across YouTube, Instagram, and Facebook.
            </p>
            <div className="rounded-lg border border-border bg-muted/50 p-4 text-foreground">
              <p className="font-semibold">Developed by Scalevo</p>
              <p className="text-xs text-muted-foreground mt-1">
                Installable PWA for Android, iPhone, and Desktop.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
