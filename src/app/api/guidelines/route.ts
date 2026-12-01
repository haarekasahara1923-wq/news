import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth-guard";
import { getDb, guidelines } from "@/db";

export const DEFAULT_GUIDELINES = [
  {
    slug: "sexual-offence-victim",
    titleHi: "यौन अपराध पीड़ित की पहचान गुप्त रखना (कठोर प्रतिबंध)",
    titleEn: "Sexual Offence Victim Identity Protection (Hard Block)",
    contentHi:
      "भारतीय कानून (BNS धारा 72 / POCSO) के तहत यौन अपराध के पीड़ित का नाम, चेहरा, पता या पहचान उजागर करना सख्त वर्जित है।",
    sourceLinks: ["https://www.indiacode.nic.in/"],
  },
  {
    slug: "minor-identity",
    titleHi: "नाबालिग पीड़ित या आरोपी की पहचान (कठोर प्रतिबंध)",
    titleEn: "Minor Victim or Accused Identity (Hard Block)",
    contentHi:
      "किशोर न्याय अधिनियम (JJ Act) और POCSO के तहत किसी भी नाबालिग पीड़ित या आरोपी का चेहरा, नाम, स्कूल या पता दिखाना वर्जित है।",
    sourceLinks: ["https://wcd.nic.in/"],
  },
  {
    slug: "graphic-violence",
    titleHi: "हिंसा, शव या विचलित करने वाले दृश्य",
    titleEn: "Graphic Violence or Dead Bodies",
    contentHi:
      "रक्तपात, शव या गंभीर चोट के दृश्यों को धुंधला (Blur) करें और संवेदनशील भाषा का प्रयोग करें।",
    sourceLinks: ["https://presscouncil.nic.in/"],
  },
  {
    slug: "defamation-allegations",
    titleHi: "अपुष्ट आरोप और मानहानि",
    titleEn: "Unverified Allegations & Defamation",
    contentHi:
      "किसी भी व्यक्ति पर अपुष्ट आरोप को तथ्य के रूप में न दिखाएं। 'आरोप है' या 'पुलिस के अनुसार' जैसे स्पष्ट स्रोत का उल्लेख करें।",
    sourceLinks: ["https://presscouncil.nic.in/"],
  },
  {
    slug: "communal-harmony",
    titleHi: "सांप्रदायिक और संवेदनशील सामग्री",
    titleEn: "Communal & Sensitive Content",
    contentHi:
      "ऐसी कोई भी भाषा या दृश्य प्रसारित न करें जो किसी धर्म, जाति या समुदाय के प्रति नफरत या तनाव फैलाए।",
    sourceLinks: ["https://mib.gov.in/"],
  },
  {
    slug: "privacy-pii",
    titleHi: "निजी जानकारी, नंबर प्लेट और पता",
    titleEn: "Private Data, Number Plates & Addresses",
    contentHi:
      "निजी मोबाइल नंबर, घर का पता, बैंक विवरण या वाहन नंबर प्लेट को आवश्यकतानुसार ब्लर करें।",
    sourceLinks: ["https://www.meity.gov.in/"],
  },
  {
    slug: "election-mcc",
    titleHi: "चुनाव और आदर्श आचार संहिता",
    titleEn: "Election & Model Code of Conduct",
    contentHi:
      "चुनाव के दौरान निष्पक्ष रिपोर्टिंग करें और साइलेंस पीरियड / आचार संहिता के नियमों का पालन करें।",
    sourceLinks: ["https://eci.gov.in/"],
  },
  {
    slug: "copyright-media",
    titleHi: "कॉपीराइट और स्रोतों का सम्मान",
    titleEn: "Copyright & Attribution",
    contentHi:
      "केवल अपने रिपोर्टर द्वारा भेजे गए या लाइसेंस प्राप्त मीडिया और संगीत का उपयोग करें।",
    sourceLinks: ["https://copyright.gov.in/"],
  },
];

async function ensureDefaultGuidelines() {
  const db = getDb();
  const existing = await db.select().from(guidelines).orderBy(asc(guidelines.slug));
  if (existing.length > 0) return existing;

  for (const g of DEFAULT_GUIDELINES) {
    await db
      .insert(guidelines)
      .values(g)
      .onConflictDoNothing({ target: guidelines.slug });
  }
  return db.select().from(guidelines).orderBy(asc(guidelines.slug));
}

export async function GET() {
  try {
    await requireApiUser("admin");
    const rows = await ensureDefaultGuidelines();
    return NextResponse.json({ guidelines: rows });
  } catch {
    return NextResponse.json({ error: "Failed to load guidelines" }, { status: 500 });
  }
}

const upsertGuidelineSchema = z.object({
  slug: z.string().trim().min(2).max(80),
  titleHi: z.string().trim().min(2).max(200),
  titleEn: z.string().trim().min(2).max(200),
  contentHi: z.string().trim().min(5).max(4000),
  sourceLinks: z.array(z.string().url()).default([]),
});

export async function PUT(req: Request) {
  try {
    const admin = await requireApiUser("admin");
    const body = await req.json();
    const parsed = upsertGuidelineSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid guideline data" }, { status: 400 });
    }

    const db = getDb();
    const { slug, titleHi, titleEn, contentHi, sourceLinks } = parsed.data;
    const [existing] = await db
      .select({ id: guidelines.id })
      .from(guidelines)
      .where(eq(guidelines.slug, slug))
      .limit(1);

    if (existing) {
      await db
        .update(guidelines)
        .set({
          titleHi,
          titleEn,
          contentHi,
          sourceLinks,
          lastReviewedAt: new Date(),
          updatedBy: admin.id,
          updatedAt: new Date(),
        })
        .where(eq(guidelines.id, existing.id));
    } else {
      await db.insert(guidelines).values({
        slug,
        titleHi,
        titleEn,
        contentHi,
        sourceLinks,
        updatedBy: admin.id,
      });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to save guideline" }, { status: 500 });
  }
}
