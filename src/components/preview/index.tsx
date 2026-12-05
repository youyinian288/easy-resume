
import React, { useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { DEFAULT_TEMPLATES } from "@/config";
import { cn } from "@/lib/utils";
import { useResumeStore } from "@/store/useResumeStore";
import { useAutoOnePage } from "@/hooks/useAutoOnePage";
import { useTranslations } from "@/i18n/compat/client";
import { normalizeFontFamily } from "@/utils/fonts";
import {
  getPageContentHeight,
  getPaperDimensions,
  normalizePageSize,
  RESUME_LAYOUT_CSS,
} from "@/utils/resumeLayout";
import ResumeTemplateComponent from "../templates";

interface PreviewPanelProps {
  editing?: boolean;
  onEdit?: () => void;
}

const PageBreakLine = React.memo(
  ({
    pageNumber,
    contentPerPagePx,
    pagePadding,
    label,
  }: {
    pageNumber: number;
    contentPerPagePx: number;
    pagePadding: number;
    label: string;
  }) => {
    // 预览中 #resume-preview 有 padding-top，内容从 pagePadding 位置开始
    // 每页能容纳 contentPerPagePx 高度的内容（与 Puppeteer PDF margin 一致）
    // 第 N 页结束位置 = pagePadding + N * contentPerPagePx
    const top = pagePadding + pageNumber * contentPerPagePx;

    return (
      <div
        className="absolute left-0 right-0 pointer-events-none page-break-line"
        style={{ top: `${top}px` }}
      >
        <div className="relative w-full">
          <div className="absolute w-full border-t-2 border-dashed border-destructive-text" />
          <div className="absolute right-0 -top-6 text-xs text-destructive-text">
            {label}
          </div>
        </div>
      </div>
    );
  }
);

PageBreakLine.displayName = "PageBreakLine";

const PreviewPanel = React.forwardRef<HTMLDivElement, PreviewPanelProps>(
  (
    { onEdit, editing },
    ref
  ) => {
    const activeResume = useResumeStore((state) => state.activeResume);
    const setActiveSection = useResumeStore((state) => state.setActiveSection);
    const selectedFontFamily = normalizeFontFamily(
      activeResume?.globalSettings?.fontFamily
    );
    const t = useTranslations("previewDock");
    const template = useMemo(() => {
      return (
        DEFAULT_TEMPLATES.find((t) => t.id === activeResume?.templateId) ||
        DEFAULT_TEMPLATES[0]
      );
    }, [activeResume?.templateId]);

    const startRef = useRef<HTMLDivElement>(null);
    const previewRef = useRef<HTMLDivElement>(null);
    const internalResumeContentRef = useRef<HTMLDivElement>(null);
    const resumeContentRef = (ref as React.MutableRefObject<HTMLDivElement>) || internalResumeContentRef;
    const pagePadding = activeResume?.globalSettings?.pagePadding || 0;
    const pageSize = normalizePageSize(activeResume?.globalSettings?.pageSize);
    const paper = getPaperDimensions(pageSize);
    const autoOnePageEnabled = activeResume?.globalSettings?.autoOnePage || false;

    const { contentHeight, scaleFactor, pageCount, cannotFit } = useAutoOnePage({
      contentRef: resumeContentRef,
      pagePadding,
      enabled: autoOnePageEnabled,
      pageSize,
    });

    const contentPerPagePx = getPageContentHeight(pagePadding, pageSize);
    const pageBreakCount = pageCount - 1;
    const cannotFitMessage = t("autoOnePage.cannotFit");
    const cannotFitToastId = `auto-one-page-cannot-fit-${activeResume?.id}`;

    useEffect(() => {
      if (!autoOnePageEnabled || !cannotFit) return;

      toast.warning(cannotFitMessage, {
        id: cannotFitToastId,
        duration: 5000,
      });

      return () => {
        toast.dismiss(cannotFitToastId);
      };
    }, [autoOnePageEnabled, cannotFit, cannotFitMessage, cannotFitToastId]);

    const [paperScale, setPaperScale] = React.useState(1);
    useEffect(() => {
      const desk = previewRef.current;
      if (!desk) return;
      const updateScale = (width: number) => {
        if (width > 0) {
          setPaperScale(Math.min(1, (width - 32) / paper.widthPx));
        }
      };
      updateScale(desk.getBoundingClientRect().width);
      const observer = new ResizeObserver(([entry]) => {
        updateScale(entry.contentRect.width);
      });
      observer.observe(desk);
      return () => observer.disconnect();
    }, [activeResume?.id, paper.widthPx]);

    if (!activeResume) return null;

    const handlePreviewClickCapture = (
      event: React.MouseEvent<HTMLDivElement>
    ) => {
      const target = event.target as HTMLElement | null;
      const sectionElement = target?.closest<HTMLElement>(
        "[data-resume-section-id]"
      );
      const sectionId = sectionElement?.dataset.resumeSectionId;

      if (!sectionId || target?.closest("a, button")) {
        return;
      }

      setActiveSection(sectionId);
      onEdit?.();
    };

    return (
      <div
        ref={previewRef}
        className="relative w-full min-h-full bg-[#eeeae3] dark:bg-background"
        style={{
          fontFamily: selectedFontFamily,
        }}
      >
        {editing && activeResume.activeSection && <style>{`@media screen {
          [data-preview-scroll-container] #resume-preview [data-resume-section-id="${CSS.escape(activeResume.activeSection)}"] {
            outline: 1px solid #b65c44; outline-offset: 3px;
          }
        }`}</style>}
        <div className="flex justify-center py-5">
          <div
            ref={startRef}
            style={{
              zoom: paperScale,
              width: `${paper.widthMm}mm`,
              minWidth: `${paper.widthMm}mm`,
              minHeight: `${paper.heightMm}mm`,
            }}
            className={cn(
              "bg-white",
              "shadow-lg",
              "relative mx-auto self-start"
            )}
          >
            <div
              ref={resumeContentRef}
              id="resume-preview"
              data-resume-document
              data-page-size={pageSize}
              data-auto-one-page={autoOnePageEnabled}
              data-page-count={pageCount}
              onClickCapture={handlePreviewClickCapture}
              style={{
                fontFamily: selectedFontFamily,
                padding: `${pagePadding}px`,
                width: "100%",
              }}
              className="relative"
            >
              <style>{`
              .grammar-error {
                cursor: help;
                border-bottom: 2px dashed;
                transition: background-color 0.2s ease;
              }

              .grammar-error.spelling {
                border-color: #ef4444;
              }

              .grammar-error.grammar {
                border-color: #f59e0b;
              }

              .grammar-error:hover {
                background-color: rgba(239, 68, 68, 0.1);
              }

              /* 使用属性选择器匹配所有active-*类 */
              .grammar-error[class*="active-"] {
                animation: highlight 2s ease-in-out;
              }

              @keyframes highlight {
                0% {
                  background-color: transparent;
                }
                20% {
                  background-color: rgba(239, 68, 68, 0.2);
                }
                80% {
                  background-color: rgba(239, 68, 68, 0.2);
                }
                100% {
                  background-color: transparent;
                }
              }
            `}</style>
              <style>{RESUME_LAYOUT_CSS}</style>
              <div data-resume-content style={{ width: "100%", display: "flow-root", zoom: scaleFactor }}>
                <ResumeTemplateComponent data={activeResume} template={template} />
              </div>
              {contentHeight > 0 && (
                <>
                  <div>
                    {Array.from(
                      { length: Math.min(pageBreakCount, 20) },
                      (_, i) => {
                        const pageNumber = i + 1;

                        const pageLinePosition =
                          pagePadding + pageNumber * contentPerPagePx;

                        if (pageLinePosition <= contentHeight) {
                          return (
                            <PageBreakLine
                              key={`page-break-${pageNumber}`}
                              pageNumber={pageNumber}
                              contentPerPagePx={contentPerPagePx}
                              pagePadding={pagePadding}
                              label={t("pageBreak", { page: pageNumber })}
                            />
                          );
                        }
                        return null;
                      }
                    ).filter(Boolean)}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  });

PreviewPanel.displayName = "PreviewPanel";

export default React.memo(PreviewPanel);
