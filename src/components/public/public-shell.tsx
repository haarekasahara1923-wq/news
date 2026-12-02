"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Image as ImageIcon,
  Info,
  Languages,
  LogIn,
  Menu,
  Moon,
  Phone,
  Shield,
  Sun,
  UserPlus,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PublicShellProps {
  channelName?: string;
  tagline?: string;
  whatsappNumber?: string;
  socialLinks?: {
    facebook?: string;
    instagram?: string;
    youtube?: string;
  };
  reporterLoggedIn?: boolean;
  children: React.ReactNode;
}

export function PublicShell({
  channelName = "Goonj",
  tagline = "सच की गूंज",
  whatsappNumber = "918962678915",
  socialLinks,
  reporterLoggedIn = false,
  children,
}: PublicShellProps) {
  const pathname = usePathname();
  const { locale, setLocale, theme, toggleTheme, t } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const links = [
    { href: "/", label: locale === "hi" ? "होम" : "Home", icon: Home },
    { href: "/about", label: locale === "hi" ? "हमारे बारे में" : "About", icon: Info },
    { href: "/gallery", label: locale === "hi" ? "गैलरी" : "Gallery", icon: ImageIcon },
    { href: "/contact", label: locale === "hi" ? "संपर्क" : "Contact", icon: Phone },
  ];

  const cleanWa = (whatsappNumber || "918962678915").replace(/\D/g, "") || "918962678915";
  const waHref = `https://wa.me/${cleanWa}?text=${encodeURIComponent("नमस्ते गूंज न्यूज़, मुझे जानकारी साझा करनी है।")}`;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* App-style Top Bar */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 md:h-16 max-w-6xl items-center justify-between px-4 gap-3">
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <Link href="/" className="flex items-center gap-2.5 shrink-0">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-base shadow-sm">
                {channelName.charAt(0).toUpperCase()}
              </span>
              <div className="leading-tight">
                <span className="font-bold tracking-tight text-base">
                  <span className="text-primary">{channelName}</span>{" "}
                  <span className="text-accent">News</span>
                </span>
                <p className="text-[11px] text-muted-foreground hidden sm:block">
                  {tagline}
                </p>
              </div>
            </Link>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {links.map((l) => {
              const active = pathname === l.href;
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={cn(
                    "rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setLocale(locale === "hi" ? "en" : "hi")}
              aria-label="Toggle language"
            >
              <Languages className="h-4 w-4" />
              <span className="hidden sm:inline">
                {locale === "hi" ? "EN" : "हिं"}
              </span>
            </Button>

            <Button
              type="button"
              variant="ghost"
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

            {reporterLoggedIn ? (
              <Link href="/reporter" className="hidden md:inline-block">
                <Button size="sm" variant="default">
                  {locale === "hi" ? "रिपोर्टर पोर्टल" : "Reporter Portal"}
                </Button>
              </Link>
            ) : (
              <div className="hidden md:flex items-center gap-1.5">
                <Link href="/login">
                  <Button size="sm" variant="outline">
                    <LogIn className="h-3.5 w-3.5" />
                    <span>{locale === "hi" ? "रिपोर्टर लॉगिन" : "Reporter Login"}</span>
                  </Button>
                </Link>
                <Link href="/signup">
                  <Button size="sm" variant="accent">
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>{locale === "hi" ? "पंजीकरण" : "Signup"}</span>
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Hamburger Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative h-full w-72 max-w-[82vw] bg-card border-r border-border p-4 flex flex-col justify-between shadow-xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <span className="font-bold text-base">
                  <span className="text-primary">{channelName}</span>{" "}
                  <span className="text-accent">News</span>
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
                {links.map((l) => {
                  const Icon = l.icon;
                  const active = pathname === l.href;
                  return (
                    <Link
                      key={l.href}
                      href={l.href}
                      onClick={() => setDrawerOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium",
                        active
                          ? "bg-primary/10 text-primary font-semibold"
                          : "hover:bg-muted"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {l.label}
                    </Link>
                  );
                })}
              </div>

              <div className="border-t border-border pt-3 space-y-2">
                {reporterLoggedIn ? (
                  <Link href="/reporter" onClick={() => setDrawerOpen(false)}>
                    <Button className="w-full" variant="default">
                      {locale === "hi" ? "रिपोर्टर पोर्टल" : "Reporter Portal"}
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link href="/login" onClick={() => setDrawerOpen(false)} className="block">
                      <Button className="w-full" variant="outline">
                        <LogIn className="h-4 w-4" />
                        {locale === "hi" ? "रिपोर्टर लॉगिन" : "Reporter Login"}
                      </Button>
                    </Link>
                    <Link href="/signup" onClick={() => setDrawerOpen(false)} className="block">
                      <Button className="w-full" variant="accent">
                        <UserPlus className="h-4 w-4" />
                        {locale === "hi" ? "रिपोर्टर पंजीकरण" : "Reporter Signup"}
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </div>

            <div className="border-t border-border pt-3 space-y-2">
              <Link
                href="/login?role=admin"
                onClick={() => setDrawerOpen(false)}
                className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
              >
                <Shield className="h-3.5 w-3.5 text-primary" />
                {locale === "hi" ? "एडमिन लॉगिन" : "Admin Login"}
              </Link>
              <p className="text-[11px] text-muted-foreground text-center">
                {t.scalevoCredit}
              </p>
            </div>
          </aside>
        </div>
      )}

      <main className="flex-1 pb-20 md:pb-0">{children}</main>

      {/* Sober Public Footer */}
      <footer className="border-t border-border bg-card mb-16 md:mb-0">
        <div className="mx-auto max-w-6xl px-4 py-8 flex flex-col md:flex-row items-center justify-between gap-6 text-sm">
          <div className="text-center md:text-left">
            <p className="font-bold">
              <span className="text-primary">{channelName}</span>{" "}
              <span className="text-accent">News Studio</span>
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">{tagline}</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="hover:text-foreground">
                {l.label}
              </Link>
            ))}
            <div className="flex items-center gap-2">
              {socialLinks?.facebook && (
                <a
                  href={socialLinks.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#1877F2] text-white hover:opacity-90"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                    <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                  </svg>
                </a>
              )}
              {socialLinks?.instagram && (
                <a
                  href={socialLinks.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white hover:opacity-90"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                    <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 2A3.75 3.75 0 0 0 4 7.75v8.5A3.75 3.75 0 0 0 7.75 20h8.5A3.75 3.75 0 0 0 20 16.25v-8.5A3.75 3.75 0 0 0 16.25 4h-8.5zm9.5 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
                  </svg>
                </a>
              )}
              {socialLinks?.youtube && (
                <a
                  href={socialLinks.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#FF0000] text-white hover:opacity-90"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current">
                    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                  </svg>
                </a>
              )}
            </div>
            <Link
              href="/login?role=admin"
              className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 font-medium text-foreground hover:bg-muted"
            >
              <Shield className="h-3 w-3 text-primary" />
              {locale === "hi" ? "एडमिन लॉगिन" : "Admin Login"}
            </Link>
          </div>

          <p className="text-xs text-muted-foreground">{t.scalevoCredit}</p>
        </div>
      </footer>

      {/* Floating Social Media + WhatsApp Dock (Every Public Page) */}
      <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 flex flex-col items-end gap-2">
        {socialLinks?.youtube && (
          <a
            href={socialLinks.youtube}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="YouTube"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FF0000] text-white shadow-md hover:scale-105 transition-transform"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
              <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
            </svg>
          </a>
        )}
        {socialLinks?.instagram && (
          <a
            href={socialLinks.instagram}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white shadow-md hover:scale-105 transition-transform"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
              <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 2A3.75 3.75 0 0 0 4 7.75v8.5A3.75 3.75 0 0 0 7.75 20h8.5A3.75 3.75 0 0 0 20 16.25v-8.5A3.75 3.75 0 0 0 16.25 4h-8.5zm9.5 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
            </svg>
          </a>
        )}
        {socialLinks?.facebook && (
          <a
            href={socialLinks.facebook}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Facebook"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1877F2] text-white shadow-md hover:scale-105 transition-transform"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
              <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
            </svg>
          </a>
        )}
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          className="flex items-center gap-2 rounded-full bg-[#25D366] text-white px-4 py-3 shadow-lg hover:bg-[#20bd5a] transition-transform hover:scale-105 active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
            <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.531.078-1.203.109-1.938-.125-.453-.141-1.031-.328-1.766-.641-3.094-1.344-5.109-4.469-5.266-4.672-.156-.203-1.266-1.688-1.266-3.219s.797-2.281 1.078-2.594c.281-.313.609-.391.813-.391.203 0 .406 0 .594.016.188 0 .438-.078.688.531.25.609.859 2.094.938 2.25.078.156.125.344.016.547-.109.203-.156.344-.313.516-.156.172-.328.391-.469.516-.156.141-.313.297-.141.609.172.313.781 1.297 1.672 2.094 1.156 1.031 2.125 1.344 2.438 1.5.313.156.484.125.672-.078.188-.203.766-.891.969-1.203.203-.313.406-.266.688-.156.281.109 1.781.844 2.094 1 .313.156.516.234.594.359.078.125.078.734-.172 1.438z" />
          </svg>
          <span className="text-xs font-bold hidden sm:inline">WhatsApp</span>
        </a>
      </div>

      {/* Android App-Style Fixed Bottom Navigation Bar (Mobile Only) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t border-border bg-card/95 backdrop-blur-md">
        <div className="grid grid-cols-5 h-16">
          {links.map((l) => {
            const Icon = l.icon;
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active ? "text-primary font-semibold" : "text-muted-foreground"
                )}
              >
                <Icon className={cn("h-5 w-5", active && "text-primary")} />
                <span className="truncate max-w-[64px]">{l.label}</span>
              </Link>
            );
          })}
          <Link
            href={reporterLoggedIn ? "/reporter" : "/login"}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-accent"
          >
            <LogIn className="h-5 w-5" />
            <span>{reporterLoggedIn ? "Portal" : "Reporter"}</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
