"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Languages, UserPlus } from "lucide-react";
import { reporterSignupSchema } from "@/lib/validation/auth";
import { useApp } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { z } from "zod";

type SignupForm = z.input<typeof reporterSignupSchema>;

export default function SignupPage() {
  const { locale, setLocale, t } = useApp();
  const [serverError, setServerError] = useState<string | null>(null);
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupForm>({
    resolver: zodResolver(reporterSignupSchema),
    defaultValues: {
      name: "",
      mobile: "",
      password: "",
      cityArea: "",
      address: "",
      email: "",
    },
  });

  const onSubmit = async (values: SignupForm) => {
    setServerError(null);
    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setServerError(data.error ?? "Signup failed");
      return;
    }
    setCreatedCode(data.reporterCode);
  };

  return (
    <div className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto flex w-full max-w-lg justify-between items-center mb-6">
        <Link href="/login" className="text-sm font-medium text-primary hover:underline">
          ← {t.login}
        </Link>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setLocale(locale === "hi" ? "en" : "hi")}
        >
          <Languages className="h-4 w-4" />
          <span>{locale === "hi" ? "EN" : "हिं"}</span>
        </Button>
      </div>

      <div className="mx-auto w-full max-w-lg">
        {createdCode ? (
          <Card>
            <CardContent className="py-10 text-center space-y-4">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
              <h2 className="text-xl font-bold">{t.pendingApprovalTitle}</h2>
              <p className="text-sm text-muted-foreground">{t.pendingApprovalDesc}</p>
              <div className="rounded-lg bg-muted px-4 py-2 text-sm font-mono font-semibold">
                Reporter ID: {createdCode}
              </div>
              <Link href="/login" className="inline-block">
                <Button>{t.login}</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-accent" />
                {t.signup}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                {serverError && (
                  <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                    {serverError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="name">{t.fullName}</Label>
                  <Input id="name" {...register("name")} />
                  {errors.name && (
                    <p className="text-xs text-destructive">{errors.name.message}</p>
                  )}
                </div>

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
                  <Label htmlFor="password">{t.password}</Label>
                  <Input id="password" type="password" {...register("password")} />
                  <p className="text-xs text-muted-foreground">
                    {locale === "hi"
                      ? "कम से कम 8 अक्षर, एक बड़ा अक्षर, एक छोटा अक्षर और एक अंक।"
                      : "Min 8 chars with uppercase, lowercase, and a number."}
                  </p>
                  {errors.password && (
                    <p className="text-xs text-destructive">{errors.password.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cityArea">{t.cityArea}</Label>
                  <Input id="cityArea" {...register("cityArea")} />
                  {errors.cityArea && (
                    <p className="text-xs text-destructive">{errors.cityArea.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="address">{t.address}</Label>
                  <Textarea id="address" rows={2} {...register("address")} />
                  {errors.address && (
                    <p className="text-xs text-destructive">{errors.address.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email">{t.emailOptional}</Label>
                  <Input id="email" type="email" {...register("email")} />
                  {errors.email && (
                    <p className="text-xs text-destructive">{errors.email.message}</p>
                  )}
                </div>

                <Button type="submit" variant="accent" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? t.saving : t.submit}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
