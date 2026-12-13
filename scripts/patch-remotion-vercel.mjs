import fs from "node:fs";
import path from "node:path";

const targetPath = path.join(
  process.cwd(),
  "node_modules",
  "@remotion",
  "vercel",
  "dist",
  "esm",
  "index.mjs"
);

if (!fs.existsSync(targetPath)) {
  console.log("[patch-remotion-vercel] Skipping: @remotion/vercel not found.");
  process.exit(0);
}

let src = fs.readFileSync(targetPath, "utf8");
let changed = false;

// 1. Replace dnf-only installSystemDependencies with dnf + apt-get auto-detection
const oldSysInstall = `  const sysInstallCmd = await sandbox.runCommand({
    cmd: "sudo",
    args: [
      "dnf",
      "install",
      "-y",
      "nss",
      "atk",
      "at-spi2-atk",
      "cups-libs",
      "libdrm",
      "libXcomposite",
      "libXdamage",
      "libXrandr",
      "mesa-libgbm",
      "alsa-lib",
      "pango",
      "gtk3",
      "patchelf",
      "zstd",
      "binutils"
    ],
    detached: true
  });`;

const newSysInstall = `  const sysInstallScript = \`
if command -v dnf >/dev/null 2>&1; then
  sudo dnf install -y nss atk at-spi2-atk cups-libs libdrm libXcomposite libXdamage libXrandr mesa-libgbm alsa-lib pango gtk3 patchelf zstd binutils
elif command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libdbus-1-3 libxcomposite1 libxdamage1 libxrandr2 libxshmfence1 libxkbcommon0 libxfixes3 libxcb1 libx11-xcb1 libexpat1 libgbm1 libpango-1.0-0 libgtk-3-0 fonts-noto-core ca-certificates patchelf zstd binutils
  (sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libasound2t64 || sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libasound2 || true)
else
  echo "Neither dnf nor apt-get found" >&2
  exit 1
fi
\`;
  const sysInstallCmd = await sandbox.runCommand({
    cmd: "bash",
    args: ["-c", sysInstallScript],
    detached: true
  });`;

if (src.includes(oldSysInstall)) {
  src = src.replace(oldSysInstall, newSysInstall);
  changed = true;
}

// 2. Skip glibc 2.35 patchelf if system glibc is already >= 2.35 (e.g. Ubuntu 24.04)
const oldGlibcDownload = `# Download and extract glibc 2.35 from Ubuntu 22.04`;
const newGlibcDownload = `GLIBC_VER="$(ldd --version 2>&1 | head -n1 | grep -oE '[0-9]+\\.[0-9]+' | tail -1 || echo '0.0')"
if awk "BEGIN {exit !($GLIBC_VER >= 2.35)}"; then
  echo "[patch-compositor] System glibc $GLIBC_VER >= 2.35, skipping patchelf."
  exit 0
fi

# Download and extract glibc 2.35 from Ubuntu 22.04`;

if (src.includes(oldGlibcDownload) && !src.includes("skipping patchelf")) {
  src = src.replace(oldGlibcDownload, newGlibcDownload);
  changed = true;
}

// 3. Fallback to npm if pnpm is unavailable in the sandbox
const oldPnpm = `  const installCmd = await sandbox.runCommand({
    cmd: "pnpm",
    args: [
      "i",
      \`@remotion/renderer@\${VERSION}\`,
      \`@remotion/compositor-linux-x64-gnu@\${VERSION}\`,
      \`@vercel/blob\`
    ],
    detached: true
  });`;

const newPnpm = `  const installCmd = await sandbox.runCommand({
    cmd: "bash",
    args: [
      "-c",
      \`if command -v pnpm >/dev/null 2>&1; then pnpm i @remotion/renderer@\${VERSION} @remotion/compositor-linux-x64-gnu@\${VERSION} @vercel/blob; else npm install --no-save @remotion/renderer@\${VERSION} @remotion/compositor-linux-x64-gnu@\${VERSION} @vercel/blob; fi\`
    ],
    detached: true
  });`;

if (src.includes(oldPnpm)) {
  src = src.replace(oldPnpm, newPnpm);
  changed = true;
}

// 4. Use sandbox-cwd-relative progress.json & sandbox.cwd/remotion-bundle (Sandbox v5 cwd is not /vercel/sandbox)
if (src.includes('"/vercel/sandbox/progress.json"')) {
  src = src.replaceAll('"/vercel/sandbox/progress.json"', '"progress.json"');
  changed = true;
}
if (src.includes("`/vercel/sandbox/${REMOTION_SANDBOX_BUNDLE_DIR}`")) {
  src = src.replaceAll(
    "`/vercel/sandbox/${REMOTION_SANDBOX_BUNDLE_DIR}`",
    "`${sandbox.cwd}/${REMOTION_SANDBOX_BUNDLE_DIR}`"
  );
  changed = true;
}

if (changed) {
  fs.writeFileSync(targetPath, src, "utf8");
  console.log("[patch-remotion-vercel] Patched @remotion/vercel for Ubuntu/Debian & AL2023 sandboxes.");
} else {
  console.log("[patch-remotion-vercel] Already patched.");
}
