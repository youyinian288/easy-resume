import { useEffect, useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { useLocation } from "@tanstack/react-router";
import { useTranslations } from "@/i18n/compat/client";
import { useLocaleSwitch } from "@/hooks/useLocaleSwitch";
import { replacePathLocale } from "@/i18n/runtime";
import Link from "@/lib/link";
import Logo from "@/components/shared/Logo";
import { brandName, HAS_GITHUB_REPO } from "@/config/brand";
import { LandingGitHubStars } from "./LandingGitHubStars";
import { ContactPopover } from "@/components/shared/ContactPopover";

export default function LandingHeader() {
  const { locale, switchLocale, isLocaleAvailable } = useLocaleSwitch();
  const t = useTranslations("home.redesign");
  const pathname = useLocation({
    select: (location) => location.pathname,
  });
  const [open, setOpen] = useState(false);

  const nextLocale = locale === "zh" ? "en" : "zh";
  // English-only pages (resume-builder, cv-maker) have no translated twin, so
  // the switch goes to that locale's home instead of a 404.
  const alternateHref = isLocaleAvailable(nextLocale)
    ? replacePathLocale(pathname, nextLocale)
    : `/${nextLocale}`;
  const guidesLabel = locale === "en" ? "Guides" : "求职指南";
  // The pricing block lives on the homepage; keep the anchor local there and
  // point back to the homepage from SEO pages.
  const pricingHref =
    pathname === `/${locale}` ? "#pricing" : `/${locale}#pricing`;

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);

  return (
    <header className="landing-header">
      <a className="landing-skip" href="#main-content">
        {t("nav.skip")}
      </a>
      <div className="landing-nav-shell">
        <Link
          href={`/${locale}`}
          className="landing-brand"
          aria-label={t("nav.home")}
        >
          <Logo size={40} className="landing-brand-logo" />
          <span>{brandName(locale)}</span>
        </Link>
        <nav className="landing-nav-links" aria-label={t("nav.label")}>
          <Link href={`/${locale}/templates`} className="landing-nav-link">
            {t("nav.templates")}
          </Link>
          <Link
            href={`/${locale}/features/markdown-to-resume`}
            className="landing-nav-link"
          >
            {locale === "en" ? "Markdown" : "Markdown 转简历"}
          </Link>
          <Link href={`/${locale}/guides`} className="landing-nav-link">
            {guidesLabel}
          </Link>
          <a href={pricingHref} className="landing-nav-link">
            {t("nav.pricing")}
          </a>
        </nav>
        <div className="landing-header-actions">
          <Link
            href={alternateHref}
            onClick={() => switchLocale(nextLocale)}
            className="landing-icon-button landing-language cursor-pointer"
            aria-label={t("nav.language")}
          >
            {locale === "zh" ? "EN" : "中"}
          </Link>
          <ContactPopover
            renderWrapper={(popover) => (
              <div className="landing-header-github">{popover}</div>
            )}
          />
          {HAS_GITHUB_REPO && (
            <div className="landing-header-github">
              <LandingGitHubStars />
            </div>
          )}
          <Link
            href="/app/dashboard/resumes"
            className="landing-button landing-nav-cta"
          >
            {t("start")}
          </Link>
          <button
            type="button"
            className="landing-icon-button landing-menu-toggle"
            aria-expanded={open}
            aria-controls="landing-menu"
            aria-label={open ? t("nav.close") : t("nav.menu")}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      {open && (
        <nav
          className="landing-mobile-nav"
          id="landing-menu"
          aria-label={t("nav.label")}
        >
          <Link
            href={`/${locale}/templates`}
            className="landing-mobile-link"
            onClick={() => setOpen(false)}
          >
            {t("nav.templates")}
          </Link>
          <Link
            href={`/${locale}/features/markdown-to-resume`}
            className="landing-mobile-link"
            onClick={() => setOpen(false)}
          >
            {locale === "en" ? "Markdown to Resume" : "Markdown 转简历"}
          </Link>
          <Link
            href={`/${locale}/guides`}
            className="landing-mobile-link"
            onClick={() => setOpen(false)}
          >
            {guidesLabel}
          </Link>
          <a
            href={pricingHref}
            className="landing-mobile-link"
            onClick={() => setOpen(false)}
          >
            {t("nav.pricing")}
          </a>
          <ContactPopover />
          {HAS_GITHUB_REPO && <LandingGitHubStars />}
          <Link href="/app/dashboard/resumes" className="landing-button">
            {t("start")}
            <ArrowUpRight size={16} />
          </Link>
        </nav>
      )}
    </header>
  );
}
