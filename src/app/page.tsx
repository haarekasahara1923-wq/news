import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth-guard";

export const instant = false;

export default async function HomePage() {
  const user = await getVerifiedUser();
  if (!user) {
    redirect("/login");
  }
  if (user.mustChangePassword) {
    redirect("/change-password");
  }
  redirect(user.role === "admin" ? "/admin" : "/reporter");
}
