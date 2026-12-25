import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation } from "convex/react";
import { AnimatePresence, motion, type MotionStyle } from "@/lib/motion";
import { Check, Copy, KeyRound, Loader2, Lock, LogOut, RefreshCw, Smartphone, Trash2, TriangleAlert, UserRound } from "lucide-react";
import { api } from "@convex/_generated/api";
import { ANY_PIN, AVATARS, CHILD_NAME_MAX, NEW_PIN } from "@/engine/account";
import { convex } from "@/lib/convex";
import { cn } from "@/lib/utils";
import { useI18n, type Translate } from "@/i18n/useI18n";
import { Backdrop, GameDialog, ghostActionClass, primaryActionClass, secondaryActionClass } from "@/game/GameDialog";
import { fieldClass, labelClass } from "@/game/WelcomeShell";
import { pendingCount } from "@/sync/outbox";
import { signOutDevice, wipeDevice } from "@/sync/signOut";
import { updatePairCode, type DeviceIdentity } from "@/sync/db";
import { Panel, PanelTitle } from "./ui";
import { QrCode } from "@/pair/QrCode";
import { waitMinutes } from "./useParentSession";

interface AccountPanelProps {
  token: string;
  profile: { id: string; name: string; avatarEmoji: string; pairCode: string };
  /** This device's own credentials, when the dashboard is open on the child's device. */
  device: DeviceIdentity | null;
  onLeave: () => void;
}

export function AccountPanel({ token, profile, device, onLeave }: AccountPanelProps) {
  return (
    <div className="space-y-4">
      <ProfileSection token={token} profile={profile} />
      <PairingSection token={token} profile={profile} />
      <PinSection token={token} />
      <Panel delay={0.12}>
        <SignOutChoices token={token} name={profile.name} device={device} onLeave={onLeave} />
      </Panel>
      <DeleteSection token={token} name={profile.name} device={device} onLeave={onLeave} />
    </div>
  );
}

function ProfileSection({ token, profile }: { token: string; profile: AccountPanelProps["profile"] }) {
  const { t } = useI18n();
  const update = useMutation(api.parent.updateProfile);
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState(profile.avatarEmoji);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  // Follow a rename made elsewhere, unless this form is mid-edit: otherwise a
  // later save would quietly put the old name back.
  const [seen, setSeen] = useState(profile);
  if (seen.name !== profile.name || seen.avatarEmoji !== profile.avatarEmoji) {
    if (name.trim() === seen.name && avatar === seen.avatarEmoji) {
      setName(profile.name);
      setAvatar(profile.avatarEmoji);
    }
    setSeen(profile);
  }
  const dirty = name.trim() !== profile.name || avatar !== profile.avatarEmoji;

  const save = async () => {
    setState("saving");
    try {
      await update({ token, name: name.trim(), avatarEmoji: avatar });
      setState("saved");
      window.setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("error");
    }
  };

  return (
    <Panel>
      <PanelTitle icon={UserRound} title={t("secProfile")} hint={t("secProfileHint")} />
      <div className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="child-name" className={labelClass}>
            {t("name")}
          </label>
          <input
            id="child-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (state === "error") setState("idle");
            }}
            maxLength={CHILD_NAME_MAX}
            autoComplete="off"
            className={fieldClass}
          />
        </div>
        <fieldset className="space-y-2">
          <legend className={labelClass}>{t("pickABuddy")}</legend>
          <div className="grid grid-cols-8 gap-1.5 pt-1">
            {AVATARS.map((emoji, index) => {
              const picked = avatar === emoji;
              return (
                <motion.button
                  key={emoji}
                  type="button"
                  onClick={() => setAvatar(emoji)}
                  aria-pressed={picked}
                  data-tone={picked ? "solid" : undefined}
                  whileTap={{ scale: 0.9 }}
                  className="answer-tile flex aspect-square items-center justify-center text-xl sm:text-2xl"
                  style={{ "--tile": `var(--option-${index % 6})` } as MotionStyle}
                >
                  <span className="relative">{emoji}</span>
                </motion.button>
              );
            })}
          </div>
        </fieldset>
        <button
          type="button"
          onClick={save}
          disabled={!dirty || name.trim().length === 0 || state === "saving"}
          className={cn(secondaryActionClass, "disabled:opacity-50", state === "saved" && "text-correct")}
        >
          {state === "saving" && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {state === "saved" && <Check className="size-4" strokeWidth={3} aria-hidden />}
          {state === "saved" ? t("profileSaved") : state === "error" ? t("couldNotSave") : t("saveProfile")}
        </button>
      </div>
    </Panel>
  );
}

