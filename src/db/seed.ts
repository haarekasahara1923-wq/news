import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb, users, brandSettings } from "./index";
import { normalizeIndianMobile } from "../lib/validation/auth";

export async function seedDatabase() {
  const db = getDb();

  const adminName = process.env.ADMIN_NAME?.trim() || "Goonj Admin";
  const adminMobileRaw = process.env.ADMIN_MOBILE?.trim() || "";
  const adminPassword = process.env.ADMIN_PASSWORD?.trim() || "";

  if (!adminMobileRaw || !adminPassword) {
    throw new Error("ADMIN_MOBILE and ADMIN_PASSWORD must be set to seed the admin.");
  }

  const adminMobile = normalizeIndianMobile(adminMobileRaw);
  if (!/^[6-9]\d{9}$/.test(adminMobile)) {
    throw new Error("ADMIN_MOBILE must be a valid 10-digit Indian mobile number.");
  }

  const existingAdmin = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.mobile, adminMobile))
    .limit(1);

  if (existingAdmin.length === 0) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await db.insert(users).values({
      name: adminName,
      mobile: adminMobile,
      passwordHash,
      role: "admin",
      status: "active",
      mustChangePassword: true,
      sessionVersion: 1,
    });
    console.log(`Seeded initial admin (${adminMobile}) with forced password change.`);
  } else {
    console.log(`Admin (${adminMobile}) already exists; skipping.`);
  }

  const existingBrand = await db.select({ id: brandSettings.id }).from(brandSettings).limit(1);
  if (existingBrand.length === 0) {
    await db.insert(brandSettings).values({
      channelName: "Goonj",
      tagline: "सच की गूंज",
      primaryColor: "#1D4ED8",
      accentColor: "#F97316",
      fontFamily: "Noto Sans Devanagari",
    });
    console.log("Seeded default Goonj brand settings.");
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => {
      console.log("Seed completed.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
