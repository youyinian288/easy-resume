import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type PersistStorage,
} from "zustand/middleware";

export interface DeepSeekAIConfigData {
  deepseekApiKey: string;
}

interface AIConfigState extends DeepSeekAIConfigData {
  setDeepseekApiKey: (apiKey: string) => void;
  isConfigured: () => boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function migrateDeepSeekSettings(persisted: unknown): DeepSeekAIConfigData {
  if (!isRecord(persisted)) {
    return { deepseekApiKey: "" };
  }
  if (typeof persisted.deepseekApiKey === "string") {
    return { deepseekApiKey: persisted.deepseekApiKey.trim() };
  }
  if (Array.isArray(persisted.models)) {
    const deepseekModel = persisted.models.find(
      (entry) =>
        isRecord(entry) &&
        entry.provider === "deepseek" &&
        typeof entry.apiKey === "string" &&
        entry.apiKey.trim().length > 0
    );
    if (isRecord(deepseekModel) && typeof deepseekModel.apiKey === "string") {
      return { deepseekApiKey: deepseekModel.apiKey.trim() };
    }
  }
  return { deepseekApiKey: "" };
}

export const createAIConfigStore = (
  storage?: PersistStorage<DeepSeekAIConfigData>
) =>
  create<AIConfigState>()(
    persist<AIConfigState, [], [], DeepSeekAIConfigData>(
      (set, get) => ({
        deepseekApiKey: "",
        setDeepseekApiKey: (apiKey) =>
          set({ deepseekApiKey: apiKey }),
        isConfigured: () => Boolean(get().deepseekApiKey.trim()),
      }),
      {
        name: "ai-config-storage",
        version: 3,
        storage:
          storage ??
          createJSONStorage<DeepSeekAIConfigData>(() => localStorage),
        partialize: ({ deepseekApiKey }) => ({ deepseekApiKey }),
        migrate: migrateDeepSeekSettings,
        merge: (persisted, current) => ({
          ...current,
          ...migrateDeepSeekSettings(persisted),
        }),
      }
    )
  );

export const useAIConfigStore = createAIConfigStore();
