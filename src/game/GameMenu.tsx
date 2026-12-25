import { useState } from "react";
import { CircleHelp, KeyRound, Menu, Settings2 } from "lucide-react";
import { Link } from "react-router-dom";
import { MotionSetting } from "@/components/MotionSetting";
import { UpdateButton } from "@/components/UpdateButton";
import { useI18n } from "@/i18n/useI18n";
import { QrCode } from "@/pair/QrCode";
import { BackupButton } from "@/sync/BackupButton";
import { cn } from "@/lib/utils";
import { Backdrop, DialogTitle, GameDialog, primaryActionClass, secondaryActionClass } from "./GameDialog";

/**
 * Everything that is not playing, behind one button in the corner of the dock:
 * the walkthrough, and the things grown-ups come for. Each with its name
 * written out, which five bare icons in the dock never managed.
 */
export function GameMenu({
  pairCode,
  onHowToPlay,
  onClose,
}: {
  pairCode?: string | undefined;
  onHowToPlay: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [codeOpen, setCodeOpen] = useState(false);
  const row = cn(secondaryActionClass, "justify-start px-4 text-base");

  return (
    <Backdrop>
      <GameDialog hero={<Menu className="size-10" aria-hidden />} onClose={onClose}>
        <DialogTitle className="text-2xl">{t("menu")}</DialogTitle>
        <div className="mt-5 space-y-3">
          <button type="button" onClick={onHowToPlay} className={row}>
            <CircleHelp className="size-5 text-primary" aria-hidden />
            {t("howToPlay")}
          </button>
          <Link to="/parent" className={row}>
            <Settings2 className="size-5 text-primary" aria-hidden />
            {t("parentDashboard")}
          </Link>
          {pairCode && (
            <button type="button" onClick={() => setCodeOpen((open) => !open)} aria-expanded={codeOpen} className={row}>
              <KeyRound className="size-5 text-primary" aria-hidden />
              {t("pairingCode")}
            </button>
          )}
          {pairCode && codeOpen && (
            <div className="mx-auto flex w-44 flex-col items-center gap-2">
              <QrCode code={pairCode} className="w-full" />
              <span className="select-all font-display text-lg font-black tracking-[0.2em]">{pairCode}</span>
            </div>
          )}
          <div className="flex items-center justify-center gap-3">
            <MotionSetting />
            <BackupButton />
          </div>
          <UpdateButton />
        </div>
        <button type="button" onClick={onClose} className={cn(primaryActionClass, "mt-5")}>
          {t("keepPlaying")}
        </button>
      </GameDialog>
    </Backdrop>
  );
}
