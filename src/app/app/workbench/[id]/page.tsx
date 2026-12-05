import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { List, Pencil, X } from "lucide-react";
import { useLocale } from "@/i18n/compat/client";
import { EditorHeader } from "@/components/editor/EditorHeader";
import { SidePanel } from "@/components/editor/SidePanel";
import { EditPanel } from "@/components/editor/EditPanel";
import PreviewPanel from "@/components/preview";
import PreviewDock from "@/components/preview/PreviewDock";
import { MobileWorkbench } from "@/components/mobile/MobileWorkbench";
export const runtime = "edge";

export default function Home() {
  const [panel, setPanel] = useState<"outline" | "edit" | null>(null);
  const [previewHidden, setPreviewHidden] = useState(false);
  const zh = useLocale() === "zh";
  function togglePanel(next: "outline" | "edit") {
    setPreviewHidden(false);
    setPanel(current => current === next ? null : next);
  }
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 768px)").matches
      : true
  );
  const mainRef = useRef<HTMLElement>(null);
  const pendingFocusRef = useRef<{
    kind: "input" | "tiptap";
    index: number;
    selectionStart: number | null;
    selectionEnd: number | null;
  } | null>(null);

  const resumeContentRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 768px)");
    const syncViewportLayout = () => {
      const nextIsDesktop = mediaQuery.matches;
      setIsDesktop((prevIsDesktop) => {
        if (prevIsDesktop === nextIsDesktop) {
          return prevIsDesktop;
        }
        const mainEl = mainRef.current;
        const activeEl = document.activeElement as HTMLElement | null;
        if (mainEl && activeEl && mainEl.contains(activeEl)) {
          if (
            activeEl instanceof HTMLInputElement ||
            activeEl instanceof HTMLTextAreaElement
          ) {
            const inputs = Array.from(
              mainEl.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
                "input, textarea"
              )
            );
            const idx = inputs.indexOf(activeEl);
            if (idx >= 0) {
              pendingFocusRef.current = {
                kind: "input",
                index: idx,
                selectionStart: activeEl.selectionStart,
                selectionEnd: activeEl.selectionEnd,
              };
            }
          } else if (activeEl.matches('.tiptap[contenteditable="true"]')) {
            const editors = Array.from(
              mainEl.querySelectorAll<HTMLElement>(
                '.tiptap[contenteditable="true"]'
              )
            );
            const idx = editors.indexOf(activeEl);
            if (idx >= 0) {
              pendingFocusRef.current = {
                kind: "tiptap",
                index: idx,
                selectionStart: null,
                selectionEnd: null,
              };
            }
          }
        }
        return nextIsDesktop;
      });
    };

    syncViewportLayout();
    mediaQuery.addEventListener("change", syncViewportLayout);
    window.addEventListener("resize", syncViewportLayout);
    return () => {
      mediaQuery.removeEventListener("change", syncViewportLayout);
      window.removeEventListener("resize", syncViewportLayout);
    };
  }, []);

  useLayoutEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending || !mainRef.current) return;
    pendingFocusRef.current = null;

    if (pending.kind === "input") {
      const inputs = Array.from(
        mainRef.current.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
          "input, textarea"
        )
      );
      const target = inputs[pending.index];
      if (target) {
        target.focus({ preventScroll: true });
        if (
          pending.selectionStart !== null &&
          pending.selectionEnd !== null &&
          typeof target.setSelectionRange === "function"
        ) {
          try {
            target.setSelectionRange(
              pending.selectionStart,
              pending.selectionEnd
            );
          } catch {
            // Some input types do not support selection ranges
          }
        }
      }
    } else if (pending.kind === "tiptap") {
      const editors = Array.from(
        mainRef.current.querySelectorAll<HTMLElement>(
          '.tiptap[contenteditable="true"]'
        )
      );
      const target = editors[pending.index] || editors[0];
      target?.focus({ preventScroll: true });
    }
  }, [isDesktop]);

  useEffect(() => {
    document.body.classList.add("workbench-body-lock");
    return () => {
      document.body.classList.remove("workbench-body-lock");
    };
  }, []);

  return (
    <main ref={mainRef} className="flex h-[100dvh] w-full flex-col overflow-hidden bg-background text-foreground">
      <EditorHeader />
      {isDesktop ? (
        <div className="flex min-h-0 flex-1 flex-col bg-[#eeeae3] dark:bg-background">
          <div className="flex items-center gap-2 border-b border-border bg-background px-5 py-2 text-sm">
            <button aria-expanded={panel === "outline"} onClick={() => togglePanel("outline")} className="inline-flex items-center gap-2 rounded px-3 py-2 hover:bg-muted">
              <List size={16} />{zh ? "章节目录" : "Outline"}
            </button>
            <span className="h-4 border-l" />
            <button aria-expanded={panel === "edit"} onClick={() => togglePanel("edit")} className="inline-flex items-center gap-2 rounded px-3 py-2 hover:bg-muted">
              <Pencil size={15} />{zh ? "编辑章节" : "Edit section"}
            </button>
            <span className="ml-auto text-xs text-muted-foreground">{zh ? "点击纸稿中的章节即可编辑" : "Click a section on the page to edit"}</span>
          </div>
          <div className={panel ? "flex min-h-0 flex-1 pr-16" : "flex min-h-0 flex-1 px-16"}>
            <div className={previewHidden ? "hidden" : "min-w-0 flex-1 overflow-auto"} data-preview-scroll-container="true">
              <PreviewPanel ref={resumeContentRef} editing={panel === "edit"} onEdit={() => setPanel("edit")} />
            </div>
            {panel && (
              <aside className={previewHidden ? "flex min-h-0 flex-1 flex-col bg-background" : "flex min-h-0 w-[min(40%,460px)] flex-col border-x bg-background"}>
                <div className="flex items-center justify-between border-b px-4 py-2 text-sm font-medium">
                  <span className="border-l-2 border-[#ad442c] pl-2">{panel === "outline" ? (zh ? "章节与样式" : "Sections and style") : (zh ? "编辑章节" : "Edit section")}</span>
                  <button aria-label={zh ? "关闭面板" : "Close panel"} onClick={() => { setPanel(null); setPreviewHidden(false); }} className="rounded p-2 hover:bg-muted"><X size={16} /></button>
                </div>
                <div className="min-h-0 flex-1 overflow-auto">
                  {panel === "outline" ? <SidePanel onSectionCreated={() => setPanel("edit")} onSelectSection={() => setPanel("edit")} /> : <EditPanel />}
                </div>
              </aside>
            )}
          </div>
          <PreviewDock sidePanelCollapsed={panel !== "outline"} editPanelCollapsed={panel !== "edit"}
            previewPanelCollapsed={previewHidden} toggleSidePanel={() => togglePanel("outline")}
            toggleEditPanel={() => togglePanel("edit")} togglePreviewPanel={() => {
              if (!panel) setPanel("edit");
              setPreviewHidden(current => !current);
            }} resumeContentRef={resumeContentRef} />
        </div>
      ) : (
        <div className="min-h-0 flex-1"><MobileWorkbench /></div>
      )}
    </main>
  );
}
