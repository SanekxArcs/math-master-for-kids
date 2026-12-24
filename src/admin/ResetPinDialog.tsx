import { useState } from "react";
import { Check, Copy, KeyRound, Loader2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { convex } from "@/lib/convex";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/useI18n";
import { Backdrop, DialogTitle, GameDialog, ghostActionClass, primaryActionClass } from "@/game/GameDialog";

/**
 * Gives a parent who forgot their PIN a new one. Asks first, since the old PIN
 * stops at once, then shows the new one. Escape does not close it at that
 * point: the PIN cannot be shown again.
 */
export function ResetPinDialog({ token, user, onClose }: {
  token: string;
  user: { id: string; name: string };
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [pin, setPin] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const reset = async () => {
    if (!convex || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      setPin((await convex.action(api.secure.resetParentPin, { token, profileId: user.id as Id<"profiles"> })).pin);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (pin === null) return;
    try {
      await navigator.clipboard.writeText(pin);
      setCopied(true);
    } catch {
      /* no clipboard: the PIN is on screen to select by hand */
    }
  };

  return (
    <Backdrop>
      <GameDialog hero={<KeyRound className="size-10" aria-hidden />} {...(busy || pin !== null ? {} : { onClose })}>
        <DialogTitle className="text-2xl">
          {t(pin === null ? "adminResetPinTitle" : "adminNewPinTitle", { name: user.name })}
        </DialogTitle>
        <p className="mt-2 text-sm text-muted-foreground">{t(pin === null ? "adminResetPinBlurb" : "adminNewPinBlurb")}</p>
        {pin !== null && (
          <button
            type="button"
            onClick={() => void copy()}
            className="mt-5 flex w-full items-center justify-center gap-3 rounded-lg bg-secondary py-4 font-mono text-3xl font-black tracking-widest select-text"
          >
            <span role="status">{pin}</span>
            {copied ? <Check className="size-5 text-correct" aria-label={t("copied")} /> : <Copy className="size-5" aria-hidden />}
          </button>
        )}
        {failed && (
          <p role="alert" className="mt-2 text-sm font-bold text-wrong">
            {t("couldNotSave")}
          </p>
        )}
        {pin === null ? (
          <>
            <button type="button" onClick={() => void reset()} disabled={busy} className={cn(primaryActionClass, "mt-5 disabled:opacity-40")}>
              {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <KeyRound className="size-5" aria-hidden />}
              {t("adminResetPinConfirm")}
            </button>
            <button type="button" onClick={onClose} disabled={busy} className={cn(ghostActionClass, "mt-1")}>
              {t("cancel")}
            </button>
          </>
        ) : (
          <button type="button" onClick={onClose} className={cn(primaryActionClass, "mt-5")}>
            {t("gotIt")}
          </button>
        )}
      </GameDialog>
    </Backdrop>
  );
}
