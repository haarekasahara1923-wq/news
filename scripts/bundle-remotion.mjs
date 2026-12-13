import path from "node:path";
import fs from "node:fs";
import { bundle } from "@remotion/bundler";

const outDir = path.join(process.cwd(), ".remotion-bundle");
const entryPoint = path.join(process.cwd(), "src", "remotion", "index.ts");

console.log("[bundle-remotion] Bundling Remotion compositions...");
if (fs.existsSync(outDir)) {
  fs.rmSync(outDir, { recursive: true, force: true });
}

await bundle({
  entryPoint,
  outDir,
  webpackOverride: (config) => ({
    ...config,
    devtool: false,
  }),
});

console.log("[bundle-remotion] Done ->", outDir);
