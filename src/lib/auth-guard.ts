import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/auth";
import type { AppRole } from "@/auth.config";
import { getDb, users } from "@/db";

export interface AuthenticatedUser {
  id: string;
  name: string;
  mobile: string;
  role: AppRole;
  status: "active";
  sessionVersion: number;
  mustChangePassword: boolean;
}

/**
 * Verifies the current session against Neon PostgreSQL on every protected request.
 * Ensures blocked/rejected users or invalidated sessions are rejected immediately.
 */
export async function getVerifiedUser(): Promise<AuthenticatedUser | null> {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }
  if (
    session.expired ||
    (typeof session.expiresAt === "number" && Date.now() > session.expiresAt)
  ) {
    return null;
  }

  const db = getDb();
  const [dbUser] = await db
    .select({
      id: users.id,
      name: users.name,
      mobile: users.mobile,
      role: users.role,
      status: users.status,
      sessionVersion: users.sessionVersion,
      mustChangePassword: users.mustChangePassword,
    })
    .from(users)
    .where(and(eq(users.id, session.user.id), isNull(users.deletedAt)))
    .limit(1);

  if (!dbUser) return null;
  if (dbUser.status !== "active") return null;
  if (dbUser.sessionVersion !== session.user.sessionVersion) return null;

  return {
    ...dbUser,
    status: "active",
  };
}

/**
 * Page/Server-Component guard: redirects to /login, /change-password, or home if unauthorized.
 */
export async function requirePageUser(
  requiredRole?: AppRole,
  options?: { allowPasswordChange?: boolean }
): Promise<AuthenticatedUser> {
  const user = await getVerifiedUser();
  if (!user) {
    redirect("/login");
  }
  if (user.mustChangePassword && !options?.allowPasswordChange) {
    redirect("/change-password");
  }
  if (requiredRole && user.role !== requiredRole) {
    redirect(user.role === "admin" ? "/admin" : "/reporter");
  }
  return user;
}

/**
 * API / Server Action guard: throws typed error instead of redirecting.
 */
export async function requireApiUser(requiredRole?: AppRole): Promise<AuthenticatedUser> {
  const user = await getVerifiedUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  if (requiredRole && user.role !== requiredRole) {
    throw new Error("FORBIDDEN");
  }
  return user;
}
