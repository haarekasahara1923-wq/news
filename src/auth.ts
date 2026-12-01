import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { and, eq, isNull } from "drizzle-orm";
import { authConfig } from "./auth.config";
import { getDb, users } from "./db";
import { loginSchema } from "./lib/validation/auth";
import {
  clearFailedLogins,
  isLoginLocked,
  recordFailedLogin,
} from "./lib/redis";

class AccountStatusError extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Mobile & Password",
      credentials: {
        mobile: { label: "Mobile", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
          throw new AccountStatusError("invalid_input");
        }

        const { mobile, password } = parsed.data;

        if (await isLoginLocked(mobile)) {
          throw new AccountStatusError("locked_out");
        }

        const db = getDb();
        const [user] = await db
          .select()
          .from(users)
          .where(and(eq(users.mobile, mobile), isNull(users.deletedAt)))
          .limit(1);

        if (!user) {
          await recordFailedLogin(mobile);
          throw new AccountStatusError("invalid_credentials");
        }

        const validPassword = await bcrypt.compare(password, user.passwordHash);
        if (!validPassword) {
          await recordFailedLogin(mobile);
          throw new AccountStatusError("invalid_credentials");
        }

        if (user.status === "pending") {
          throw new AccountStatusError("account_pending");
        }
        if (user.status === "blocked") {
          throw new AccountStatusError("account_blocked");
        }
        if (user.status === "rejected") {
          throw new AccountStatusError("account_rejected");
        }

        await clearFailedLogins(mobile);
        await db
          .update(users)
          .set({ lastLoginAt: new Date(), updatedAt: new Date() })
          .where(eq(users.id, user.id));

        return {
          id: user.id,
          name: user.name,
          mobile: user.mobile,
          role: user.role,
          status: user.status,
          sessionVersion: user.sessionVersion,
          mustChangePassword: user.mustChangePassword,
        };
      },
    }),
  ],
});
