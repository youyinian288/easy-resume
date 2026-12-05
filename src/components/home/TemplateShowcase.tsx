import { useState } from "react";
import { ArrowUpRight, Expand } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/compat/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import Link from "@/lib/link";
import { TEMPLATE_SNAPSHOT_MANIFEST } from "@/generated/templateSnapshotManifest";

const templates = ["classic", "minimalist", "editorial", "swiss"] as const;
type Template = (typeof templates)[number];
export default function TemplateShowcase() {
  const locale = useLocale();
  const t = useTranslations("home.redesign");
  const resolvedLocale = locale === "en" ? "en" : "zh";
  const versionParam = encodeURIComponent(TEMPLATE_SNAPSHOT_MANIFEST.generatedAt);
  const coverUrl = (name: Template) =>
    `/landing/${resolvedLocale}-${name}.webp?v=${versionParam}`;
  const coverThumbUrl = (name: Template) =>
    `/landing/${resolvedLocale}-${name}-400w.webp?v=${versionParam}`;
  const coverSrcSet = (name: Template) =>
    `${coverThumbUrl(name)} 400w, ${coverUrl(name)} 800w`;
  const coverPlaceholder = (name: Template) =>
    TEMPLATE_SNAPSHOT_MANIFEST.placeholders?.[resolvedLocale]?.[name];
  const [selected, setSelected] = useState<Template>("editorial");
  const [preview, setPreview] = useState(false);
  return (
    <section
      className="landing-templates landing-section"
      id="templates"
      aria-labelledby="templates-title"
    >
      <div className="landing-shell">
        <div className="landing-section-heading">
          <h2 id="templates-title">{t("templates.title")}</h2>
          <p>{t("templates.description")}</p>
        </div>
        <div className="landing-template-grid">
          {templates.map((name) => (
            <button
              key={name}
              type="button"
              className="landing-template-card"
              onClick={() => {
                setSelected(name);
                setPreview(true);
              }}
              aria-haspopup="dialog"
              aria-label={t("templates.preview", {
                name: t(`templates.${name}`),
              })}
            >
              <span className="landing-template-mount">
                <img
                  src={coverThumbUrl(name)}
                  srcSet={coverSrcSet(name)}
                  sizes="(max-width: 767px) 46vw, 270px"
                  alt={t("templates.alt", { name: t(`templates.${name}`) })}
                  width={800}
                  height={1132}
                  loading="lazy"
                  decoding="async"
                  style={
                    coverPlaceholder(name)
                      ? {
                          backgroundImage: `url(${coverPlaceholder(name)})`,
                          backgroundSize: "cover",
                          backgroundPosition: "top",
                        }
                      : undefined
                  }
                />
                <span className="landing-template-expand" aria-hidden="true">
                  <Expand size={16} />
                </span>
              </span>
              <span className="landing-template-caption">
                {t(`templates.${name}`)}
              </span>
            </button>
          ))}
        </div>
        <div className="landing-template-actions">
          <a href="/examples/sample-resume.pdf" className="landing-button landing-button-secondary">
            {t("templates.samplePdf")}
            <ArrowUpRight size={17} aria-hidden="true" />
          </a>
          <Link href={`/${locale}/templates`} className="landing-button landing-button-secondary">
            {t("templates.all")}
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent className="max-h-[90dvh] max-w-[560px] overflow-y-auto">
          <DialogTitle>{t(`templates.${selected}`)}</DialogTitle>
          <DialogDescription>
            {t("templates.previewDescription")}
          </DialogDescription>
          <img
            src={coverUrl(selected)}
            alt={t("templates.alt", { name: t(`templates.${selected}`) })}
            width={800}
            height={1132}
            decoding="async"
            className="w-full"
          />
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/app/dashboard/resumes?action=create&template=${selected}`}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-3 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground"
            >
              {locale === "en" ? "Use This Template" : "立即使用此模板"}
              <ArrowUpRight size={16} />
            </Link>
            <Link
              href={`/${locale}/templates/${selected}`}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-border px-5 text-sm font-medium text-foreground"
            >
              {locale === "en" ? "Details" : "查看详情"}
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
