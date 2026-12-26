import type { CSSProperties } from "react";
import { ArrowRight, Check, Delete } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/useI18n";

interface NumpadProps {
  value: string;
  revealed: boolean;
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onSubmit: () => void;
  /** Set after a miss: the check key becomes "next". */
  onNext?: (() => void) | undefined;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * Expert mode's only input. Deliberately not an `<input type="number">`: the OS
 * keyboard on a tablet covers the question it is meant to answer, and its
 * spinner arrows invite a child to hunt for the answer one step at a time.
 *
 * No display of its own: what is typed appears in the sum's answer slot, right
 * where the answer belongs.
 */
export function Numpad({ value, revealed, onDigit, onBackspace, onSubmit, onNext }: NumpadProps) {
  const { t } = useI18n();
  const disabled = revealed;

  return (
    <div className="grid grid-cols-3 gap-x-2.5 gap-y-3.5 sm:gap-x-3 sm:gap-y-4 short:gap-y-2.5 flat:h-full flat:max-h-80 flat:w-full flat:auto-rows-fr flat:gap-y-2.5 flat:pb-1.5">
      {KEYS.map((key, i) => (
        <NumKey key={key} index={i} label={key} disabled={disabled} onClick={() => onDigit(key)} />
      ))}

      <NumKey
        index={9}
        label={<Delete className="size-7" aria-hidden />}
        ariaLabel={t("deleteDigit")}
        disabled={disabled || value.length === 0}
        onClick={onBackspace}
        tone="muted"
      />
      <NumKey index={10} label="0" disabled={disabled} onClick={() => onDigit("0")} />
      <NumKey
        index={11}
        label={
          onNext ? (
            <ArrowRight className="size-8" strokeWidth={3.5} aria-hidden />
          ) : (
            <Check className="size-8" strokeWidth={3.5} aria-hidden />
          )
        }
        ariaLabel={onNext ? t("onbNext") : t("checkAnswer")}
        disabled={onNext ? false : disabled || value.length === 0}
        onClick={onNext ?? onSubmit}
        tone="primary"
        pulse={onNext !== undefined}
      />
    </div>
  );
}

const TONE_HUE = {
  default: "var(--primary)",
  muted: "var(--muted-foreground)",
  primary: "var(--correct)",
} as const;

function NumKey({
  index,
  label,
  ariaLabel,
  disabled,
  onClick,
  tone = "default",
  pulse = false,
}: {
  index: number;
  label: React.ReactNode;
  ariaLabel?: string;
  disabled: boolean;
  onClick: () => void;
  tone?: keyof typeof TONE_HUE;
  pulse?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      data-tone={tone === "primary" ? "solid" : undefined}
      data-state={disabled ? "dim" : undefined}
      data-next={pulse || undefined}
      data-deal
      className={cn(
        // 64px minimum target: a seven-year-old's aim on a moving tablet. A short
        // phone gives up some of it (never below 44px) so every key clears the dock.
        "answer-tile flex min-h-16 short:min-h-[max(2.75rem,8dvh)] flat:min-h-11 items-center justify-center font-display text-3xl font-black tabular-nums",
        "disabled:cursor-default",
      )}
      style={{ "--tile": TONE_HUE[tone], "--stagger": `${index * 0.025}s` } as CSSProperties}
    >
      {label}
    </button>
  );
}
