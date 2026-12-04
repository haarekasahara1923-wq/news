import fs from "node:fs";
import path from "node:path";

const isProd = process.env.VERCEL_ENV === "production";
const flag = process.env.NEXT_PUBLIC_ENABLE_POLOTNO_TRIAL === "true";

if (isProd && flag) {
  console.error(
    "ERROR: NEXT_PUBLIC_ENABLE_POLOTNO_TRIAL=true is forbidden in production!"
  );
  process.exit(1);
}

const pkgPath = path.join(process.cwd(), "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));

if (pkg.dependencies && "polotno" in pkg.dependencies) {
  console.error("ERROR: polotno must not be in production dependencies!");
  process.exit(1);
}

console.log("Polotno production guard passed: no Polotno SDK in production bundle.");
