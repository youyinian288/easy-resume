import React, { useRef, useState } from "react";
import { Languages, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "@/i18n/compat/client";
import { navigateToWorkbench, useRouter } from "@/lib/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useResumeStore } from "@/store/useResumeStore";
import { useAIConfigStore } from "@/store/useAIConfigStore";
import {
  getTaskModel,
  isModelConfigured,
  toAIConnection,
} from "@/config/ai-models";
import {
  pdfImportErrorMessage,
  requestResumeTranslateEn,
} from "@/lib/pdf-import-client";
import {
  ResumeImportError,
  validateResume,
} from "@/lib/resume-import-schema";
import { createTranslatedEnglishResume } from "@/lib/usAts";
import { generateResumeMarkdown } from "@/utils/markdown";

interface AITranslateResumeDialogProps {
  children?: React.ReactNode;
}

export function AITranslateResumeDialog({
  children,
}: AITranslateResumeDialogProps) {
  const [open, setOpen] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [usAtsMode, setUsAtsMode] = useState(true);
  const [customInstructions, setCustomInstructions] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);

  const t = useTranslations("aiTranslateDialog");
  const allTranslations = useTranslations();
  const router = useRouter();

  const activeResume = useResumeStore((state) => state.activeResume);
  const addResume = useResumeStore((state) => state.addResume);
  const setActiveResume = useResumeStore((state) => state.setActiveResume);
  const aiConfig = useAIConfigStore();

  const textModel = getTaskModel(aiConfig, "text");
  const pdfModel = getTaskModel(aiConfig, "pdf");
  const activeModel =
    [textModel, pdfModel].find(
      (model) => model && isModelConfigured(model)
    ) ?? null;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isTranslating) {
      abortControllerRef.current?.abort();
      setIsTranslating(false);
    }
    setOpen(nextOpen);
  };

  const handleTranslate = async () => {
    if (!activeResume) return;

    if (!activeModel) {
      toast.error(
        <>
          <span>{t("error.configRequired")}</span>
          <Button
            variant="link"
            className="p-0 h-auto ml-1 font-bold underline underline-offset-4 text-primary"
            onClick={() => {
              setOpen(false);
              router.push("/app/dashboard/ai");
            }}
          >
            {t("error.configureButton")}
          </Button>
        </>
      );
      return;
    }

    const markdown = generateResumeMarkdown(activeResume, { locale: "zh" });
    if (!markdown.trim()) {
      toast.error(t("error.emptyResume"));
      return;
    }

    setIsTranslating(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await requestResumeTranslateEn(
        toAIConnection(activeModel),
        markdown,
        customInstructions,
        controller.signal
      );

      if (!response?.resume) {
        throw new ResumeImportError("invalidOutput");
      }

      const parsed = validateResume(response.resume);
      const translatedResume = createTranslatedEnglishResume(
        activeResume,
        parsed.resume,
        { usAtsMode }
      );

      const newId = addResume(translatedResume);
      setActiveResume(newId);
      setOpen(false);
      toast.success(t("toast.success"));
      navigateToWorkbench(router, newId);
    } catch (error) {
      if (
        controller.signal.aborted ||
        (error instanceof ResumeImportError && error.code === "cancelled")
      ) {
        return;
      }
      console.error("AI resume translation failed:", error);
      toast.error(pdfImportErrorMessage(error, allTranslations));
    } finally {
      setIsTranslating(false);
      abortControllerRef.current = null;
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {children ?? (
          <Button
            variant="outline"
            size="sm"
            className="h-9 px-3 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 border-primary/25 hover:border-primary/50 hover:bg-primary/5"
          >
            <Languages className="w-4 h-4 text-primary" />
            <span className="hidden sm:inline">{t("trigger")}</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg gap-5">
        <DialogHeader className="space-y-1.5">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="w-5 h-5 text-primary" />
            <span>{t("title")}</span>
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed">
            {t("description")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-muted p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-status-success shrink-0" />
                <Label
                  htmlFor="translate-us-ats-switch"
                  className="text-sm font-medium cursor-pointer"
                >
                  {t("usAtsLabel")}
                </Label>
              </div>
              <Switch
                id="translate-us-ats-switch"
                checked={usAtsMode}
                disabled={isTranslating}
                onCheckedChange={setUsAtsMode}
              />
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {t("usAtsDesc")}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="translate-custom-instructions" className="text-sm">
              {t("instructionsLabel")}
            </Label>
            <Textarea
              id="translate-custom-instructions"
              rows={3}
              disabled={isTranslating}
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder={t("instructionsPlaceholder")}
              className="resize-none text-sm"
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => handleOpenChange(false)}
          >
            {isTranslating ? t("cancelTranslating") : t("cancel")}
          </Button>
          <Button
            type="button"
            onClick={handleTranslate}
            disabled={isTranslating || !activeResume}
            className="gap-2"
          >
            {isTranslating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t("translating")}</span>
              </>
            ) : (
              <>
                <Languages className="w-4 h-4" />
                <span>{t("confirm")}</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default AITranslateResumeDialog;
