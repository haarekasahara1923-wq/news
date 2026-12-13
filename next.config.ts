import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: [
    "remotion",
    "@remotion/bundler",
    "@remotion/renderer",
  ],
  outputFileTracingIncludes: {
    "/api/video-projects/[id]/export": ["./.remotion-bundle/**/*"],
    "/api/render": ["./.remotion-bundle/**/*"],
    "/api/render/[jobId]": ["./.remotion-bundle/**/*"],
    "/api/render/batch": ["./.remotion-bundle/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
