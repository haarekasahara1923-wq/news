import { cookies } from "next/headers";
import { dictionaries, type Dictionary, type Locale } from "./dictionaries";

export async function getServerLocale(): Promise<Locale> {
  try {
    const store = await cookies();
    const val = store.get("goonj_locale")?.value;
    if (val === "en" || val === "hi") return val;
  } catch {
    // Ignore when called outside request context
  }
  return "hi";
}

export async function getServerI18n(): Promise<{
  locale: Locale;
  t: Dictionary;
}> {
  const locale = await getServerLocale();
  return { locale, t: dictionaries[locale] };
}
