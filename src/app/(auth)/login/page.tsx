"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSession, signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Languages, Moon, Sun, ShieldCheck } from "lucide-react";
import { loginSchema } from "@/lib/validation/auth";
import { useApp } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { z } from "zod";

type LoginForm = z.input<typeof loginSchema>;

const ERROR_MESSAGES: Record<string, { hi: string; en: string }> = {
  invalid_credentials: {
    hi: "मोबाइल नंबर या पासवर्ड गलत है।",
    en: "Invalid mobile number or password.",
  },
  account_pending: {
    hi: "आपका खाता अभी एडमिन अनुमोदन के लिए लंबित है।",
    en: "Your account is pending admin approval.",
  },
  account_blocked: {
    hi: "आपका खाता ब्लॉक कर दिया गया है। एडमिन से संपर्क करें।",
    en: "Your account has been blocked. Contact the admin.",
  },
  account_rejected: {
    hi: "आपका मेंबर आवेदन अस्वीकार कर दिया गया है।",
    en: "Your member application was rejected.",
  },
  locked_out: {
    hi: "बहुत अधिक गलत प्रयास। कृपया 15 मिनट बाद पुनः प्रयास करें।",
    en: "Too many failed attempts. Try again in 15 minutes.",
  },
  one_time_code_used: {
    hi: "यह सिंगल-टाइम पासकोड पहले ही इस्तेमाल हो चुका है। एडमिन से नया कोड जनरेट कराएं।",
    en: "This single-use access code has already been used. Generate a new one from Admin.",
  },
  one_time_code_expired: {
    hi: "इस सिंगल-टाइम पासकोड की 8 घंटे की अवधि समाप्त हो गई है।",
    en: "This one-time access code has expired.",
  },
};

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isAdminMode = searchParams.get("role") === "admin";
  const isSessionExpired = searchParams.get("reason") === "session_expired";
  const { locale, setLocale, t, theme, toggleTheme } = useApp();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { mobile: "", password: "" },
  });

  const onSubmit = async (values: LoginForm) => {
    setServerError(null);
    const res = await signIn("credentials", {
      mobile: values.mobile,
      password: values.password,
      redirect: false,
    });

    if (res?.error) {
      const code = res.code ?? "invalid_credentials";
      const mapped = ERROR_MESSAGES[code] ?? ERROR_MESSAGES.invalid_credentials;
      setServerError(mapped[locale]);
      return;
    }

    const session = await getSession();
    const role = (session?.user as { role?: string } | undefined)?.role;
    router.push(role === "admin" || isAdminMode ? "/admin" : "/reporter");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background px-4 py-6">
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-2">
        <Link
          href="/signup"
          className="text-sm font-medium text-primary hover:underline"
        >
          {t.signup}
        </Link>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLocale(locale === "hi" ? "en" : "hi")}
          >
            <Languages className="h-4 w-4" />
            <span>{locale === "hi" ? "EN" : "हिं"}</span>
          </Button>
          <Button type="button" variant="outline" size="icon" onClick={toggleTheme}>
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-md my-auto py-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground text-2xl font-bold shadow-md">
            M
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            <span className="text-primary">My</span>{" "}
            <span className="text-accent">Portal</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.tagline}</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              {isAdminMode
                ? locale === "hi"
                  ? "एडमिन लॉगिन"
                  : "Admin Login"
                : t.login}
            </CardTitle>
            {isAdminMode && (
              <p className="text-xs text-muted-foreground">
                {locale === "hi"
                  ? "एडमिन मोबाइल नंबर और पासवर्ड दर्ज करें।"
                  : "Enter your Admin mobile number and password."}
              </p>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {isSessionExpired && !serverError && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-600 dark:text-amber-300">
                  {locale === "hi"
                    ? "8 घंटे की समय-सीमा पूरी होने पर सत्र स्वतः लॉगआउट हो गया है। कृपया पुनः लॉगिन करें।"
                    : "Your 8-hour session has expired. Please log in again."}
                </div>
              )}
              {serverError && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                  {serverError}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="mobile">{t.mobile}</Label>
                <Input
                  id="mobile"
                  type="tel"
                  inputMode="numeric"
                  placeholder={t.mobilePlaceholder}
                  {...register("mobile")}
                />
                {errors.mobile && (
                  <p className="text-xs text-destructive">{errors.mobile.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">
                  {locale === "hi"
                    ? `${t.password} / 8h सिंगल-टाइम कोड`
                    : `${t.password} / 8h One-Time Code`}
                </Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-xs text-destructive">{errors.password.message}</p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? t.saving : t.login}
              </Button>
            </form>

            {!isAdminMode && (
              <div className="mt-5 border-t border-border pt-4 text-center text-sm">
                <span className="text-muted-foreground">
                  {locale === "hi" ? "नए मेंबर हैं? " : "New member? "}
                </span>
                <Link href="/signup" className="font-semibold text-primary hover:underline">
                  {t.signup}
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <footer className="text-center text-xs text-muted-foreground">
        {t.scalevoCredit}
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginFormInner />
    </Suspense>
  );
}
