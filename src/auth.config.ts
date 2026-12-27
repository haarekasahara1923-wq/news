import type { NextAuthConfig } from "next-auth";

export type AppRole = "admin" | "reporter";
export type AppUserStatus = "pending" | "active" | "blocked" | "rejected";

export const SESSION_MAX_AGE_SEC = 8 * 60 * 60; // 8 hours
export const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_SEC * 1000;

declare module "next-auth" {
  interface User {
    id: string;
    name: string;
    mobile: string;
    role: AppRole;
    status: AppUserStatus;
    sessionVersion: number;
    mustChangePassword: boolean;
  }

  interface Session {
    expiresAt?: number;
    expired?: boolean;
    user: {
      id: string;
      name: string;
      mobile: string;
      role: AppRole;
      status: AppUserStatus;
      sessionVersion: number;
      mustChangePassword: boolean;
    };
  }
}

export const authConfig: NextAuthConfig = {
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SEC,
  },
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.mobile = user.mobile;
        token.role = user.role;
        token.status = user.status;
        token.sessionVersion = user.sessionVersion;
        token.mustChangePassword = user.mustChangePassword;
        token.loginAt = Date.now();
        token.expired = false;
      }
      if (
        typeof token.loginAt === "number" &&
        Date.now() - token.loginAt > SESSION_MAX_AGE_MS
      ) {
        token.expired = true;
      }
      if (trigger === "update" && session) {
        if (typeof session.mustChangePassword === "boolean") {
          token.mustChangePassword = session.mustChangePassword;
        }
        if (typeof session.sessionVersion === "number") {
          token.sessionVersion = session.sessionVersion;
        }
      }
      return token;
    },
    async session({ session, token }) {
      const loginAt =
        typeof token.loginAt === "number" ? token.loginAt : Date.now();
      const expiresAt = loginAt + SESSION_MAX_AGE_MS;
      const isExpired = Boolean(token.expired) || Date.now() > expiresAt;
      session.expiresAt = expiresAt;
      session.expired = isExpired;
      if (session.user) {
        session.user.id = String(token.id ?? "");
        session.user.name = String(token.name ?? "");
        session.user.mobile = String(token.mobile ?? "");
        session.user.role = (token.role as AppRole) ?? "reporter";
        session.user.status = (token.status as AppUserStatus) ?? "pending";
        session.user.sessionVersion = Number(token.sessionVersion ?? 1);
        session.user.mustChangePassword = Boolean(token.mustChangePassword);
      }
      return session;
    },
  },
  providers: [],
};
