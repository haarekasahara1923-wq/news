import { asc, desc, eq } from "drizzle-orm";
import { brandSettings, galleryItems, getDb, sitePages } from "@/db";

export interface SitePageData {
  slug: "home" | "about" | "contact";
  title: string;
  subtitle: string;
  heroImageUrl: string;
  body: string;
  extraJson: Record<string, unknown>;
}

export const DEFAULT_SITE_PAGES: Record<"home" | "about" | "contact", SitePageData> = {
  home: {
    slug: "home",
    title: "सच की गूंज — हर शहर, हर गाँव की आवाज़",
    subtitle:
      "गूंज न्यूज़ स्टूडियो एक विश्वसनीय डिजिटल न्यूज़ रूम है जहाँ ग्राउंड रिपोर्टर्स की तथ्य-आधारित ख़बरें, वीडियो और बुलेटिन सीधे आप तक पहुँचते हैं।",
    heroImageUrl: "/images/hero-newsroom.svg",
    body: "हमारी संपादकीय टीम हर ख़बर को प्रकाशित करने से पहले तथ्यों, स्रोतों और कानूनी दिशानिर्देशों की पूरी जांच करती है। YouTube, Instagram और Facebook पर तेज़, सटीक और संवेदनशील पत्रकारिता के लिए गूंज से जुड़ें।",
    extraJson: {
      badgeText: "Goonj News Network",
      ctaPrimary: "गैलरी देखें",
      ctaSecondary: "रिपोर्टर बनें",
      highlights: [
        {
          title: "तथ्य-आधारित रिपोर्टिंग",
          desc: "हर समाचार को 5W (क्या, कहाँ, कब, कौन, स्रोत) जांच के बाद ही प्रसारित किया जाता है।",
        },
        {
          title: "ग्राउंड रिपोर्टर्स नेटवर्क",
          desc: "ज़मीनी स्तर से सीधी तस्वीरें, वीडियो और ऑडियो बाइट्स।",
        },
        {
          title: "मल्टी-प्लेटफ़ॉर्म बुलेटिन",
          desc: "YouTube, Instagram Reels और Facebook के लिए उच्च-गुणवत्ता वाले वीडियो व फ़्लायर।",
        },
      ],
    },
  },
  about: {
    slug: "about",
    title: "हमारे बारे में — गूंज न्यूज़ (About Goonj)",
    subtitle:
      "निष्पक्ष, सटीक और जन-सरोकार से जुड़ी क्षेत्रीय पत्रकारिता के लिए समर्पित डिजिटल न्यूज़ नेटवर्क।",
    heroImageUrl: "/images/about-studio.svg",
    body: "गूंज न्यूज़ की स्थापना स्थानीय मुद्दों, प्रशासनिक जवाबदेही, शिक्षा, रोज़गार, मौसम और समाज की सकारात्मक कहानियों को प्रमुखता से सामने लाने के उद्देश्य से की गई है।\n\nहमारे सत्यापित रिपोर्टर ज़मीनी हकीकत को बिना किसी सनसनी या पक्षपात के प्रस्तुत करते हैं। प्रत्येक समाचार को प्रकाशन से पहले संपादकीय डेस्क द्वारा जांचा जाता है।",
    extraJson: {
      missionTitle: "हमारा मिशन",
      missionText:
        "हर नागरिक तक सटीक, सत्यापित और सम्मानजनक भाषा में समाचार पहुँचाना।",
      values: [
        "सत्यता और स्रोत सत्यापन",
        "गोपनीयता और बाल/पीड़ित सुरक्षा",
        "सरल और स्पष्ट हिंदी पत्रकारिता",
      ],
    },
  },
  contact: {
    slug: "contact",
    title: "संपर्क करें — गूंज न्यूज़ डेस्क (Contact Us)",
    subtitle:
      "ख़बर भेजने, रिपोर्टर पंजीकरण, विज्ञापन या संपादकीय सुझाव के लिए हमसे संपर्क करें।",
    heroImageUrl: "/images/contact-desk.svg",
    body: "यदि आपके पास कोई जनहित से जुड़ी ख़बर, दस्तावेज़ या सुझाव है, तो आप नीचे दिए गए माध्यमों से हमारे न्यूज़ डेस्क से जुड़ सकते हैं।",
    extraJson: {
      phone: "+91 89626 78915",
      email: "desk@goonjnews.in",
      address: "गूंज न्यूज़ स्टूडियो, मुख्य मीडिया सेंटर, भारत",
      hours: "सोमवार – रविवार: सुबह 8:00 बजे से रात 10:00 बजे तक",
    },
  },
};

export async function getSitePage(
  slug: "home" | "about" | "contact"
): Promise<SitePageData> {
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(sitePages)
      .where(eq(sitePages.slug, slug))
      .limit(1);

    if (!row) return DEFAULT_SITE_PAGES[slug];

    return {
      slug,
      title: row.title || DEFAULT_SITE_PAGES[slug].title,
      subtitle: row.subtitle ?? DEFAULT_SITE_PAGES[slug].subtitle,
      heroImageUrl: row.heroImageUrl || DEFAULT_SITE_PAGES[slug].heroImageUrl,
      body: row.body ?? DEFAULT_SITE_PAGES[slug].body,
      extraJson:
        row.extraJson && Object.keys(row.extraJson).length > 0
          ? row.extraJson
          : DEFAULT_SITE_PAGES[slug].extraJson,
    };
  } catch {
    return DEFAULT_SITE_PAGES[slug];
  }
}

export async function getAllSitePages(): Promise<SitePageData[]> {
  return Promise.all([
    getSitePage("home"),
    getSitePage("about"),
    getSitePage("contact"),
  ]);
}

export async function getPublishedGallery(limit = 60) {
  try {
    const db = getDb();
    return await db
      .select()
      .from(galleryItems)
      .where(eq(galleryItems.isPublished, true))
      .orderBy(asc(galleryItems.sortOrder), desc(galleryItems.createdAt))
      .limit(limit);
  } catch {
    return [];
  }
}

export async function getPublicBrand() {
  try {
    const db = getDb();
    const [brand] = await db.select().from(brandSettings).limit(1);
    return brand ?? null;
  } catch {
    return null;
  }
}
