"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CreditCard,
  Download,
  FileLock2,
  KeyRound,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { uploadFileToCloudinary } from "@/lib/upload-client";

interface ReporterRow {
  id: string;
  name: string;
  mobile: string;
  email: string | null;
  status: "pending" | "active" | "blocked" | "rejected";
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  reporterCode: string | null;
  cityArea: string | null;
  address: string | null;
  assignedArea: string | null;
  internalNotes: string | null;
  hasIdDoc: boolean;
  photoUrl: string | null;
  submissionCounts: { total: number; approved: number; rejected: number };
}

const STATUS_BADGE: Record<
  ReporterRow["status"],
  "warning" | "success" | "destructive" | "muted"
> = {
  pending: "warning",
  active: "success",
  blocked: "destructive",
  rejected: "muted",
};

function escapeCsvCell(val: string | number | null | undefined): string {
  const str = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function ReportersManager() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [tempPasswordInfo, setTempPasswordInfo] = useState<{
    name: string;
    password: string;
  } | null>(null);
  const [areaDrafts, setAreaDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const { data, isLoading, error } = useQuery<{ reporters: ReporterRow[] }>({
    queryKey: ["admin-reporters"],
    queryFn: async () => {
      const res = await fetch("/api/admin/reporters");
      if (!res.ok) throw new Error("Failed to load reporters");
      return res.json();
    },
  });

  const actionMutation = useMutation({
    mutationFn: async (payload: {
      userId: string;
      action:
        | "approve"
        | "reject"
        | "block"
        | "unblock"
        | "reset_password"
        | "update_notes"
        | "save_doc";
      assignedArea?: string;
      internalNotes?: string;
      idDocPublicId?: string;
      photoUrl?: string;
    }) => {
      const res = await fetch("/api/admin/reporters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Action failed");
      return json as { ok: boolean; tempPassword?: string };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-reporters"] });
    },
  });

  const reporters = (data?.reporters ?? []).filter((r) => {
    const matchesStatus = statusFilter === "all" || r.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      r.name.toLowerCase().includes(q) ||
      r.mobile.includes(q) ||
      (r.cityArea ?? "").toLowerCase().includes(q) ||
      (r.reporterCode ?? "").toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const exportCsv = () => {
    const headers = [
      "Reporter Code",
      "Name",
      "Mobile",
      "Status",
      "City/Area",
      "Assigned Area",
      "Total Submissions",
      "Approved",
      "Rejected",
    ];
    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...reporters.map((r) =>
        [
          r.reporterCode,
          r.name,
          r.mobile,
          r.status,
          r.cityArea,
          r.assignedArea,
          r.submissionCounts.total,
          r.submissionCounts.approved,
          r.submissionCounts.rejected,
        ]
          .map(escapeCsvCell)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `goonj-reporters-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadDoc = async (
    userId: string,
    file: File,
    kind: "reporter_doc" | "photo"
  ) => {
    const uploaded = await uploadFileToCloudinary({
      file,
      kindOverride: kind === "reporter_doc" ? "reporter_doc" : undefined,
      reporterUserId: userId,
    });
    await actionMutation.mutateAsync({
      userId,
      action: "save_doc",
      ...(kind === "reporter_doc"
        ? { idDocPublicId: uploaded.publicId }
        : { photoUrl: uploaded.secureUrl }),
    });
  };

  const viewPrivateDoc = async (userId: string) => {
    const res = await fetch(`/api/admin/reporters/doc?userId=${userId}`);
    const json = await res.json();
    if (res.ok && json.signedUrl) {
      window.open(json.signedUrl, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Reporter Management</h1>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={exportCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          {["all", "pending", "active", "blocked", "rejected"].map((st) => (
            <Button
              key={st}
              size="sm"
              variant={statusFilter === st ? "default" : "outline"}
              onClick={() => setStatusFilter(st)}
            >
              {st.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>

      {tempPasswordInfo && (
        <div className="rounded-xl border border-accent/40 bg-accent/10 p-4 flex items-center justify-between gap-4">
          <div className="text-sm">
            <span className="font-semibold">
              Temporary password for {tempPasswordInfo.name}:
            </span>{" "}
            <code className="rounded bg-card px-2 py-0.5 font-mono font-bold">
              {tempPasswordInfo.password}
            </code>{" "}
            (forced change on next login)
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setTempPasswordInfo(null)}
          >
            Dismiss
          </Button>
        </div>
      )}

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search name, mobile, city, or ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {isLoading ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Loading reporters...
          </CardContent>
        </Card>
      ) : error ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-destructive">
            Unable to load reporters.
          </CardContent>
        </Card>
      ) : reporters.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No reporters match your current filter.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {reporters.map((r) => (
            <Card key={r.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{r.name}</CardTitle>
                    <p className="text-xs text-muted-foreground font-mono mt-0.5">
                      {r.mobile} • {r.reporterCode ?? "—"}
                    </p>
                  </div>
                  <Badge variant={STATUS_BADGE[r.status]}>
                    {r.status.toUpperCase()}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>
                    <span className="font-medium text-foreground">City/Area:</span>{" "}
                    {r.cityArea ?? "—"} |{" "}
                    <span className="font-medium text-foreground">Submissions:</span>{" "}
                    {r.submissionCounts.total} (✓ {r.submissionCounts.approved} / ✕{" "}
                    {r.submissionCounts.rejected})
                  </p>
                  <p>
                    <span className="font-medium text-foreground">Address:</span>{" "}
                    {r.address ?? "—"}
                  </p>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 pt-2 border-t border-border">
                  <Input
                    placeholder="Assigned area..."
                    value={areaDrafts[r.id] ?? r.assignedArea ?? ""}
                    onChange={(e) =>
                      setAreaDrafts({ ...areaDrafts, [r.id]: e.target.value })
                    }
                  />
                  <div className="flex gap-1.5">
                    <Input
                      placeholder="Internal notes..."
                      value={noteDrafts[r.id] ?? r.internalNotes ?? ""}
                      onChange={(e) =>
                        setNoteDrafts({ ...noteDrafts, [r.id]: e.target.value })
                      }
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        actionMutation.mutate({
                          userId: r.id,
                          action: "update_notes",
                          assignedArea: areaDrafts[r.id] ?? r.assignedArea ?? "",
                          internalNotes: noteDrafts[r.id] ?? r.internalNotes ?? "",
                        })
                      }
                    >
                      Save
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="inline-flex items-center gap-1 cursor-pointer rounded-md border border-border px-2.5 py-1 hover:bg-muted">
                    <Upload className="h-3 w-3" />
                    <span>Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadDoc(r.id, f, "photo");
                      }}
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer rounded-md border border-border px-2.5 py-1 hover:bg-muted">
                    <FileLock2 className="h-3 w-3" />
                    <span>Upload ID Doc (Non-Aadhaar)</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadDoc(r.id, f, "reporter_doc");
                      }}
                    />
                  </label>
                  {r.hasIdDoc && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void viewPrivateDoc(r.id)}
                    >
                      View Private ID
                    </Button>
                  )}
                  <Link href={`/admin/reporters/${r.id}/card`} target="_blank">
                    <Button size="sm" variant="ghost">
                      <CreditCard className="h-3.5 w-3.5" />
                      ID Card
                    </Button>
                  </Link>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                  {r.status === "pending" && (
                    <>
                      <Button
                        size="sm"
                        variant="default"
                        disabled={actionMutation.isPending}
                        onClick={() =>
                          actionMutation.mutate({ userId: r.id, action: "approve" })
                        }
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={actionMutation.isPending}
                        onClick={() =>
                          actionMutation.mutate({ userId: r.id, action: "reject" })
                        }
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </>
                  )}

                  {r.status === "active" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={actionMutation.isPending}
                      onClick={() =>
                        actionMutation.mutate({ userId: r.id, action: "block" })
                      }
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Block
                    </Button>
                  )}

                  {(r.status === "blocked" || r.status === "rejected") && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={actionMutation.isPending}
                      onClick={() =>
                        actionMutation.mutate({ userId: r.id, action: "unblock" })
                      }
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Activate
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionMutation.isPending}
                    onClick={async () => {
                      const res = await actionMutation.mutateAsync({
                        userId: r.id,
                        action: "reset_password",
                      });
                      if (res.tempPassword) {
                        setTempPasswordInfo({
                          name: r.name,
                          password: res.tempPassword,
                        });
                      }
                    }}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Reset Password
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
