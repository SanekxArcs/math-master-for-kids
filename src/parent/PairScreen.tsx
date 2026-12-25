import { useState } from "react";
import { motion } from "@/lib/motion";
import { ArrowLeft, LineChart, Loader2, Lock } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { parsePairCode } from "@/pair/pairLink";
import { ScanButton } from "@/pair/QrScanner";
import { cn } from "@/lib/utils";
import { ghostActionClass, primaryActionClass } from "@/game/GameDialog";
import { WelcomeCard, WelcomeShell, fieldClass, labelClass } from "@/game/WelcomeShell";
import type { TranslationKey } from "@/i18n/translations";
import { useI18n } from "@/i18n/useI18n";

interface PairScreenProps {
  onSubmit: (pairCode: string, pin: string) => Promise<boolean>;
  error: TranslationKey | null;
  errorVars?: Record<string, number> | undefined;
  busy: boolean;
  /** The child whose profile this device holds: then only the PIN is asked for. */
  device?: { pairCode: string; name: string } | null;
  onBack?: () => void;
}

export function PairScreen({ onSubmit, error, errorVars, busy, device = null, onBack }: PairScreenProps) {
  const { t } = useI18n();
  // Arriving from a scanned QR code.
  const [params] = useSearchParams();
  const fromLink = parsePairCode(params.get("code") ?? "");
  const [typedCode, setTypedCode] = useState(fromLink ?? "");
  const pairCode = device?.pairCode ?? typedCode;
  const [pin, setPin] = useState("");

  const ready = pairCode.length === 6 && pin.length >= 4 && !busy;

  return (
    <WelcomeShell>
      <WelcomeCard
        as="form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) void onSubmit(pairCode, pin);
        }}
        hero={<LineChart className="size-10 text-primary" aria-hidden />}
        className="space-y-6"
      >
        <div className="text-center">
          <h1 className="font-display text-3xl font-black">{t("parentDashboard")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {device ? t("onThisDevice", { name: device.name }) : t("pairBlurb")}
          </p>
        </div>

        {!device && <div className="space-y-2">
          <label htmlFor="pair-code" className={labelClass}>
            {t("pairingCode")}
          </label>
          <input
            id="pair-code"
            value={pairCode}
            onChange={(event) => {
              // The code alphabet is uppercase and unambiguous; normalising here
              // means a parent reading it off a screen never fails on case.
              setTypedCode(
                event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6),
              );
            }}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="ABC234"
            className={cn(fieldClass, "text-center text-2xl tracking-[0.35em]")}
          />
          <ScanButton onCode={setTypedCode} />
        </div>}

        <div className="space-y-2">
          <label htmlFor="pin" className={labelClass}>
            {t("pin")}
          </label>
          <input
            id="pin"
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 8))}
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            // The code is already there: straight to the PIN.
            autoFocus={Boolean(device || fromLink)}
            className={cn(fieldClass, "text-center text-2xl tracking-[0.4em]")}
          />
        </div>

        {error && (
          <motion.p
            role="alert"
            key={error}
            animate={{ x: [0, -8, 7, -4, 0] }}
            transition={{ duration: 0.4 }}
            className="rounded-lg bg-wrong/10 px-3 py-2 text-sm font-bold text-wrong"
          >
            {t(error, errorVars)}
          </motion.p>
        )}

        <div className="space-y-1">
          <button
            type="submit"
            disabled={!ready}
            className={cn(primaryActionClass, "disabled:pointer-events-none disabled:opacity-40")}
          >
            {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Lock className="size-5" aria-hidden />}
            {t("signIn")}
          </button>
          {onBack ? <button type="button" className={ghostActionClass} onClick={onBack}>{t("chooseRoleAgain")}</button> : <Link to="/" className={cn(ghostActionClass, "text-sm")}>
            <ArrowLeft className="size-4" aria-hidden />
            {t("backToGame")}
          </Link>}
        </div>
      </WelcomeCard>
    </WelcomeShell>
  );
}
