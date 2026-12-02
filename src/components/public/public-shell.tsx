"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Languages, LogIn, Moon, Shield, Sun, UserPlus } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PublicShellProps {
  channelName?: string;
  tagline?: string;
  reporterLoggedIn?: boolean;
  children: React.ReactNode;
}

export function PublicShell({
  channelName = "Goonj",
  tagline = "सच की गूंज",
  reporterLoggedIn = false,
  children,
}: PublicShellProps) {
  const pathname = usePathname();
  const { locale, setLocale, theme, toggleTheme, t } = useApp();

  const links = [
    { href: "/", label: locale === "hi" ? "होम" : "Home" },
    { href: "/about", label: locale === "hi" ? "हमारे बारे में" : "About Us" },
    { href: "/gallery", label: locale === "hi" ? "गैलरी" : "Gallery" },
    { href: "/contact", label: locale === "hi" ? "संपर्क करें" : "Contact Us" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Sober, Elegant Public Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 gap-3">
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

          <div className="flex items-center gap-2">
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
              <Link href="/reporter">
                <Button size="sm" variant="default">
                  {locale === "hi" ? "रिपोर्टर पोर्टल" : "Reporter Portal"}
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button size="sm" variant="outline">
                    <LogIn className="h-3.5 w-3.5" />
                    <span>{locale === "hi" ? "रिपोर्टर लॉगिन" : "Reporter Login"}</span>
                  </Button>
                </Link>
                <Link href="/signup" className="hidden sm:inline-block">
                  <Button size="sm" variant="accent">
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>{locale === "hi" ? "पंजीकरण" : "Signup"}</span>
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Mobile Nav Row */}
        <nav className="flex md:hidden border-t border-border/70 px-3 py-1.5 gap-1 overflow-x-auto">
          {links.map((l) => {
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap",
                  active
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-muted-foreground hover:bg-muted"
                )}
              >
                {l.label}
              </Link>
            );
          })}
          {!reporterLoggedIn && (
            <Link
              href="/signup"
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-accent whitespace-nowrap"
            >
              {locale === "hi" ? "रिपोर्टर साइनअप" : "Reporter Signup"}
            </Link>
          )}
        </nav>
      </header>

      <main className="flex-1">{children}</main>

      {/* Sober Public Footer with Admin Login CTA */}
      <footer className="border-t border-border bg-card">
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
    </div>
  );
}
