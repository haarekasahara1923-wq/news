import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.myportal.studio",
  appName: "My Portal",
  webDir: "android-www",
  server: {
    url: "https://news-nine-sable.vercel.app",
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
