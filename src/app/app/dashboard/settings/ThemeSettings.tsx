import { Check, Monitor, Moon, Palette, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslations } from "@/i18n/compat/client";
import { cn } from "@/lib/utils";

const themes = [
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
  { value: "system", icon: Monitor },
] as const;

function ThemePreview({ dark }: { dark: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex h-20 overflow-hidden rounded-lg border border-border bg-background",
        dark ? "theme-preview-dark" : "theme-preview-light"
      )}
    >
      <div className="flex w-[28%] flex-col gap-1.5 border-r border-sidebar-border bg-sidebar p-2">
        <div className="mb-0.5 flex items-center gap-1">
          <div className="size-2 rounded-[3px] bg-sidebar-primary" />
          <div className="h-1.5 w-8 rounded-sm bg-sidebar-foreground" />
        </div>
        <div className="h-2 w-full rounded-[3px] bg-sidebar-accent" />
        <div className="h-1.5 w-3/4 rounded-sm bg-sidebar-border" />
        <div className="h-1.5 w-2/3 rounded-sm bg-sidebar-border" />
      </div>

      <div className="flex min-w-0 flex-1 items-start justify-center px-2.5 pt-2.5">
        <div className="h-full w-full max-w-[140px] rounded-t-md border border-b-0 border-border bg-card px-2.5 pt-2 shadow-sm">
          <div className="mb-1.5 flex items-center justify-between">
            <div className="space-y-1">
              <div className="h-1.5 w-10 rounded-sm bg-card-foreground" />
              <div className="h-1 w-14 rounded-sm bg-muted-foreground/35" />
            </div>
            <div className="size-3 rounded-full bg-muted" />
          </div>
          <div className="mb-1.5 h-px w-full bg-border" />
          <div className="space-y-1">
            <div className="h-1 w-7 rounded-sm bg-muted-foreground" />
            <div className="h-1 w-full rounded-sm bg-muted-foreground/25" />
            <div className="h-1 w-4/5 rounded-sm bg-muted-foreground/25" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ThemeSettings() {
  const { theme, setTheme } = useTheme();
  const t = useTranslations("dashboard.settings.appearance");
  const activeTheme = theme ?? "system";

  return (
    <section className="flex h-full flex-col justify-between rounded-2xl border border-border/80 bg-card p-6 shadow-[0_1px_2px_rgba(28,28,24,0.03),0_6px_20px_rgba(28,28,24,0.02)]">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary/70 text-foreground">
          <Palette className="h-4 w-4" />
        </div>
        <h2 className="font-sans text-base font-semibold tracking-tight text-foreground">
          {t("title")}
        </h2>
      </div>

      <fieldset className="mt-5 min-w-0">
        <legend className="sr-only">{t("title")}</legend>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {themes.map(({ value, icon: Icon }) => {
            const isSelected = activeTheme === value;
            return (
              <label key={value} className="relative min-w-0 cursor-pointer group">
                <input
                  type="radio"
                  name="theme"
                  value={value}
                  checked={isSelected}
                  onChange={() => setTheme(value)}
                  className="peer sr-only"
                  aria-label={t(value)}
                />
                <div
                  className={cn(
                    "flex flex-col rounded-xl border p-2.5 transition-all duration-150",
                    "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
                    isSelected
                      ? "border-foreground/70 bg-popover shadow-[0_2px_8px_rgba(28,28,24,0.05)] ring-1 ring-foreground/10 dark:border-foreground/65 dark:bg-secondary/55 dark:ring-foreground/15"
                      : "border-border/70 bg-background/45 hover:border-foreground/20 hover:bg-background/85 dark:border-border/60 dark:bg-background/25 dark:hover:border-foreground/25 dark:hover:bg-secondary/35"
                  )}
                >
                  <div className="relative">
                    <ThemePreview dark={value === "dark"} />
                    {value === "system" && (
                      <>
                        <div className="absolute inset-0 [clip-path:inset(0_0_0_50%)]">
                          <ThemePreview dark />
                        </div>
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-border/70"
                        />
                      </>
                    )}
                  </div>
                  <div className="mt-2.5 flex h-5 items-center justify-between gap-2 px-1">
                    <div className="flex min-w-0 items-center gap-1.5 text-xs sm:text-[13px] font-medium text-foreground">
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          "size-3.5 shrink-0 transition-colors",
                          isSelected
                            ? "text-foreground"
                            : "text-muted-foreground group-hover:text-foreground"
                        )}
                      />
                      <span className="truncate">{t(value)}</span>
                    </div>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded-full border transition-all duration-150",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border/90 bg-transparent text-transparent group-hover:border-foreground/35"
                      )}
                    >
                      <Check className="size-2.5 stroke-[2.75]" />
                    </span>
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      </fieldset>
    </section>
  );
}