function PairingSection({ token, profile }: { token: string; profile: AccountPanelProps["profile"] }) {
  const { t } = useI18n();
  const { pairCode } = profile;
  const [copied, setCopied] = useState(false);
  const [state, setState] = useState<"idle" | "asking" | "saving" | "done" | "error">("idle");
  const renew = async () => {
    if (!convex) return;
    setState("saving");
    try {
      const next = await convex.action(api.secure.newPairCode, { token });
      await updatePairCode(profile.id, next.pairCode);
      setState("done");
      window.setTimeout(() => setState("idle"), 2500);
    } catch {
      setState("error");
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pairCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the code is on screen regardless */
    }
  };
  return (
    <Panel delay={0.04}>
      <PanelTitle icon={KeyRound} title={t("pairingCode")} hint={t("pairingCodeHint")} hue="var(--option-1)" />
      <div className="flex flex-wrap items-center gap-4">
        <QrCode code={pairCode} className="size-32 shrink-0" />
        <div className="space-y-2">
        <p className="flex gap-1" role="img" aria-label={pairCode.split("").join(" ")}>
          {pairCode.split("").map((char, index) => (
            <span
              key={`${char}-${index}`}
              className="answer-tile flex h-11 w-9 items-center justify-center font-display text-xl font-black"
              style={{ "--tile": `var(--option-${index % 6})` } as React.CSSProperties}
            >
              <span className="relative">{char}</span>
            </span>
          ))}
        </p>
        <button type="button" onClick={copy} className={cn(ghostActionClass, "w-auto px-3", copied && "text-correct")}>
          {copied ? <Check className="size-4" strokeWidth={3} aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? t("copied") : t("copyCode")}
        </button>
        <p className="max-w-60 text-xs text-muted-foreground">{t("qrHint")}</p>
        </div>
      </div>
      <div className="mt-4 border-t border-border/60 pt-3">
        <p className="text-xs text-muted-foreground">{t("newCodeHint")}</p>
        {state === "asking" ? (
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={renew} className={cn(secondaryActionClass, "w-auto px-4 py-2 text-sm")}>
              {t("newCodeConfirm")}
            </button>
            <button type="button" onClick={() => setState("idle")} className={cn(ghostActionClass, "w-auto px-3 text-sm")}>
              {t("cancel")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setState("asking")}
            disabled={state === "saving" || state === "done"}
            className={cn(ghostActionClass, "w-auto px-3", state === "done" && "text-correct")}
          >
            {state === "saving" ? <Loader2 className="size-4 animate-spin" aria-hidden />
              : state === "done" ? <Check className="size-4" strokeWidth={3} aria-hidden />
              : <RefreshCw className="size-4" aria-hidden />}
            {t(state === "done" ? "newCodeDone" : "newCode")}
          </button>
        )}
        {state === "error" && <p role="alert" className="mt-1 text-sm font-bold text-wrong">{t("couldNotSave")}</p>}
      </div>
    </Panel>
  );
}

/** What went wrong with an action that asks for the current PIN again. */
function pinError(t: Translate, cause: unknown): string {
  const minutes = waitMinutes(cause);
  if (minutes !== null) return t("pairLocked", { minutes });
  if (String(cause).includes("NAME_MISMATCH")) return t("deleteChildName");
  return String(cause).includes("current PIN") ? t("pinWrongCurrent") : t("couldNotSave");
}

