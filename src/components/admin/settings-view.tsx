"use client";

import { useQuery } from "@tanstack/react-query";
import { Settings, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { isPolotnoTrialEnabled } from "@/lib/design-engine/polotno/converter";

interface SettingsData {
  spend: {
    spentUsd: number;
    budgetUsd: number;
    warning: boolean;
    hardStop: boolean;
  };
  models: Record<string, string>;
  limits: Record<string, number>;
  auditLogs: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string | null;
    createdAt: string;
    actorName: string | null;
  }>;
}

export function SettingsView() {
  const { data, isLoading } = useQuery<SettingsData>({
    queryKey: ["admin-settings"],
    queryFn: async () => {
      const res = await fetch("/api/admin/settings");
      if (!res.ok) throw new Error("Failed to load settings");
      return res.json();
    },
  });

  if (isLoading || !data) {
    return <p className="text-sm text-muted-foreground">Loading settings...</p>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
        <Settings className="h-6 w-6 text-primary" />
        System Settings, Spend Cap & Audit Logs
      </h1>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Monthly AI & Render Spend</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span>Current Month Spend:</span>
              <span className="font-mono font-bold">
                ${data.spend.spentUsd.toFixed(4)} / ${data.spend.budgetUsd}
              </span>
            </div>
            <Badge
              variant={
                data.spend.hardStop
                  ? "destructive"
                  : data.spend.warning
                    ? "warning"
                    : "success"
              }
            >
              {data.spend.hardStop
                ? "HARD STOP REACHED"
                : data.spend.warning
                  ? "WARNING (>80%)"
                  : "WITHIN BUDGET"}
            </Badge>
            <p className="text-xs text-muted-foreground pt-2">
              Media retention: Original media is never auto-deleted without admin
              confirmation.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Configured Models & Limits</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-xs font-mono">
            {Object.entries(data.models).map(([k, v]) => (
              <p key={k}>
                <span className="text-muted-foreground">{k}:</span> {v}
              </p>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Canvas Editor Engine</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span>Active Engine</span>
            <Badge variant="default">
              {isPolotnoTrialEnabled()
                ? "Konva + Polotno TRIAL (Preview Only)"
                : "Konva (Production Default)"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Konva + react-konva is the open-source production canvas engine.
            Polotno evaluation mode is strictly restricted to non-production
            Vercel Preview deployments.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Recent Audit Logs
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.auditLogs.length === 0 ? (
            <p className="text-xs text-muted-foreground">No audit events yet.</p>
          ) : (
            data.auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-2 border-b border-border pb-2 text-xs"
              >
                <div>
                  <span className="font-semibold">{log.action}</span>{" "}
                  <span className="text-muted-foreground">
                    by {log.actorName || "System"} ({log.targetType})
                  </span>
                </div>
                <span className="text-muted-foreground font-mono">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
