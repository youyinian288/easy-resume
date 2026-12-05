import { ArrowUpRight } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/compat/client";
import { brandName, SITE_CONTACT_EMAIL, SITE_ICP, SITE_OPERATOR } from "@/config/brand";
import { GITHUB_REPO_URL } from "@/config";
import {
  FEATURE_SEO_CATALOG,
  GUIDE_SEO_CATALOG,
  TEMPLATE_SEO_CATALOG,
} from "@/config/seo-catalog";
import { SOLUTION_SEO_CATALOG } from "@/config/seo-solutions";
import Link from "@/lib/link";

export default function Footer() {
  const locale = useLocale();
  const t = useTranslations("home.redesign");
  const isEn = locale === "en";

  return (
    <footer className="landing-footer">
      <div className="landing-shell landing-footer-grid">
        <div className="landing-footer-brand">
          <Link href={`/${locale}`} className="landing-brand">
            <span>{brandName(locale)}</span>
          </Link>
          <p>{t("footer.note")}</p>
          <p>© {SITE_OPERATOR || brandName(locale)}</p>
          <nav aria-label={isEn ? "Site information" : "站点信息"}>
            <ul className="landing-footer-legal">
              <li><Link href={`/${locale}/about`}>{isEn ? "About" : "关于我们"}</Link></li>
              <li><Link href={`/${locale}/privacy`}>{isEn ? "Privacy Policy" : "隐私政策"}</Link></li>
              <li><Link href={`/${locale}/terms`}>{isEn ? "Terms of Use" : "使用条款"}</Link></li>
              {SITE_CONTACT_EMAIL && (
                <li><a href={`mailto:${SITE_CONTACT_EMAIL}`}>{isEn ? "Contact us" : "联系我们"}</a></li>
              )}
            </ul>
          </nav>
          {SITE_ICP && <p><a href="https://beian.miit.gov.cn/">{SITE_ICP}</a></p>}
          {GITHUB_REPO_URL && (
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="landing-footer-source"
            >
              {t("footer.source")}
              <ArrowUpRight size={14} />
            </a>
          )}
        </div>

        <nav
          className="landing-footer-col"
          aria-label={isEn ? "Resume Templates" : "简历模板"}
        >
          <h3>{isEn ? "Resume Templates" : "简历模板"}</h3>
          <ul>
            <li>
              <Link href={`/${locale}/templates`}>
                {isEn ? "All 9 Free Templates" : "全部 9 套免费模板"}
              </Link>
            </li>
            {TEMPLATE_SEO_CATALOG.map((item) => (
              <li key={item.id}>
                <Link href={`/${locale}/templates/${item.id}`}>
                  {item.locales[locale].name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav
          className="landing-footer-col"
          aria-label={isEn ? "Features" : "特色功能"}
        >
          <h3>{isEn ? "Features" : "特色功能"}</h3>
          <ul>
            <li>
              <Link href={`/${locale}/features`}>
                {isEn ? "All features" : "全部功能"}
              </Link>
            </li>
            {FEATURE_SEO_CATALOG.map((item) => (
              <li key={item.slug}>
                <Link href={`/${locale}/features/${item.slug}`}>
                  {item.locales[locale].title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav
          className="landing-footer-col"
          aria-label={isEn ? "Resume Playbooks" : "场景方案"}
        >
          <h3>{isEn ? "By Use Case" : "按场景找方案"}</h3>
          <ul>
            {SOLUTION_SEO_CATALOG.filter((item) =>
              item.locales.includes(locale),
            ).map((item) => (
              <li key={item.slug}>
                <Link href={`/${locale}/${item.slug}`}>
                  {item.content[locale]?.navLabel ?? item.slug}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav
          className="landing-footer-col"
          aria-label={isEn ? "Resume Guides" : "求职指南"}
        >
          <h3>{isEn ? "Resume Guides" : "求职指南"}</h3>
          <ul>
            <li>
              <Link href={`/${locale}/guides`}>
                {isEn ? "All Writing Guides" : "全部求职与写作指南"}
              </Link>
            </li>
            {GUIDE_SEO_CATALOG.map((item) => (
              <li key={item.slug}>
                <Link href={`/${locale}/guides/${item.slug}`}>
                  {item.locales[locale].title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
