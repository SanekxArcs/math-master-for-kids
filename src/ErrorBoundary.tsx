import { Component, type ErrorInfo, type ReactNode } from "react";
import { isChunkLoadError, recoverChunkError } from "./lib/chunkRecovery";
import { isLang, translate, type TranslationKey } from "./i18n/translations";
import { lockParentAccess } from "./sync/parentAccess";

function errorText(key: TranslationKey, vars?: Record<string, string | number>) {
  let lang: string | null = null;
  try { lang = localStorage.getItem("math_master_lang"); } catch { /* storage unavailable */ }
  return translate(isLang(lang) ? lang : "pl", key, vars);
}

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  confirming: boolean;
  /** Answers not sent yet; null when they could not be counted. */
  unsent: number | null;
}

const buttonStyle = {
  padding: "0.75rem 1.5rem",
  borderRadius: "999px",
  border: "1px solid #8886",
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
} as const;

/**
 * Last line of defence.
 *
 * A thrown error anywhere in the tree — a Convex query rejecting, a bad render
 * — otherwise unmounts everything and leaves a blank white page. On a child's
 * tablet that is indistinguishable from the app being broken forever, with no
 * way back short of clearing site data.
 *
 * Deliberately plain text and plain buttons: whatever failed, this must render.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, confirming: false, unsent: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[math-master] unhandled error", error, info.componentStack);
    void recoverChunkError(error);
    if (error.message.includes("ACCOUNT_BLOCKED")) lockParentAccess();
  }

  private reload = () => {
    window.location.reload();
  };

  private askReset = async () => {
    this.setState({ confirming: true });
    try {
      const { unsentCount } = await import("./sync/outbox");
      this.setState({ unsent: await unsentCount() });
    } catch {
      this.setState({ unsent: null });
    }
  };

  /** The last resort: what was never sent to the server is gone after this. */
  private reset = async () => {
    try {
      const { db } = await import("./sync/db");
      await db.delete();
    } catch {
      /* nothing to delete */
    }
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {
      /* private mode */
    }
    window.location.href = "/";
  };

  render() {
    if (!this.state.error) return this.props.children;

    const stale = isChunkLoadError(this.state.error);
    const offline = stale && typeof navigator !== "undefined" && !navigator.onLine;
    const { confirming, unsent } = this.state;
    const blocked = this.state.error.message.includes("ACCOUNT_BLOCKED");
    return (
      <main
        style={{
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1rem",
          padding: "2rem",
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <p style={{ fontSize: "3rem", margin: 0 }} aria-hidden>
          🛠️
        </p>
        <h1 style={{ fontSize: "1.5rem", margin: 0 }}>{errorText(offline ? "errorOfflineTitle" : stale ? "appUpdateTitle" : blocked ? "adminBlocked" : "errorTitle")}</h1>
        <p style={{ maxWidth: "32rem", opacity: 0.8, margin: 0 }}>
          {errorText(offline ? "errorOfflineMessage" : stale ? "appUpdateMessage" : blocked ? "accountBlocked" : "errorMessage")}
        </p>

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
          <button
            type="button"
            onClick={blocked ? () => { window.location.href = "/"; } : this.reload}
            style={{ ...buttonStyle, border: "none", background: "#6d28d9", color: "white", fontWeight: 700 }}
          >
            {errorText(offline ? "tryAgain" : stale ? "appUpdateReload" : blocked ? "chooseRoleAgain" : "errorReload")}
          </button>
          {offline && <button type="button" style={buttonStyle} onClick={() => { window.location.href = "/"; }}>
            {errorText("chooseRoleAgain")}
          </button>}
        </div>

        <details style={{ maxWidth: "40rem", fontSize: "0.8rem" }}>
          <summary style={{ cursor: "pointer" }}>{errorText("errorDetails")}</summary>
          <pre style={{ whiteSpace: "pre-wrap", textAlign: "left" }}>
            {this.state.error.message}
          </pre>
          {!stale && !blocked && (confirming ? (
            <div role="alert" style={{ display: "grid", gap: "0.75rem", justifyItems: "center" }}>
              <p style={{ margin: 0 }}>{errorText("errorWipeWarning")}</p>
              {unsent !== 0 && <p style={{ margin: 0, fontWeight: 700 }}>
                {unsent === null ? errorText("errorWipeUnknown") : errorText("errorWipeUnsent", { count: unsent })}
              </p>}
              <button type="button" onClick={() => void this.reset()} style={{ ...buttonStyle, borderColor: "#c22", fontWeight: 700 }}>
                {errorText("errorWipeConfirm")}
              </button>
              <button type="button" onClick={() => this.setState({ confirming: false })} style={buttonStyle}>
                {errorText("cancel")}
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => void this.askReset()} style={buttonStyle}>
              {errorText("errorWipe")}
            </button>
          ))}
        </details>
      </main>
    );
  }
}
