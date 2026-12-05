import { defaultLocale, locales, Locale } from "./config";

const localeSet = new Set(locales);

export function isSupportedLocale(value: string): value is Locale {
  return localeSet.has(value as Locale);
}

export function getLocaleFromPathname(pathname: string): Locale | null {
  const firstSegment = pathname.split("/").filter(Boolean)[0];
  if (!firstSegment) {
    return null;
  }
  return isSupportedLocale(firstSegment) ? firstSegment : null;
}

export function parseCookieLocale(cookieHeader: string | null | undefined): Locale | null {
  if (!cookieHeader) return null;
  const cookieLocale = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((row) => row.startsWith("NEXT_LOCALE="))
    ?.split("=")[1];

  return cookieLocale && isSupportedLocale(cookieLocale) ? cookieLocale : null;
}

export function detectLocaleFromAcceptLanguage(
  acceptLanguage: string | null | undefined,
): Locale {
  if (!acceptLanguage) return "en";

  const weighted = acceptLanguage
    .split(",")
    .map((part) => {
      const [rawTag, ...params] = part.trim().split(";");
      const tag = rawTag.trim().toLowerCase();
      const qParam = params.find((p) => p.trim().startsWith("q="));
      const q = qParam ? Number.parseFloat(qParam.trim().slice(2)) : 1;
      return { tag, q: Number.isFinite(q) ? q : 0 };
    })
    .filter((entry) => entry.tag.length > 0 && entry.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const { tag } of weighted) {
    if (tag === "zh" || tag.startsWith("zh-")) return "zh";
    if (tag === "en" || tag.startsWith("en-")) return "en";
  }

  return "en";
}

export function detectLocaleFromHeaders(
  cookieHeader: string | null | undefined,
  acceptLanguage: string | null | undefined,
): Locale {
  return (
    parseCookieLocale(cookieHeader) ??
    detectLocaleFromAcceptLanguage(acceptLanguage)
  );
}

export function getPreferredLocale(pathname: string): Locale {
  const localeFromPath = getLocaleFromPathname(pathname);
  if (localeFromPath) {
    return localeFromPath;
  }

  if (typeof document !== "undefined") {
    const cookieLocale = parseCookieLocale(document.cookie);
    if (cookieLocale) {
      return cookieLocale;
    }
  }

  if (typeof navigator !== "undefined") {
    const browserLanguages =
      Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages.join(",")
        : navigator.language;
    if (browserLanguages) {
      return detectLocaleFromAcceptLanguage(browserLanguages);
    }
  }

  return defaultLocale;
}

export function replacePathLocale(pathname: string, locale: Locale): string {
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length > 0 && isSupportedLocale(segments[0])) {
    segments[0] = locale;
    return `/${segments.join("/")}`;
  }

  return `/${locale}`;
}