function PinSection({ token }: { token: string }) {
  const { t } = useI18n();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  const digits = (value: string) => value.replace(/\D/g, "").slice(0, 8);
  const ready = ANY_PIN.test(current) && NEW_PIN.test(next) && next === repeat && state !== "saving";

  const change = async () => {
    if (!convex || !ready) return;
    setState("saving");
    setError(null);
    try {
      await convex.action(api.secure.changePin, { token, currentPin: current, newPin: next });
      setState("saved");
      setCurrent("");
      setNext("");
      setRepeat("");
      window.setTimeout(() => setState("idle"), 2500);
    } catch (cause) {
      setState("idle");
      setError(pinError(t, cause));
    }
  };

  const field = (id: string, label: string, value: string, onChange: (value: string) => void, auto: string) => (
    <div className="space-y-1.5">
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => {
          setError(null);
          onChange(digits(event.target.value));
        }}
        type="password"
        inputMode="numeric"
        autoComplete={auto}
        className={cn(fieldClass, "text-center tracking-[0.4em]")}
      />
    </div>
  );

  return (
    <Panel delay={0.08}>
      <PanelTitle icon={Lock} title={t("changePin")} hint={t("changePinHint")} hue="var(--foreground)" />
      <div className="grid gap-3 sm:grid-cols-3">
        {field("pin-current", t("currentPin"), current, setCurrent, "current-password")}
        {field("pin-new", t("newPin"), next, setNext, "new-password")}
        {field("pin-repeat", t("repeat"), repeat, setRepeat, "new-password")}
      </div>
      {next.length > 0 && next.length < 6 && (
        <p className="mt-2 text-xs text-muted-foreground">{t("pinTooShort")}</p>
      )}
      {repeat.length > 0 && next !== repeat && (
        <p className="mt-2 text-xs font-bold text-wrong">{t("pinsDoNotMatch")}</p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-bold text-wrong">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={change}
        disabled={!ready}
        className={cn(secondaryActionClass, "mt-4 disabled:opacity-50", state === "saved" && "text-correct")}
      >
        {state === "saving" && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {state === "saved" && <Check className="size-4" strokeWidth={3} aria-hidden />}
        {state === "saved" ? t("pinChanged") : t("changePin")}
      </button>
    </Panel>
  );
}

/**
 * The two ways out, side by side so the difference is obvious: locking the
 * dashboard again, and taking the child's profile off this device entirely.
 */
export function SignOutChoices({
  token,
  name,
  device,
  onLeave,
}: {
  token: string;
  name: string;
  device: DeviceIdentity | null;
  onLeave: () => void;
}) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <PanelTitle icon={LogOut} title={t("signOut")} hue="var(--wrong)" />
      <div className="space-y-2.5">
        <Choice icon={Lock} title={t("leaveDashboard")} hint={t("leaveDashboardHint")} onClick={onLeave} />
        {device ? (
          <Choice
            icon={Smartphone}
            title={t("signOutDevice")}
            hint={t("signOutDeviceHint", { name })}
            onClick={() => setConfirming(true)}
            danger
          />
        ) : (
          <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">{t("signOutElsewhere")}</p>
        )}
      </div>
      <AnimatePresence>
        {confirming && device && (
          <ConfirmSignOut token={token} name={name} device={device} onCancel={() => setConfirming(false)} />
        )}
      </AnimatePresence>
    </>
  );
}

function Choice({
  icon: Icon,
  title,
  hint,
  onClick,
  danger = false,
}: {
  icon: typeof Lock;
  title: string;
  hint: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-start gap-3 rounded-lg border-2 p-3 text-left transition-colors focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none",
        danger ? "border-wrong/30 hover:border-wrong/60 hover:bg-wrong/5" : "border-border hover:border-primary/40 hover:bg-secondary/50",
      )}
    >
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full",
          danger ? "bg-wrong/12 text-wrong" : "bg-secondary text-secondary-foreground",
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className={cn("block font-bold", danger && "text-wrong")}>{title}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
  );
}

/**
 * The last check before the device forgets the child. It says what goes, what
 * is kept safe, and — if the device is offline or behind — what would be lost.
 */
