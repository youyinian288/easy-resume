import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslations, useLocale } from "@/i18n/compat/client";
import { useRouter } from "@/lib/navigation";
import { Plus, Settings, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getConfig, getFileHandle } from "@/utils/fileSystem";
import { useShallow } from "zustand/react/shallow";
import { useResumeStore } from "@/store/useResumeStore";
import { DEFAULT_TEMPLATES } from "@/config";
import { CreateResumeModal } from "./CreateResumeModal";
import { ImportResumeDialog } from "./ImportResumeDialog";
import { ResumeCardItem } from "./ResumeCardItem";
import { AnimatedImportButton } from "./AnimatedImportButton";
import {
  parseAndNormalizeResumeJson,
  ResumeJsonImportError,
} from "@/utils/resumeJsonImport";

export const ResumeWorkbench = () => {
  const t = useTranslations();
  const locale = useLocale();
  const {
    resumes,
    setActiveResume,
    addResume,
    deleteResume,
    createResume,
  } = useResumeStore(
    useShallow((state) => ({
      resumes: state.resumes,
      setActiveResume: state.setActiveResume,
      addResume: state.addResume,
      deleteResume: state.deleteResume,
      createResume: state.createResume,
    }))
  );
  const router = useRouter();
  const [hasConfiguredFolder, setHasConfiguredFolder] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const handledTemplateParamRef = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get("action");
    const templateParam = params.get("template");
    if (
      templateParam &&
      !handledTemplateParamRef.current &&
      DEFAULT_TEMPLATES.some((entry) => entry.id === templateParam)
    ) {
      handledTemplateParamRef.current = true;
      if (typeof window !== "undefined") {
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.delete("template");
        newUrl.searchParams.delete("action");
        window.history.replaceState(
          {},
          "",
          newUrl.pathname + (newUrl.search ? `?${newUrl.searchParams}` : "")
        );
      }
      handleCreateFromModal(templateParam);
      return;
    }
    if (action === "import") {
      setIsImportDialogOpen(true);
      if (typeof window !== "undefined") {
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.delete("action");
        window.history.replaceState(
          {},
          "",
          newUrl.pathname + (newUrl.search ? `?${newUrl.searchParams}` : "")
        );
      }
    }
    if (action === "create") {
      setIsCreateModalOpen(true);
      if (typeof window !== "undefined") {
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.delete("action");
        window.history.replaceState(
          {},
          "",
          newUrl.pathname + (newUrl.search ? `?${newUrl.searchParams}` : "")
        );
      }
    }

    const loadSavedConfig = async () => {
      try {
        const handle = await getFileHandle("syncDirectory");
        const path = await getConfig("syncDirectoryPath");
        if (handle && path) {
          setHasConfiguredFolder(true);
        }
      } catch (error) {
        console.error("Error loading saved config:", error);
      }
    };

    loadSavedConfig();
  }, []);

  const handleCreateFromModal = (templateId: string | null) => {
    const isBlank = !templateId;
    const newId = createResume(templateId, isBlank);

    if (templateId) {
      const template = DEFAULT_TEMPLATES.find((item) => item.id === templateId);
      if (template) {
        const { resumes: latestResumes, updateResume } = useResumeStore.getState();
        const resume = latestResumes[newId];
        if (resume) {
          updateResume(newId, {
            globalSettings: {
              ...resume.globalSettings,
              themeColor: template.colorScheme.primary,
              sectionSpacing: template.spacing.sectionGap,
              paragraphSpacing: template.spacing.itemGap,
              pagePadding: template.spacing.contentPadding,
            },
            basic: {
              ...resume.basic,
              layout: template.basic.layout,
            },
          });
        }
      }
    }

    setIsCreateModalOpen(false);
    setActiveResume(newId);
    router.push({ to: "/app/workbench/$id", params: { id: newId } });
  };

  const duplicateResume = async (resume: any) => {
    const { generateUUID } = await import("@/utils/uuid");
    const now = new Date().toISOString();

    const { id: _ignored, ...rest } = resume;
    const newResume = {
      ...rest,
      id: generateUUID(),
      title: `${resume.title || t("dashboard.resumes.untitled")} - ${t("common.copy")}`,
      createdAt: now,
      updatedAt: now,
    };

    addResume(newResume);
    toast.success(t("previewDock.copyResume.success"));
  };

  const importResumeFromJson = async (file: File) => {
    const content = await file.text();
    const normalized = parseAndNormalizeResumeJson(content, {
      locale,
      preserveId: false,
    });
    const resumeId = addResume(normalized);
    setActiveResume(resumeId);
    setIsImportDialogOpen(false);
    toast.success(t("dashboard.resumes.importSuccess"));
    router.push({ to: "/app/workbench/$id", params: { id: resumeId } });
  };

  const handleJsonFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || isImporting) return;

    try {
      setIsImporting(true);
      await importResumeFromJson(file);
    } catch (error) {
      console.error("Import JSON error:", error);
      if (error instanceof ResumeJsonImportError) {
        toast.error(t(`dashboard.resumes.importErrors.${error.code}`));
      } else {
        toast.error(t("dashboard.resumes.importError"));
      }
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <ScrollArea className="h-[calc(100vh-2rem)] w-full">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
        className="flex-1 space-y-6 py-8"
      >
        <motion.div
          className="flex w-full items-center justify-center px-4"
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.1 }}
        >
          {hasConfiguredFolder ? (
            <Alert className="mb-6 bg-status-success-soft border-status-success/25">
              <AlertDescription className="flex items-center justify-between">
                <span className="text-status-success">
                  {t("dashboard.resumes.synced")}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-4 hover:bg-status-success/10"
                  onClick={() => {
                    router.push("/app/dashboard/settings");
                  }}
                >
                  <Settings className="w-4 h-4 mr-2" />
                  {t("dashboard.resumes.view")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <Alert
              variant="destructive"
              className="mb-6 bg-destructive-soft border-destructive-text/25"
            >
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>{t("dashboard.resumes.notice.title")}</AlertTitle>
              <AlertDescription className="flex items-center justify-between">
                <span className="text-destructive-text">
                  {t("dashboard.resumes.notice.description")}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="ml-4 hover:bg-destructive-text/10"
                  onClick={() => {
                    router.push("/app/dashboard/settings");
                  }}
                >
                  <Settings className="w-4 h-4 mr-2" />
                  {t("dashboard.resumes.notice.goToSettings")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </motion.div>

        <motion.div
          className="px-4 sm:px-6 flex items-center justify-between"
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <h1 className="text-3xl font-bold tracking-tight text-gray-900 dark:text-foreground">
            {t("dashboard.resumes.myResume")}
          </h1>
          <div className="flex items-center space-x-2">
            <AnimatedImportButton
              onClick={() => setIsImportDialogOpen(true)}
              t={t}
            />
            <motion.div
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              transition={{ type: "spring", stiffness: 400, damping: 17 }}
            >
              <Button
                onClick={() => setIsCreateModalOpen(true)}
                variant="default"
                className="bg-gray-900 text-white hover:bg-gray-800 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90"
              >
                <Plus className="mr-2 h-4 w-4" />
                {t("dashboard.resumes.create")}
              </Button>
            </motion.div>
          </div>
        </motion.div>

        <motion.div
          className="flex-1 w-full p-3 sm:p-6"
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.2 }}
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-3">
            {Object.keys(resumes).length === 0 && (
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="flex min-h-40 items-center justify-center gap-3 border border-dashed border-stone-400 bg-stone-50 text-stone-800 dark:bg-card dark:text-foreground"
              >
                <Plus size={20} />
                {t("dashboard.resumes.newResume")}
              </button>
            )}
            <AnimatePresence>
              {Object.entries(resumes)
                .sort(([, a], [, b]) => {
                  const dateA = new Date(a.updatedAt || a.createdAt || 0).getTime();
                  const dateB = new Date(b.updatedAt || b.createdAt || 0).getTime();
                  return dateB - dateA;
                })
                .map(([id, resume], index) => (
                  <ResumeCardItem
                    key={id}
                    id={id}
                    resume={resume}
                    t={t}
                    locale={locale}
                    router={router}
                    deleteResume={deleteResume}
                    duplicateResume={duplicateResume}
                    index={index}
                  />
                ))}
            </AnimatePresence>
          </div>
        </motion.div>

        <CreateResumeModal
          open={isCreateModalOpen}
          onOpenChange={setIsCreateModalOpen}
          onCreate={handleCreateFromModal}
        />

        <ImportResumeDialog
          open={isImportDialogOpen}
          isImporting={isImporting}
          onOpenChange={setIsImportDialogOpen}
          jsonFileInputRef={jsonFileInputRef}
          onJsonFileChange={handleJsonFileChange}
        />
      </motion.div>
    </ScrollArea>
  );
};
