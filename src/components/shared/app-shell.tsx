"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Languages,
  LogOut,
  Moon,
  Newspaper,
  Palette,
  PlusSquare,
  Sun,
  Users,
  LayoutDashboard,
  Info,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AppRole } from "@/auth.config";

interface AppShellProps {
  user?: {
    name: string;
    role: AppRole;
    mobile: string;
  } | null;
  children: React.ReactNode;
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  linkUrl: string | null;
  readAt: string | null;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { locale, setLocale, t, theme, toggleTheme } = useApp();
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: notifData } = useQuery<{ notifications: NotificationItem[] }>({
    queryKey: ["notifications"],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await fetch("/api/notifications");
      if (!res.ok) return { notifications: [] };
      return res.json();
    },
  });

  const markReadMutation = useMutation({
    mutationFn: async () => {
      await fetch("/api/notifications", { method: "PATCH" });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const unreadCount = (notifData?.notifications ?? []).filter(
    (n) => !n.readAt
  ).length;

  const navItems =
    user?.role === "admin"
      ? [
          { href: "/admin", label: t.dashboard, icon: LayoutDashboard },
          { href: "/admin/news-desk", label: "News Desk", icon: Newspaper },
          { href: "/admin/quick-add", label: "Quick Add", icon: PlusSquare },
          { href: "/admin/flyer-studio", label: "Flyers & Render", icon: Palette },
          { href: "/admin/templates", label: "Templates", icon: Palette },
          { href: "/admin/libraries", label: "Libraries", icon: Newspaper },
          { href: "/admin/archive", label: "Archive", icon: Newspaper },
          { href: "/admin/website", label: "Website CMS", icon: Info },
          { href: "/admin/gallery", label: "Gallery CMS", icon: Palette },
          { href: "/admin/guidelines", label: "Guidelines", icon: Info },
          { href: "/admin/settings", label: "Settings", icon: Info },
          { href: "/admin/reporters", label: t.reporters, icon: Users },
          { href: "/admin/branding", label: t.branding, icon: Palette },
          { href: "/about", label: t.about, icon: Info },
        ]
      : user?.role === "reporter"
        ? [
            { href: "/reporter", label: t.reporterPortal, icon: Newspaper },
            { href: "/about", label: t.about, icon: Info },
          ]
        : [{ href: "/about", label: t.about, icon: Info }];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <Link
              href={user ? (user.role === "admin" ? "/admin" : "/reporter") : "/"}
              className="flex items-center gap-2.5"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm shadow-sm">
                G
              </span>
              <span className="font-bold tracking-tight text-base">
                <span className="text-primary">Goonj</span>{" "}
                <span className="text-accent">Studio</span>
              </span>
            </Link>

            <nav className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 relative">
            {user && (
              <div className="relative">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => {
                    const next = !notifOpen;
                    setNotifOpen(next);
                    if (next && unreadCount > 0) {
                      markReadMutation.mutate();
                    }
                  }}
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </Button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-xl border border-border bg-card p-3 shadow-lg z-50 space-y-2 max-h-80 overflow-y-auto">
                    <p className="text-xs font-semibold text-muted-foreground">
                      Notifications
                    </p>
                    {(notifData?.notifications ?? []).length === 0 ? (
                      <p className="text-xs text-muted-foreground py-3 text-center">
                        No notifications yet.
                      </p>
                    ) : (
                      (notifData?.notifications ?? []).map((n) => (
                        <Link
                          key={n.id}
                          href={n.linkUrl || "#"}
                          onClick={() => setNotifOpen(false)}
                          className="block rounded-lg border border-border p-2 text-xs hover:bg-muted"
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="text-muted-foreground line-clamp-2">
                            {n.body}
                          </p>
                        </Link>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLocale(locale === "hi" ? "en" : "hi")}
              aria-label="Toggle language"
            >
              <Languages className="h-4 w-4" />
              <span>{locale === "hi" ? "EN" : "हिं"}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            {user && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => signOut({ callbackUrl: "/login" })}
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">{t.logout}</span>
              </Button>
            )}
          </div>
        </div>

        <nav className="flex lg:hidden border-t border-border px-2 py-1.5 gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6">
        {children}
      </main>

      <footer className="border-t border-border bg-card py-4 text-center text-xs text-muted-foreground">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Goonj News Studio</span>
          <span>{t.scalevoCredit}</span>
        </div>
      </footer>
    </div>
  );
}
