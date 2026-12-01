import Link from "next/link";
import { eq } from "drizzle-orm";
import { KeyRound, MapPin, ShieldCheck } from "lucide-react";
import { requirePageUser } from "@/lib/auth-guard";
import { getDb, reporterProfiles } from "@/db";
import { AppShell } from "@/components/shared/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ReporterPortal } from "@/components/reporter/reporter-portal";

export const instant = false;

export default async function ReporterPortalPage() {
  const user = await requirePageUser("reporter");
  const db = getDb();

  const [profile] = await db
    .select()
    .from(reporterProfiles)
    .where(eq(reporterProfiles.userId, user.id))
    .limit(1);

  return (
    <AppShell user={user}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Reporter Portal</h1>
            <p className="text-sm text-muted-foreground">
              Welcome, {user.name} ({user.mobile})
            </p>
          </div>
          <Link href="/change-password">
            <Button variant="outline" size="sm">
              <KeyRound className="h-4 w-4" />
              Change Password
            </Button>
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Verified Reporter Profile
              </span>
              <Badge variant="success">ACTIVE</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Reporter ID</p>
                <p className="font-mono font-semibold">
                  {profile?.reporterCode ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Assigned / City Area</p>
                <p className="font-medium flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-accent" />
                  {profile?.assignedArea || profile?.cityArea || "—"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <ReporterPortal />
      </div>
    </AppShell>
  );
}
