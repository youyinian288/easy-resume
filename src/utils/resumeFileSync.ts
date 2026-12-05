import type { ResumeData } from "@/types/resume";
import { getFileHandle, verifyPermission } from "@/utils/fileSystem";
import {
  parseAndNormalizeResumeJson,
  ResumeJsonImportError,
} from "@/utils/resumeJsonImport";

type SyncResult = {
  synced: number;
  skipped: number;
  failed: number;
};

export type PushSyncResult = {
  written: number;
  failed: number;
};

const INVALID_FILE_NAME_CHAR_REGEX = /[\\/:*?"<>|]/g;

export const sanitizeSyncFileName = (title?: string): string => {
  const normalized = (title || "resume")
    .trim()
    .replace(INVALID_FILE_NAME_CHAR_REGEX, "_")
    .replace(/\s+/g, " ");
  return normalized || "resume";
};

export const syncResumesFromDirectory = async (
  updateResumeFromFile: (
    resume: ResumeData,
    sourceModifiedAt?: number
  ) => boolean
): Promise<SyncResult> => {
  const result: SyncResult = {
    synced: 0,
    skipped: 0,
    failed: 0,
  };

  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return result;
  }

  try {
    const handle = await getFileHandle("syncDirectory");
    if (!handle || handle.kind !== "directory") {
      return result;
    }

    const hasPermission = await verifyPermission(handle, "read");
    if (!hasPermission) {
      return result;
    }

    const dirHandle = handle as FileSystemDirectoryHandle;
    const entries = (dirHandle as any).values?.();
    if (!entries) {
      return result;
    }

    for await (const entry of entries) {
      if (entry.kind !== "file" || !entry.name.endsWith(".json")) {
        result.skipped += 1;
        continue;
      }

      try {
        const file = await entry.getFile();
        const content = await file.text();
        const resumeData = parseAndNormalizeResumeJson(content, {
          preserveId: true,
          fallbackId: `file:${entry.name}`,
        });

        const imported = updateResumeFromFile(resumeData, file.lastModified);
        if (imported) {
          result.synced += 1;
        } else {
          result.skipped += 1;
        }
      } catch (error) {
        if (error instanceof ResumeJsonImportError && error.code === "emptyResume") {
          result.skipped += 1;
          continue;
        }
        result.failed += 1;
        console.error(`Error reading resume file "${entry.name}":`, error);
      }
    }
  } catch (error) {
    console.error("Error syncing resumes from files:", error);
  }

  return result;
};

export const syncAllResumesToDirectory = async (
  resumes: Record<string, ResumeData>
): Promise<PushSyncResult> => {
  const result: PushSyncResult = { written: 0, failed: 0 };

  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return result;
  }

  try {
    const handle = await getFileHandle("syncDirectory");
    if (!handle || handle.kind !== "directory") {
      return result;
    }

    const hasPermission = await verifyPermission(handle, "readwrite");
    if (!hasPermission) {
      return result;
    }

    const dirHandle = handle as FileSystemDirectoryHandle;
    for (const resume of Object.values(resumes)) {
      try {
        const fileName = `${sanitizeSyncFileName(resume.title)}.json`;
        const fileHandle = await dirHandle.getFileHandle(fileName, {
          create: true,
        });
        const writable = await fileHandle.createWritable();
        await writable.write(JSON.stringify(resume, null, 2));
        await writable.close();
        result.written += 1;
      } catch (error) {
        result.failed += 1;
        console.error(`Error writing resume "${resume.title}":`, error);
      }
    }
  } catch (error) {
    console.error("Error writing resumes to directory:", error);
  }

  return result;
};
