import { and, eq, isNull } from "drizzle-orm";
import { ShieldCheck, ShieldX, MapPin } from "lucide-react";
import { getDb, reporterProfiles, users } from "@/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const instant = false;

/**
 * Public QR verification page for Goonj Reporters.
 * Intentionally exposes ONLY: name, photo (if set), area, and active status.
 */
export default async function VerifyReporterPage({
  params,
}: {
  params: Promise<{ reporterCode: string }>;
}) {
  const { reporterCode } = await params;
  const db = getDb();

  const [record] = await db
    .select({
      name: users.name,
      status: users.status,
      photoUrl: reporterProfiles.photoUrl,
      cityArea: reporterProfiles.cityArea,
      assignedArea: reporterProfiles.assignedArea,
      reporterCode: reporterProfiles.reporterCode,
    })
    .from(reporterProfiles)
    .innerJoin(users, eq(reporterProfiles.userId, users.id))
    .where(
      and(
        eq(reporterProfiles.reporterCode, reporterCode),
        isNull(users.deletedAt)
      )
    )
    .limit(1);

  const isActive = record?.status === "active";

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-8">
      <Card className="w-full max-w-sm text-center">
        <CardHeader>
          <CardTitle className="text-lg">
            <span className="text-primary">My</span>{" "}
            <span className="text-accent">Portal</span>{" "}
            <span>Verification</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!record ? (
            <div className="space-y-2 py-4">
              <ShieldX className="mx-auto h-12 w-12 text-destructive" />
              <p className="font-semibold">Invalid Member ID</p>
              <p className="text-xs text-muted-foreground">
                No member record matches code {reporterCode}.
              </p>
            </div>
          ) : (
            <>
              {record.photoUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={record.photoUrl}
                  alt={record.name}
                  className="mx-auto h-24 w-24 rounded-full object-cover border-2 border-primary"
                />
              )}

              <div>
                <h2 className="text-xl font-bold">{record.name}</h2>
                <p className="text-xs font-mono text-muted-foreground mt-0.5">
                  {record.reporterCode}
                </p>
              </div>

              <div className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="h-4 w-4 text-accent" />
                <span>{record.assignedArea || record.cityArea}</span>
              </div>

              <div className="pt-2">
                {isActive ? (
                  <Badge variant="success" className="gap-1.5 px-4 py-1 text-sm">
                    <ShieldCheck className="h-4 w-4" />
                    ACTIVE MEMBER
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="gap-1.5 px-4 py-1 text-sm">
                    <ShieldX className="h-4 w-4" />
                    INACTIVE / REVOKED
                  </Badge>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
