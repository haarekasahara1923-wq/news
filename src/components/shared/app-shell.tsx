"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  Bell,
  Languages,
  LogOut,
  Menu,
  Moon,
  Newspaper,
  Palette,
  PlusSquare,
  Sun,
  Users,
  LayoutDashboard,
  Info,
  X,
  Globe,
  Sparkles,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
  const { data: sessionData } = useSession();
  const { locale, setLocale, t, theme, toggleTheme } = useApp();
  const [notifOpen, setNotifOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Enforce 8-hour session expiry on client: auto-logout when session expires
  useEffect(() => {
    if (!user || !sessionData) return;
    const checkExpiry = () => {
      const expired =
        Boolean(sessionData.expired) ||
        (typeof sessionData.expiresAt === "number" &&
          Date.now() > sessionData.expiresAt);
      if (expired) {
        void signOut({ callbackUrl: "/login?reason=session_expired" });
      }
    };
    checkExpiry();
    const id = window.setInterval(checkExpiry, 30_000);
    return () => window.clearInterval(id);
  }, [user, sessionData]);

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
          { href: "/admin/news-desk", label: t.newsDesk, icon: Newspaper },
          { href: "/admin/quick-add", label: t.quickAdd, icon: PlusSquare },
          { href: "/admin/ai-studio", label: t.aiStudio, icon: Sparkles },
          { href: "/admin/flyer-studio", label: t.flyerStudio, icon: Palette },
          { href: "/admin/templates", label: t.templates, icon: Palette },
          { href: "/admin/libraries", label: t.libraries, icon: Newspaper },
          { href: "/admin/archive", label: t.archive, icon: Newspaper },
          { href: "/admin/website", label: t.websiteCms, icon: Globe },
          { href: "/admin/gallery", label: t.galleryCms, icon: Palette },
          { href: "/admin/guidelines", label: t.guidelines, icon: Info },
          { href: "/admin/settings", label: t.settings, icon: Info },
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

  const mobileBottomItems =
    user?.role === "admin"
      ? [
          { href: "/admin", label: t.home, icon: LayoutDashboard },
          { href: "/admin/news-desk", label: t.newsDesk, icon: Newspaper },
          { href: "/admin/quick-add", label: t.quickAdd, icon: PlusSquare },
          { href: "/admin/website", label: t.websiteCms, icon: Globe },
        ]
      : [
          { href: "/reporter", label: t.reporterPortal, icon: Newspaper },
          { href: "/about", label: t.about, icon: Info },
        ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 gap-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <Link
              href={user ? (user.role === "admin" ? "/admin" : "/reporter") : "/"}
              className="flex items-center gap-2.5 shrink-0"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm shadow-sm">
                M
              </span>
              <span className="font-bold tracking-tight text-base">
                <span className="text-primary">My</span>{" "}
                <span className="text-accent">Portal</span>
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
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
              <span className="hidden sm:inline">{locale === "hi" ? "EN" : "हिं"}</span>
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
                variant="destructive"
                size="sm"
                onClick={() => signOut({ redirectTo: "/login" })}
              >
                <LogOut className="h-4 w-4" />
                <span>{t.logout}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Desktop Nav Row */}
        <nav className="hidden lg:flex mx-auto max-w-7xl border-t border-border px-4 py-1.5 gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
                  active
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Mobile Hamburger Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative h-full w-72 max-w-[82vw] bg-card border-r border-border p-4 flex flex-col justify-between shadow-xl overflow-y-auto">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <span className="font-bold text-base">
                  <span className="text-primary">My</span>{" "}
                  <span className="text-accent">Portal</span>
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <div className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
                        active
                          ? "bg-primary/10 text-primary font-semibold"
                          : "hover:bg-muted"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>

            {user && (
              <div className="border-t border-border pt-3 mt-4">
                <Button
                  type="button"
                  variant="destructive"
                  className="w-full"
                  onClick={() => signOut({ redirectTo: "/login" })}
                >
                  <LogOut className="h-4 w-4" />
                  {t.logout}
                </Button>
              </div>
            )}
          </aside>
        </div>
      )}

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 pb-24 lg:pb-6">
        {children}
      </main>

      <footer className="border-t border-border bg-card py-4 text-center text-xs text-muted-foreground mb-16 lg:mb-0">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>My Portal</span>
          <span>{t.scalevoCredit}</span>
        </div>
      </footer>

      {/* Android App-Style Fixed Bottom Navigation Bar (Mobile) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 lg:hidden border-t border-border bg-card/95 backdrop-blur-md">
        <div
          className={cn(
            "grid h-16",
            user?.role === "admin" ? "grid-cols-5" : "grid-cols-3"
          )}
        >
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-[11px] font-medium",
                  active ? "text-primary font-semibold" : "text-muted-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground cursor-pointer"
          >
            <Menu className="h-5 w-5" />
            <span>Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
