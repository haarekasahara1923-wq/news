"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface BrandingState {
  channelName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  fontFamily: string;
  address: string;
  phones: string;
  email: string;
  website: string;
  tickerDefaults: string;
  legalFooter: string;
  socialHandles: {
    youtube?: string;
    instagram?: string;
    facebook?: string;
    x?: string;
    whatsapp?: string;
  };
}

const DEFAULT_BRANDING: BrandingState = {
  channelName: "My Portal",
  tagline: "My Portal",
  primaryColor: "#1D4ED8",
  accentColor: "#F97316",
  fontFamily: "Noto Sans Devanagari",
  address: "",
  phones: "",
  email: "",
  website: "",
  tickerDefaults: "ताज़ा और विश्वसनीय खबरों के लिए My Portal से जुड़ें",
  legalFooter: "© My Portal. All rights reserved.",
  socialHandles: {
    whatsapp: "918962678915",
    youtube: "",
    instagram: "",
    facebook: "",
  },
};

export function BrandingForm() {
  const [draft, setDraft] = useState<BrandingState | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const { data, isLoading } = useQuery<{ branding: Partial<BrandingState> | null }>({
    queryKey: ["admin-branding"],
    queryFn: async () => {
      const res = await fetch("/api/admin/branding");
      if (!res.ok) throw new Error("Failed to load branding");
      return res.json();
    },
  });

  const form: BrandingState =
    draft ??
    (data?.branding
      ? {
          ...DEFAULT_BRANDING,
          ...data.branding,
          socialHandles: data.branding.socialHandles ?? {},
        }
      : DEFAULT_BRANDING);

  const setForm = (next: BrandingState) => setDraft(next);

  const saveMutation = useMutation({
    mutationFn: async (payload: BrandingState) => {
      const res = await fetch("/api/admin/branding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save");
      return json;
    },
    onSuccess: () => {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    },
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Loading branding settings...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Palette className="h-6 w-6 text-primary" />
          Channel Branding Settings
        </h1>
        {savedNotice && (
          <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600">
            <CheckCircle2 className="h-4 w-4" />
            Saved
          </span>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Identity & Colours</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Channel Name</Label>
              <Input
                value={form.channelName}
                onChange={(e) => setForm({ ...form, channelName: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Tagline</Label>
              <Input
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Primary Colour (Blue)</Label>
              <div className="flex gap-2">
                <Input
                  type="color"
                  className="w-14 p-1"
                  value={form.primaryColor}
                  onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                />
                <Input
                  value={form.primaryColor}
                  onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Accent Colour (Orange)</Label>
              <div className="flex gap-2">
                <Input
                  type="color"
                  className="w-14 p-1"
                  value={form.accentColor}
                  onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                />
                <Input
                  value={form.accentColor}
                  onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Contact Phones</Label>
              <Input
                value={form.phones}
                onChange={(e) => setForm({ ...form, phones: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Public WhatsApp Number (Floating Button)</Label>
              <Input
                placeholder="918962678915"
                value={form.socialHandles.whatsapp ?? "918962678915"}
                onChange={(e) =>
                  setForm({
                    ...form,
                    socialHandles: {
                      ...form.socialHandles,
                      whatsapp: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>YouTube Channel URL</Label>
              <Input
                placeholder="https://youtube.com/@goonjnews"
                value={form.socialHandles.youtube ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    socialHandles: {
                      ...form.socialHandles,
                      youtube: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Instagram Profile URL</Label>
              <Input
                placeholder="https://instagram.com/goonjnews"
                value={form.socialHandles.instagram ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    socialHandles: {
                      ...form.socialHandles,
                      instagram: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Facebook Page URL</Label>
              <Input
                placeholder="https://facebook.com/goonjnews"
                value={form.socialHandles.facebook ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    socialHandles: {
                      ...form.socialHandles,
                      facebook: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Official Email</Label>
              <Input
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Website</Label>
              <Input
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Font Family</Label>
              <Input
                value={form.fontFamily}
                onChange={(e) => setForm({ ...form, fontFamily: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Office Address</Label>
            <Textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Default Ticker Text</Label>
            <Textarea
              rows={2}
              value={form.tickerDefaults}
              onChange={(e) => setForm({ ...form, tickerDefaults: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Legal Footer</Label>
            <Input
              value={form.legalFooter}
              onChange={(e) => setForm({ ...form, legalFooter: e.target.value })}
            />
          </div>

          {saveMutation.isError && (
            <p className="text-sm text-destructive">
              {(saveMutation.error as Error).message}
            </p>
          )}

          <Button
            onClick={() => saveMutation.mutate(form)}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? "Saving..." : "Save Branding Settings"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
