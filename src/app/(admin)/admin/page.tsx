import Link from "next/link";
import { and, count, eq, isNull } from "drizzle-orm";
import {
  Archive,
  Clock,
  DollarSign,
  Film,
  Newspaper,
  Palette,
  Settings,
  Users,
} from "lucide-react";
import { requirePageUser } from "@/lib/auth-guard";
import {
  getDb,
  newsSubmissions,
  projects,
  renderExports,
  renderJobs,
  users,
} from "@/db";
import { getMonthlySpendStatus } from "@/lib/ai/text-engine";
import { getServerI18n } from "@/lib/i18n/server";
import { AppShell } from "@/components/shared/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const instant = false;

export default async function AdminDashboardPage() {
  const admin = await requirePageUser("admin");
  const { t } = await getServerI18n();
  const db = getDb();

  const [pendingReporters] = await db
    .select({ total: count() })
    .from(users)
    .where(
      and(
        eq(users.role, "reporter"),
        eq(users.status, "pending"),
        isNull(users.deletedAt)
      )
    );

  const [newSubmissions] = await db
    .select({ total: count() })
    .from(newsSubmissions)
    .where(
      and(eq(newsSubmissions.status, "submitted"), isNull(newsSubmissions.deletedAt))
    );

  const [draftProjects] = await db
    .select({ total: count() })
    .from(projects)
    .where(and(eq(projects.status, "draft"), isNull(projects.deletedAt)));

  const [activeRenders] = await db
    .select({ total: count() })
    .from(renderJobs)
    .where(eq(renderJobs.status, "rendering"));

  const [failedRenders] = await db
    .select({ total: count() })
    .from(renderJobs)
    .where(eq(renderJobs.status, "failed"));

  const [totalExports] = await db
    .select({ total: count() })
    .from(renderExports);

  const spend = await getMonthlySpendStatus();

  const cards = [
    {
      label: t.pendingReporters,
      value: Number(pendingReporters?.total ?? 0),
      icon: Users,
      href: "/admin/reporters",
    },
    {
      label: t.newSubmissions,
      value: Number(newSubmissions?.total ?? 0),
      icon: Newspaper,
      href: "/admin/news-desk",
    },
    {
      label: t.draftProjects,
      value: Number(draftProjects?.total ?? 0),
      icon: Clock,
      href: "/admin/news-desk",
    },
    {
      label: t.activeFailedRenders,
      value: `${Number(activeRenders?.total ?? 0)} / ${Number(failedRenders?.total ?? 0)}`,
      icon: Film,
      href: "/admin/flyer-studio",
    },
    {
      label: t.totalExports,
      value: Number(totalExports?.total ?? 0),
      icon: Archive,
      href: "/admin/archive",
    },
    {
      label: t.monthlyAiSpend,
      value: `$${spend.spentUsd.toFixed(2)} / $${spend.budgetUsd}`,
      icon: DollarSign,
      href: "/admin/settings",
    },
  ];

  return (
    <AppShell user={admin}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {t.adminDashboardTitle}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t.welcomeBack}, {admin.name} ({admin.mobile})
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/news-desk">
              <Button variant="default">{t.newsDesk}</Button>
            </Link>
            <Link href="/admin/quick-add">
              <Button variant="accent">{t.quickAdd}</Button>
            </Link>
            <Link href="/admin/ai-studio">
              <Button variant="outline">{t.aiStudio}</Button>
            </Link>
            <Link href="/admin/flyer-studio">
              <Button variant="outline">
                <Palette className="h-4 w-4" />
                {t.flyerStudio}
              </Button>
            </Link>
            <Link href="/admin/website">
              <Button variant="outline">{t.websiteCms}</Button>
            </Link>
            <Link href="/admin/settings">
              <Button variant="outline">
                <Settings className="h-4 w-4" />
                {t.settings}
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <Link key={c.label} href={c.href}>
                <Card className="hover:border-primary/50 transition-colors">
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {c.label}
                    </CardTitle>
                    <Icon className="h-4 w-4 text-primary" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{c.value}</div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
