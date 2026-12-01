export type AspectRatio = "9:16" | "16:9" | "1:1" | "4:5";

export function getDimensions(ratio: AspectRatio): { width: number; height: number } {
  switch (ratio) {
    case "9:16":
      return { width: 1080, height: 1920 };
    case "16:9":
      return { width: 1920, height: 1080 };
    case "4:5":
      return { width: 1080, height: 1350 };
    case "1:1":
    default:
      return { width: 1080, height: 1080 };
  }
}

export interface BrandProps {
  channelName: string;
  tagline?: string;
  primaryColor: string;
  accentColor: string;
  logoUrl?: string;
  watermarkUrl?: string;
  phones?: string;
  website?: string;
  socialHandle?: string;
}

export const DEFAULT_BRAND_PROPS: BrandProps = {
  channelName: "Goonj",
  tagline: "सच की गूंज",
  primaryColor: "#1D4ED8",
  accentColor: "#F97316",
  phones: "",
  website: "",
  socialHandle: "@goonjnews",
};

export type FlyerCode =
  | "F1"
  | "F2"
  | "F3"
  | "F4"
  | "F5"
  | "F6"
  | "F7"
  | "F8"
  | "F9"
  | "F10"
  | "F11"
  | "F12";

export const FLYER_CATALOG: Array<{ code: FlyerCode; name: string; nameHi: string }> = [
  { code: "F1", name: "Breaking", nameHi: "ब्रेकिंग न्यूज़" },
  { code: "F2", name: "Big Headline", nameHi: "बड़ी ख़बर" },
  { code: "F3", name: "Photo + 3 Points", nameHi: "फ़ोटो + 3 मुख्य बिंदु" },
  { code: "F4", name: "Two-Photo Collage", nameHi: "दो फ़ोटो कोलाज" },
  { code: "F5", name: "Quote / Statement", nameHi: "बयान / उद्धरण" },
  { code: "F6", name: "Live Update", nameHi: "लाइव अपडेट" },
  { code: "F7", name: "Job / Exam Alert", nameHi: "रोज़गार / परीक्षा अलर्ट" },
  { code: "F8", name: "Weather / Traffic Alert", nameHi: "मौसम / ट्रैफ़िक अलर्ट" },
  { code: "F9", name: "Today's Top 5", nameHi: "आज की टॉप 5 ख़बरें" },
  { code: "F10", name: "Condolence", nameHi: "श्रद्धांजलि" },
  { code: "F11", name: "Greetings / Festival", nameHi: "शुभकामनाएं / पर्व" },
  { code: "F12", name: "Before-After / Impact", nameHi: "पहले-बाद / प्रभाव" },
];

export interface FlyerProps {
  templateCode: FlyerCode;
  aspectRatio: AspectRatio;
  headline: string;
  subheadline?: string;
  points?: string[];
  quote?: string;
  speakerName?: string;
  speakerRole?: string;
  location?: string;
  dateText?: string;
  reporterName?: string;
  showReporterCredit?: boolean;
  imageUrl?: string;
  secondaryImageUrl?: string;
  fitMode?: "fit" | "fill";
  mediaLabel?: "none" | "file_photo" | "symbolic";
  sponsorText?: string;
  qrText?: string;
  brand: BrandProps;
}

export interface VideoV1Props {
  aspectRatio: AspectRatio;
  headline: string;
  tickerText: string;
  location?: string;
  dateText?: string;
  reporterName?: string;
  showReporterCredit?: boolean;
  videoUrl?: string;
  imageUrl?: string;
  voiceoverUrl?: string;
  mediaLabel?: "none" | "file_photo" | "symbolic";
  brand: BrandProps;
}
