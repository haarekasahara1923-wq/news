import { z } from "zod";

/**
 * Normalizes an Indian mobile number by stripping whitespace, +91, 91, or leading 0.
 */
export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export const indianMobileSchema = z
  .string()
  .trim()
  .transform(normalizeIndianMobile)
  .refine((val) => /^[6-9]\d{9}$/.test(val), {
    message: "Enter a valid 10-digit Indian mobile number starting with 6-9",
  });

export const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters")
  .refine((val) => /[A-Z]/.test(val), "Password must contain at least one uppercase letter")
  .refine((val) => /[a-z]/.test(val), "Password must contain at least one lowercase letter")
  .refine((val) => /\d/.test(val), "Password must contain at least one number");

export const loginSchema = z.object({
  mobile: indianMobileSchema,
  password: z.string().min(1, "Password is required"),
});

export const reporterSignupSchema = z.object({
  name: z.string().trim().min(2, "Full name is required").max(80),
  mobile: indianMobileSchema,
  password: strongPasswordSchema,
  cityArea: z.string().trim().min(2, "City / Area is required").max(100),
  address: z.string().trim().min(5, "Address is required").max(300),
  email: z
    .string()
    .trim()
    .email("Invalid email address")
    .optional()
    .or(z.literal("")),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });
