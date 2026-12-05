import { useEffect, useState, useRef } from "react";
import { ExternalLink, Eye, EyeOff, KeyRound, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "@/i18n/compat/client";
import { Streamdown } from "streamdown";
import "streamdown/styles.css";
import { createMarkdownExit } from "markdown-exit";
import TurndownService from "turndown";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAIConfigStore } from "@/store/useAIConfigStore";
import { cn } from "@/lib/utils";

interface AIPolishDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  content: string;
  onApply: (content: string) => void;
}

const md = createMarkdownExit({
  html: true,
  breaks: true,
  linkify: false,
});

const turndownService = new TurndownService({
  headingStyle: "atx",
  bulletListMarker: "-",
});

export default function AIPolishDialog({
  open,
  onOpenChange,
  content,
  onApply
}: AIPolishDialogProps) {
  const t = useTranslations("aiPolishDialog");
  const [isPolishing, setIsPolishing] = useState(false);
  const [polishedContent, setPolishedContent] = useState("");
  const [customInstructions, setCustomInstructions] = useState("");
  const [serverKeyConfigured, setServerKeyConfigured] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const deepseekApiKey = useAIConfigStore((state) => state.deepseekApiKey);
  const setDeepseekApiKey = useAIConfigStore((state) => state.setDeepseekApiKey);
  const abortControllerRef = useRef<AbortController | null>(null);
  const polishedContentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/polish", { method: "GET" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { serverKeyConfigured?: boolean } | null) => {
        if (!cancelled && data && typeof data.serverKeyConfigured === "boolean") {
          setServerKeyConfigured(data.serverKeyConfigured);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open]);

  const getPolishErrorMessage = async (response: Response) => {
    const fallback = `${t("error.polishFailed")} (${response.status})`;

    try {
      const contentType = response.headers.get("content-type") || "";
      const rawText = await response.text();

      if (!rawText) {
        if (response.status === 401) {
          return t("error.invalidApiKey");
        }
        return fallback;
      }

      if (contentType.includes("application/json") || rawText.startsWith("{")) {
        const data = JSON.parse(rawText) as {
          code?: string;
          error?: string | { code?: string; message?: string };
          message?: string;
        };

        if (data.code === "missingApiKey") return t("error.missingApiKey");
        if (data.code === "invalidApiKey") return t("error.invalidApiKey");
        if (data.code === "rateLimited") return t("error.rateLimited");
        if (typeof data.error === "string" && data.error.trim()) {
          return data.error.trim();
        }
        if (typeof data.error === "object" && data.error?.message?.trim()) {
          return data.error.message.trim();
        }
        if (data.message?.trim()) {
          return data.message.trim();
        }
      } else if (rawText.trim()) {
        return rawText.trim();
      }
    } catch {
      // Ignore JSON parse fallback errors
    }

    if (response.status === 401) {
      return t("error.invalidApiKey");
    }

    return fallback;
  };

  const handlePolish = async () => {
    const trimmedKey = deepseekApiKey.trim();
    if (!serverKeyConfigured && !trimmedKey) {
      toast.error(t("error.missingApiKey"));
      return;
    }

    try {
      setIsPolishing(true);
      setPolishedContent("");

      abortControllerRef.current = new AbortController();

      const response = await fetch("/api/polish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          content: turndownService.turndown(content),
          customInstructions: customInstructions.trim() || undefined,
          ...(trimmedKey ? { apiKey: trimmedKey } : {})
        }),
        signal: abortControllerRef.current.signal
      });

      if (!response.ok) {
        const errorMessage = await getPolishErrorMessage(response);
        throw new Error(errorMessage);
      }

      if (!response.body) {
        throw new Error("No response body");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        setPolishedContent((prev) => prev + chunk);
      }
      const tail = decoder.decode();
      if (tail) setPolishedContent((prev) => prev + tail);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        console.log("Polish aborted");
        return;
      }
      console.error("Polish error:", error);
      toast.error(error instanceof Error ? error.message : t("error.polishFailed"));
    } finally {
      setIsPolishing(false);
    }
  };

  useEffect(() => {
    if (polishedContent && polishedContentRef.current) {
      const container = polishedContentRef.current;
      requestAnimationFrame(() => {
        container.scrollTop = container.scrollHeight;
      });
    }
  }, [polishedContent]);

  useEffect(() => {
    if (!open) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setPolishedContent("");
      setCustomInstructions("");
    }
  }, [open]);

  const handleClose = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    onOpenChange(false);
    setPolishedContent("");
  };

  const handleApply = () => {
    const htmlContent = md.render(polishedContent);
    onApply(htmlContent);
    handleClose();
    toast.success(t("error.applied"));
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !isPolishing) {
      onOpenChange(nextOpen);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn(
          "sm:max-w-[1000px]",
          "bg-white dark:bg-popover",
          "border-neutral-200 dark:border-border",
          "rounded-2xl shadow-2xl dark:shadow-none"
        )}
        onPointerDownOutside={(e) => {
          e.preventDefault();
        }}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
        }}
        onInteractOutside={(e) => {
          e.preventDefault();
        }}
      >
        <DialogHeader className="pb-4">
          <DialogTitle
            className={cn(
              "flex items-center gap-2 text-2xl",
              "text-neutral-800 dark:text-foreground"
            )}
          >
            <Sparkles className="h-6 w-6 text-primary" />
            {t("title")}
            <span className="ml-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
              DeepSeek
            </span>
          </DialogTitle>
          <DialogDescription
            className={cn(
              "text-base",
              "text-neutral-600 dark:text-muted-foreground"
            )}
          >
            {isPolishing
              ? t("description.polishing")
              : polishedContent
                ? t("description.finished")
                : t("description.ready")}
          </DialogDescription>
        </DialogHeader>

        {!serverKeyConfigured && (
          <div className="space-y-2 rounded-xl border border-border/70 bg-secondary/25 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label
                htmlFor="deepseek-api-key"
                className="flex items-center gap-1.5 text-xs font-medium text-foreground"
              >
                <KeyRound className="h-3.5 w-3.5 text-primary" />
                {t("deepseekKeyLabel")}
              </Label>
              <a
                href="https://platform.deepseek.com/api_keys"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
              >
                <span>{t("getDeepseekKey")}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="relative">
              <Input
                id="deepseek-api-key"
                type={showKey ? "text" : "password"}
                value={deepseekApiKey}
                onChange={(e) => setDeepseekApiKey(e.target.value)}
                disabled={isPolishing}
                placeholder={t("deepseekKeyPlaceholder")}
                className="h-9 pr-10 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? t("hideKey") : t("showKey")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {t("deepseekKeyHint")}
            </p>
          </div>
        )}

        <div className="space-y-2">
          <Label
            htmlFor="custom-instructions"
            className={cn(
              "text-sm font-medium",
              "text-neutral-600 dark:text-muted-foreground"
            )}
          >
            {t("customInstructions")}
          </Label>
          <Textarea
            id="custom-instructions"
            placeholder={t("customInstructionsPlaceholder")}
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
            disabled={isPolishing}
            rows={2}
            className={cn(
              "resize-none rounded-xl border",
              "bg-neutral-50 dark:bg-secondary/50",
              "border-neutral-200 dark:border-border",
              "text-neutral-700 dark:text-foreground/85",
              "placeholder:text-neutral-400 dark:placeholder:text-muted-foreground"
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 px-3">
              <div
                className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  "bg-neutral-500 dark:bg-muted-foreground"
                )}
              ></div>
              <span
                className={cn(
                  "text-sm font-medium",
                  "text-neutral-600 dark:text-muted-foreground"
                )}
              >
                {t("content.original")}
              </span>
            </div>
            <div
              className={cn(
                "relative rounded-xl border",
                "bg-neutral-50 dark:bg-secondary/50",
                "border-neutral-200 dark:border-border",
                "p-6 h-[360px] overflow-auto shadow-sm"
              )}
            >
              <Streamdown
                className={cn(
                  "prose dark:prose-invert max-w-none",
                  "text-neutral-700 dark:text-foreground/85"
                )}
              >
                {turndownService.turndown(content)}
              </Streamdown>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 px-3">
              <div
                className={cn(
                  "w-1.5 h-1.5 rounded-full",
                  "bg-primary animate-pulse"
                )}
              ></div>
              <span className="text-sm font-medium text-primary">
                {t("content.polished")}
              </span>
            </div>
            <div
              ref={polishedContentRef}
              className={cn(
                "relative rounded-xl border",
                "bg-primary/[0.03] dark:bg-secondary/50",
                "border-primary/20 dark:border-border",
                "p-6 h-[360px] overflow-auto shadow-sm scroll-smooth"
              )}
            >
              <Streamdown
                animated
                isAnimating={isPolishing}
                className={cn(
                  "prose dark:prose-invert max-w-none",
                  "text-neutral-800 dark:text-foreground"
                )}
              >
                {polishedContent}
              </Streamdown>
            </div>
          </div>
        </div>

        <DialogFooter className="mt-4 flex items-center gap-3">
          <Button
            onClick={handlePolish}
            disabled={isPolishing}
            variant="secondary"
            className="flex-1 h-11"
          >
            {isPolishing ? (
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("button.generating")}
              </div>
            ) : !polishedContent ? (
              t("button.start")
            ) : (
              t("button.regenerate")
            )}
          </Button>

          <Button
            onClick={handleApply}
            disabled={!polishedContent || isPolishing}
            className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground h-11"
          >
            {t("button.apply")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
