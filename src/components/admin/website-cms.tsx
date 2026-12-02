"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Globe, Save, Share2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { uploadFileToCloudinary } from "@/lib/upload-client";
import type { SitePageData } from "@/lib/cms";

export function WebsiteCms() {
  const queryClient = useQueryClient();
  const [activeSlug, setActiveSlug] = useState<"home" | "about" | "contact" | "social">("home");
  const [drafts, setDrafts] = useState<Partial<Record<"home" | "about" | "contact", SitePageData>>>({});
  const [uploading, setUploading] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [socialDraft, setSocialDraft] = useState<{
    whatsapp: string;
    facebook: string;
    instagram: string;
    youtube: string;
  } | null>(null);

  const { data: brandData } = useQuery<{
    branding: {
      channelName: string;
      primaryColor: string;
      accentColor: string;
      fontFamily: string;
      socialHandles?: {
        whatsapp?: string;
        facebook?: string;
        instagram?: string;
        youtube?: string;
      };
    } | null;
  }>({
    queryKey: ["admin-branding"],
    queryFn: async () => {
      const res = await fetch("/api/admin/branding");
      if (!res.ok) return { branding: null };
      return res.json();
    },
  });

  const socialForm = socialDraft ?? {
    whatsapp: brandData?.branding?.socialHandles?.whatsapp ?? "918962678915",
    facebook: brandData?.branding?.socialHandles?.facebook ?? "",
    instagram: brandData?.branding?.socialHandles?.instagram ?? "",
    youtube: brandData?.branding?.socialHandles?.youtube ?? "",
  };

  const saveSocialMutation = useMutation({
    mutationFn: async () => {
      const b = brandData?.branding;
      const res = await fetch("/api/admin/branding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelName: b?.channelName || "Goonj",
          primaryColor: b?.primaryColor || "#1D4ED8",
          accentColor: b?.accentColor || "#F97316",
          fontFamily: b?.fontFamily || "Noto Sans Devanagari",
          socialHandles: socialForm,
        }),
      });
      if (!res.ok) throw new Error("Failed to save social links");
    },
    onSuccess: () => {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
      queryClient.invalidateQueries({ queryKey: ["admin-branding"] });
    },
  });

  const { data, isLoading } = useQuery<{ pages: SitePageData[] }>({
    queryKey: ["admin-site-pages"],
    queryFn: async () => {
      const res = await fetch("/api/admin/pages");
      if (!res.ok) throw new Error("Failed to load pages");
      return res.json();
    },
  });

  const pageSlug = activeSlug === "social" ? "home" : activeSlug;
  const serverPage = data?.pages.find((p) => p.slug === pageSlug);
  const current = drafts[pageSlug] ?? serverPage;

  const updateCurrent = (patch: Partial<SitePageData>) => {
    if (!current) return;
    setDrafts({
      ...drafts,
      [pageSlug]: { ...current, ...patch },
    });
  };

  const updateExtra = (key: string, value: unknown) => {
    if (!current) return;
    updateCurrent({
      extraJson: { ...current.extraJson, [key]: value },
    });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!current) return;
      const res = await fetch("/api/admin/pages", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(current),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save");
    },
    onSuccess: () => {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
      queryClient.invalidateQueries({ queryKey: ["admin-site-pages"] });
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Globe className="h-6 w-6 text-primary" />
          Public Website CMS
        </h1>
        {savedNotice && (
          <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600">
            <CheckCircle2 className="h-4 w-4" />
            Published live!
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { slug: "home", label: "Home Page" },
            { slug: "about", label: "About Us" },
            { slug: "contact", label: "Contact Us" },
            { slug: "social", label: "Social & WhatsApp CTAs" },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.slug}
            variant={activeSlug === tab.slug ? "default" : "outline"}
            onClick={() => setActiveSlug(tab.slug)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {activeSlug === "social" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Share2 className="h-4 w-4 text-accent" />
              Public Social Media & WhatsApp CTA Links
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-1.5">
              <Label>WhatsApp Floating Button Number</Label>
              <Input
                placeholder="918962678915"
                value={socialForm.whatsapp}
                onChange={(e) =>
                  setSocialDraft({ ...socialForm, whatsapp: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Facebook Page URL</Label>
              <Input
                placeholder="https://facebook.com/goonjnews"
                value={socialForm.facebook}
                onChange={(e) =>
                  setSocialDraft({ ...socialForm, facebook: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Instagram Profile URL</Label>
              <Input
                placeholder="https://instagram.com/goonjnews"
                value={socialForm.instagram}
                onChange={(e) =>
                  setSocialDraft({ ...socialForm, instagram: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>YouTube Channel URL</Label>
              <Input
                placeholder="https://youtube.com/@goonjnews"
                value={socialForm.youtube}
                onChange={(e) =>
                  setSocialDraft({ ...socialForm, youtube: e.target.value })
                }
              />
            </div>
            <Button
              variant="accent"
              disabled={saveSocialMutation.isPending}
              onClick={() => saveSocialMutation.mutate()}
            >
              <Save className="h-4 w-4" />
              {saveSocialMutation.isPending ? "Saving..." : "Save Social CTA Links"}
            </Button>
          </CardContent>
        </Card>
      ) : isLoading || !current ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Loading page editor...
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base capitalize">
              Edit {activeSlug} Page (Updates live immediately)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-1.5">
              <Label>Page Title</Label>
              <Input
                value={current.title}
                onChange={(e) => updateCurrent({ title: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Subtitle</Label>
              <Textarea
                rows={2}
                value={current.subtitle}
                onChange={(e) => updateCurrent({ subtitle: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Body Content</Label>
              <Textarea
                rows={4}
                value={current.body}
                onChange={(e) => updateCurrent({ body: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Hero Image (From Device Gallery)</Label>
              <div className="flex flex-wrap items-center gap-3">
                {current.heroImageUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={current.heroImageUrl}
                    alt="Hero preview"
                    className="h-16 w-28 rounded-lg object-cover border border-border"
                  />
                )}
                <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-lg border border-dashed border-primary/50 bg-primary/5 px-4 py-2.5 text-xs font-medium hover:bg-primary/10">
                  <Upload className="h-4 w-4 text-primary" />
                  <span>
                    {uploading
                      ? "Uploading..."
                      : "Choose Hero Photo from Device"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploading(true);
                      try {
                        const res = await uploadFileToCloudinary({ file: f });
                        updateCurrent({ heroImageUrl: res.originalUrl });
                      } finally {
                        setUploading(false);
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            {activeSlug === "contact" && (
              <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t border-border">
                <div className="space-y-1">
                  <Label>Phone</Label>
                  <Input
                    value={String(current.extraJson.phone ?? "")}
                    onChange={(e) => updateExtra("phone", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Email</Label>
                  <Input
                    value={String(current.extraJson.email ?? "")}
                    onChange={(e) => updateExtra("email", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Address</Label>
                  <Input
                    value={String(current.extraJson.address ?? "")}
                    onChange={(e) => updateExtra("address", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Hours</Label>
                  <Input
                    value={String(current.extraJson.hours ?? "")}
                    onChange={(e) => updateExtra("hours", e.target.value)}
                  />
                </div>
              </div>
            )}

            {activeSlug === "about" && (
              <div className="space-y-3 pt-2 border-t border-border">
                <div className="space-y-1">
                  <Label>Mission Statement</Label>
                  <Textarea
                    rows={2}
                    value={String(current.extraJson.missionText ?? "")}
                    onChange={(e) => updateExtra("missionText", e.target.value)}
                  />
                </div>
              </div>
            )}

            <Button
              variant="accent"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? "Saving..." : "Save & Publish Live"}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
