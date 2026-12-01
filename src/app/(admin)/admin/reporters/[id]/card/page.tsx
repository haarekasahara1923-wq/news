import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/auth-guard";
import { getDb, reporterProfiles, users, brandSettings } from "@/db";
import { PrintButton } from "@/components/admin/print-button";

export const instant = false;

export default async function ReporterIdCardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageUser("admin");
  const { id } = await params;
  const db = getDb();

  const [reporter] = await db
    .select({
      name: users.name,
      status: users.status,
      reporterCode: reporterProfiles.reporterCode,
      cityArea: reporterProfiles.cityArea,
      assignedArea: reporterProfiles.assignedArea,
      photoUrl: reporterProfiles.photoUrl,
    })
    .from(users)
    .innerJoin(reporterProfiles, eq(users.id, reporterProfiles.userId))
    .where(eq(users.id, id))
    .limit(1);

  if (!reporter) notFound();

  const [brand] = await db.select().from(brandSettings).limit(1);
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const verifyUrl = `${baseUrl}/verify/${reporter.reporterCode}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 160, margin: 1 });

  return (
    <div className="min-h-screen bg-muted/30 p-6 flex flex-col items-center gap-6">
      <div className="print:hidden flex items-center gap-4">
        <PrintButton />
      </div>

      <div className="w-[340px] rounded-2xl border-2 border-primary bg-white text-slate-900 shadow-lg overflow-hidden">
        <div
          className="px-5 py-4 text-white flex items-center justify-between"
          style={{ backgroundColor: brand?.primaryColor || "#1D4ED8" }}
        >
          <div>
            <p className="text-lg font-bold tracking-wide">
              {brand?.channelName || "GOONJ"} PRESS
            </p>
            <p className="text-[11px] opacity-90">{brand?.tagline || "सच की गूंज"}</p>
          </div>
          <span
            className="rounded px-2 py-0.5 text-[10px] font-bold uppercase"
            style={{ backgroundColor: brand?.accentColor || "#F97316" }}
          >
            PRESS ID
          </span>
        </div>

        <div className="p-5 flex flex-col items-center text-center gap-3">
          {reporter.photoUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={reporter.photoUrl}
              alt={reporter.name}
              className="h-24 w-24 rounded-xl object-cover border-2 border-slate-200"
            />
          ) : (
            <div className="h-24 w-24 rounded-xl bg-slate-100 border-2 border-slate-200 flex items-center justify-center text-2xl font-bold text-slate-400">
              {reporter.name.charAt(0).toUpperCase()}
            </div>
          )}

          <div>
            <h2 className="text-xl font-bold">{reporter.name}</h2>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              Area: {reporter.assignedArea || reporter.cityArea}
            </p>
            <p className="text-xs font-mono text-slate-500 mt-0.5">
              ID: {reporter.reporterCode}
            </p>
          </div>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrDataUrl} alt="Verification QR" className="h-28 w-28" />
          <p className="text-[10px] text-slate-500">
            Scan QR to verify active press status
          </p>
        </div>
      </div>
    </div>
  );
}