function ConfirmSignOut({
  token,
  name,
  device,
  onCancel,
}: {
  token: string;
  name: string;
  device: DeviceIdentity;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const online = typeof navigator === "undefined" || navigator.onLine;

  useEffect(() => {
    void pendingCount().then(setPending).catch(() => setPending(0));
  }, []);

  // Portalled: the panel it opens from is animated, and a transformed
  // ancestor would pin this "fixed" overlay inside the panel instead of the page.
  return createPortal(
    <Backdrop>
      <GameDialog tone="lost" hero={<Smartphone className="size-10" aria-hidden />}>
        <h2 className="font-display text-2xl font-black">{t("signOutConfirmTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("signOutDeviceHint", { name })}</p>
        {failed && <p role="alert" className="mt-4 text-sm font-bold text-wrong">{t("backupFailed")}</p>}
        {(pending > 0 || !online) && (
          <p className="mt-4 flex items-start gap-2 rounded-lg bg-wrong/10 p-3 text-left text-sm font-bold text-wrong">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {pending > 0 ? t("signOutPending", { count: pending }) : t("signOutOffline")}
          </p>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setFailed(false);
            void signOutDevice(device, token).catch(() => {
              setFailed(true);
              setBusy(false);
            });
          }}
          className={cn(primaryActionClass, "mt-6 from-wrong to-wrong/80 shadow-[0_10px_24px_-10px_var(--wrong)]")}
        >
          {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <LogOut className="size-5" aria-hidden />}
          {busy ? t("signingOut") : t("signOutConfirm")}
        </button>
        <button type="button" onClick={onCancel} disabled={busy} className={cn(ghostActionClass, "mt-1")}>
          {t("cancel")}
        </button>
      </GameDialog>
    </Backdrop>,
    document.body,
  );
}

/** Deleting the child for good, everywhere: set apart from signing out, and asking for more. */
function DeleteSection({ token, name, device, onLeave }: {
  token: string;
  name: string;
  device: DeviceIdentity | null;
  onLeave: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Panel delay={0.16}>
      <PanelTitle icon={Trash2} title={t("deleteChildTitle")} hint={t("deleteChildHint", { name })} hue="var(--wrong)" />
      <button type="button" onClick={() => setOpen(true)} className={cn(ghostActionClass, "w-auto px-3 text-wrong")}>
        <Trash2 className="size-4" aria-hidden />
        {t("deleteChildOpen")}
      </button>
      <AnimatePresence>
        {open && <ConfirmDelete token={token} name={name} device={device} onLeave={onLeave} onCancel={() => setOpen(false)} />}
      </AnimatePresence>
    </Panel>
  );
}

export function ConfirmDelete({ token, name, device, onLeave, onCancel }: {
  token: string;
  name: string;
  device: DeviceIdentity | null;
  onLeave: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = typed.trim() === name.trim() && ANY_PIN.test(pin) && !busy;

  const remove = async () => {
    if (!convex || !ready) return;
    setBusy(true);
    setError(null);
    try {
      await convex.action(api.secure.deleteChild, { token, pin, confirmName: typed });
    } catch (cause) {
      setError(pinError(t, cause));
      setBusy(false);
      return;
    }
    onLeave();
    // Only this child's own device holds anything of theirs to clear.
    if (device) await wipeDevice(device);
    else window.location.assign("/");
  };

  return createPortal(
    <Backdrop>
      <GameDialog tone="lost" hero={<Trash2 className="size-10" aria-hidden />}>
        <form onSubmit={(event) => { event.preventDefault(); void remove(); }}>
          <h2 className="font-display text-2xl font-black">{t("adminDeleteTitle", { name })}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("adminDeleteBlurb")}</p>
          <div className="mt-4 space-y-3 text-left">
            <label className={cn(labelClass, "block")}>
              {t("adminDeleteType", { name })}
              <input
                value={typed}
                onChange={(event) => { setError(null); setTyped(event.target.value); }}
                autoComplete="off"
                className={cn(fieldClass, "mt-1")}
              />
            </label>
            <label className={cn(labelClass, "block")}>
              {t("currentPin")}
              <input
                value={pin}
                onChange={(event) => { setError(null); setPin(event.target.value.replace(/\D/g, "").slice(0, 8)); }}
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                className={cn(fieldClass, "mt-1 text-center tracking-[0.4em]")}
              />
            </label>
          </div>
          {error && <p role="alert" className="mt-3 text-sm font-bold text-wrong">{error}</p>}
          <button
            type="submit"
            disabled={!ready}
            className={cn(primaryActionClass, "mt-5 from-wrong to-wrong/80 shadow-[0_10px_24px_-10px_var(--wrong)] disabled:opacity-40")}
          >
            {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Trash2 className="size-5" aria-hidden />}
            {t("adminDeleteConfirm")}
          </button>
          <button type="button" onClick={onCancel} disabled={busy} className={cn(ghostActionClass, "mt-1")}>
            {t("cancel")}
          </button>
        </form>
      </GameDialog>
    </Backdrop>,
    document.body,
  );
}
