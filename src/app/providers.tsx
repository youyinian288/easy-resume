import { ThemeProvider } from "next-themes";
import { lazy, Suspense, useEffect } from "react";

const AppProviders = lazy(() => import("./app-providers"));

export const THEME_STORAGE_KEY = "lucky-resume-theme";
const LEGACY_THEME_STORAGE_KEY = "magic-resume-theme";

export function Providers({
  children,
  forcedTheme,
}: {
  children: React.ReactNode;
  forcedTheme?: "light";
}) {
  useEffect(() => {
    try {
      const legacy = window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
      if (legacy && !window.localStorage.getItem(THEME_STORAGE_KEY)) {
        window.localStorage.setItem(THEME_STORAGE_KEY, legacy);
      }
      if (legacy) {
        window.localStorage.removeItem(LEGACY_THEME_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      forcedTheme={forcedTheme}
      enableSystem
      disableTransitionOnChange
      storageKey={THEME_STORAGE_KEY}
    >
      {/*
        Keep `children` in a stable fiber slot. Wrapping it conditionally would
        remount the whole route tree (and suspend it to a blank fallback) when
        leaving the landing page.
      */}
      {children}
      {forcedTheme === "light" ? null : (
        <Suspense fallback={null}>
          <AppProviders />
        </Suspense>
      )}
    </ThemeProvider>
  );
}
