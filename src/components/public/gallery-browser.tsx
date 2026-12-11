"use client";

import { useState } from "react";
import { Download, ExternalLink, FileText, Film, Image as ImageIcon } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { downloadToDevice } from "@/lib/download-client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export interface PublicGalleryItem {
  id: string;
  title: string;
  description: string | null;
  kind: string;
  mediaUrl: string;
  category: string | null;
  createdAt: string | Date;
}

export function GalleryBrowser({ items }: { items: PublicGalleryItem[] }) {
  const { t } = useApp();
  const [filter, setFilter] = useState<"all" | "image" | "video" | "pdf">("all");

  const filtered = items.filter((it) => filter === "all" || it.kind === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "all", label: t.allMedia },
            { key: "image", label: t.photos },
            { key: "video", label: t.videos },
            { key: "pdf", label: t.pdfBulletins },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.key}
            size="sm"
            variant={filter === tab.key ? "default" : "outline"}
            onClick={() => setFilter(tab.key)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center text-sm text-muted-foreground">
            {t.noGalleryItems}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <Card key={item.id} className="overflow-hidden flex flex-col">
              <div className="aspect-video bg-muted relative flex items-center justify-center overflow-hidden">
                {item.kind === "image" ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={item.mediaUrl}
                    alt={item.title}
                    className="h-full w-full object-cover"
                  />
                ) : item.kind === "video" ? (
                  <video
                    src={item.mediaUrl}
                    controls
                    preload="metadata"
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground p-6">
                    <FileText className="h-12 w-12 text-accent" />
                    <span className="text-xs font-semibold">PDF Document</span>
                  </div>
                )}
              </div>

              <CardContent className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="muted" className="gap-1">
                      {item.kind === "image" && <ImageIcon className="h-3 w-3" />}
                      {item.kind === "video" && <Film className="h-3 w-3" />}
                      {item.kind === "pdf" && <FileText className="h-3 w-3" />}
                      {item.kind.toUpperCase()}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {item.category || "General"}
                    </span>
                  </div>
                  <h3 className="font-semibold text-base leading-snug">
                    {item.title}
                  </h3>
                  {item.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {item.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <a
                    href={item.mediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {item.kind === "pdf" ? t.openPdf : t.openFullView}
                  </a>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void downloadToDevice(
                        item.mediaUrl,
                        `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${item.kind === "video" ? "mp4" : item.kind === "pdf" ? "pdf" : "jpg"}`
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.download}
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
