import React from "react";
import { useTranslations } from "@/i18n/compat/client";
import { Braces, ChevronRight, Loader2, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ImportResumeDialogProps {
  open: boolean;
  isImporting: boolean;
  onOpenChange: (open: boolean) => void;
  jsonFileInputRef: React.RefObject<HTMLInputElement>;
  onJsonFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

export const ImportResumeDialog = ({
  open,
  isImporting,
  onOpenChange,
  jsonFileInputRef,
  onJsonFileChange,
}: ImportResumeDialogProps) => {
  const t = useTranslations();

  return (
    <>
      <input
        ref={jsonFileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={onJsonFileChange}
      />

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (isImporting) return;
          onOpenChange(nextOpen);
        }}
      >
        <DialogContent className="max-h-[90dvh] gap-0 overflow-hidden border border-border/80 bg-background p-6 shadow-[0_24px_64px_-16px_rgba(28,28,24,0.14)] dark:border-border/70 dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.65)] sm:max-w-[480px] sm:rounded-2xl">
          <DialogHeader className="space-y-1.5 text-left">
            <DialogTitle className="text-lg font-semibold tracking-tight text-foreground">
              {t("dashboard.resumes.importDialog.title")}
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed text-muted-foreground">
              {t("dashboard.resumes.importDialog.jsonDialogDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-5 space-y-3.5">
            <button
              type="button"
              disabled={isImporting}
              onClick={() => jsonFileInputRef.current?.click()}
              className={cn(
                "group flex w-full items-center gap-3.5 rounded-xl border border-border/80 bg-white px-4 py-3.5 text-left transition-colors dark:border-border/70 dark:bg-card",
                "hover:border-foreground/20 hover:bg-secondary/20 dark:hover:bg-secondary/35",
                "disabled:cursor-not-allowed disabled:opacity-60"
              )}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary/70 text-foreground/80 dark:bg-secondary">
                <Braces className="h-4 w-4" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">
                  {t("dashboard.resumes.importDialog.jsonTitle")}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {t("dashboard.resumes.importDialog.jsonDescription")}
                </p>
              </div>

              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/45 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground/75" />
            </button>

            <div className="flex items-start gap-2.5 rounded-xl border border-border/60 bg-secondary/30 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>{t("dashboard.resumes.importDialog.iosCompatHint")}</span>
            </div>

            {isImporting && (
              <div className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                <span>{t("dashboard.resumes.importDialog.importing")}</span>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
