import { useId, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useI18n } from "@/i18n/useI18n";
import { updateApp } from "@/lib/updateApp";
import { cn } from "@/lib/utils";

/** Fetches the newest version of the app, keeping the child signed in. */
export function UpdateButton() {
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const hintId = useId();
  const update = () => {
    setState("busy");
    void updateApp().catch(() => setState("failed"));
  };
  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={update}
        disabled={state === "busy"}
        aria-busy={state === "busy"}
        aria-describedby={hintId}
        title={t("updateAppHint")}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-b-4 border-black/15 bg-linear-to-b from-secondary to-accent px-4 py-2 font-display text-sm font-black text-primary shadow-[0_4px_12px_-6px_var(--primary)] focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none active:translate-y-0.5 active:border-b-2 disabled:cursor-wait disabled:opacity-60"
      >
        <RefreshCw className={cn("size-5 shrink-0", state === "busy" && "animate-spin")} aria-hidden="true" />
        {t(state === "busy" ? "updatingApp" : "updateApp")}
      </button>
      <span id={hintId} className="sr-only">{t("updateAppHint")}</span>
      {state === "failed" && <p role="alert" className="text-center text-sm font-bold text-wrong">{t("updateAppFailed")}</p>}
    </div>
  );
}
