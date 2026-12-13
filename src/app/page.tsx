import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getVerifiedUser } from "@/lib/auth-guard";

export const instant = false;

export default async function HomePage() {
  await connection();
  const user = await getVerifiedUser().catch(() => null);

  if (user?.role === "admin") {
    redirect("/admin");
  }
  if (user?.role === "reporter") {
    redirect("/reporter");
  }

  redirect("/login");
}
