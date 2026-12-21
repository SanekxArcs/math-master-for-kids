// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { translate } from "@/i18n/translations";
import { I18nProvider } from "@/i18n/useI18n";

const live = vi.hoisted(() => ({ page: undefined as unknown }));
const query = vi.hoisted(() => vi.fn(async (_ref: unknown, _args: unknown): Promise<unknown> => null));
const action = vi.hoisted(() => vi.fn(async (_ref: unknown, _args: unknown): Promise<unknown> => null));
const unsent = vi.hoisted(() => vi.fn(async () => 3));
vi.mock("convex/react", () => ({ useQuery: () => live.page, useConvex: () => ({ query }), useMutation: () => vi.fn() }));
vi.mock("@/lib/convex", () => ({ convex: { action } }));
vi.mock("@/sync/outbox", () => ({ unsentCount: unsent, pendingCount: async () => 0, flush: vi.fn(), enqueue: vi.fn() }));

const { HistoryTable } = await import("./HistoryTable");
const { SessionBoundary } = await import("./ParentRoute");
const { DashboardLoading } = await import("./Dashboard");
const { ConfirmDelete } = await import("./AccountPanel");
const { ErrorBoundary } = await import("@/ErrorBoundary");

const row = (n: number) => ({ _id: `r${n}`, createdAt: n, prompt: `q${n}`, answer: 1, given: 1, isCorrect: true, ms: 1000,
  mode: "choice", pointsDelta: 1, usedHalfHalf: false, usedVisualHint: false });
/** Answers `from` down to `to`, newest first. */
const rows = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => row(from - i));
const pl = (key: Parameters<typeof translate>[1], vars?: Parameters<typeof translate>[2]) => translate("pl", key, vars);

beforeEach(() => { localStorage.setItem("math_master_lang", "pl"); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("the answer history", () => {
  const shown = () => document.querySelectorAll("tbody tr").length;

  it("adds older pages below without clearing the table", async () => {
    live.page = { rows: rows(300, 276), nextBefore: 276 };
    render(<HistoryTable token="t" />, { wrapper: I18nProvider });
    expect(shown()).toBe(25);
    for (let page = 1; page <= 11; page++) {
      const from = 300 - page * 25;
      query.mockResolvedValueOnce({ rows: rows(from, from - 24), nextBefore: page === 11 ? null : from - 24 });
      await act(async () => fireEvent.click(screen.getByText(pl("showMore"))));
      expect(query.mock.lastCall?.[1]).toMatchObject({ before: from + 1 });
      expect(shown()).toBe((page + 1) * 25);
    }
    expect(screen.queryByText(pl("showMore"))).toBeNull();
  });

  it("keeps older pages as answers arrive, but starts again rather than leave a gap", async () => {
    live.page = { rows: rows(100, 76), nextBefore: 76 };
    const view = render(<HistoryTable token="t" />, { wrapper: I18nProvider });
    live.page = { rows: rows(101, 77), nextBefore: 77 };
    view.rerender(<HistoryTable token="t" />);
    expect(shown()).toBe(26);
    live.page = { rows: rows(200, 176), nextBefore: 176 };
    view.rerender(<HistoryTable token="t" />);
    expect(shown()).toBe(25);
    expect(screen.getByText(pl("showMore"))).toBeTruthy();
  });
});

describe("a dashboard that cannot be shown", () => {
  const Broken = ({ message }: { message: string }): never => { throw new Error(message); };

  it("goes back to the PIN when the session has ended, and nowhere else", () => {
    const onEnd = vi.fn();
    render(<SessionBoundary onEnd={onEnd}><Broken message="Uncaught ConvexError: Session expired" /></SessionBoundary>);
    expect(onEnd).toHaveBeenCalledWith("sessionEnded");
    onEnd.mockClear();
    render(<ErrorBoundary><SessionBoundary onEnd={onEnd}><Broken message="boom" /></SessionBoundary></ErrorBoundary>);
    expect(onEnd).not.toHaveBeenCalled();
    expect(screen.getByText(pl("errorTitle"))).toBeTruthy();
  });

  it("says so when loading takes too long", () => {
    vi.useFakeTimers();
    render(<MemoryRouter><DashboardLoading /></MemoryRouter>, { wrapper: I18nProvider });
    expect(screen.queryByRole("status")).toBeNull();
    act(() => { vi.advanceTimersByTime(8000); });
    expect(screen.getByRole("status").textContent).toBe(pl("dashboardSlow"));
  });

  it("speaks Polish without a stored language, and warns of unsent answers before wiping", async () => {
    localStorage.clear();
    localStorage.setItem("math_master_stable", "save");
    render(<ErrorBoundary><Broken message="boom" /></ErrorBoundary>);
    expect(screen.getByText(pl("errorTitle"))).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByText(pl("errorWipe"))));
    await vi.waitFor(() => expect(screen.getByText(pl("errorWipeUnsent", { count: 3 }))).toBeTruthy());
    expect(localStorage.getItem("math_master_stable")).toBe("save");
    fireEvent.click(screen.getByText(pl("cancel")));
    expect(screen.queryByText(pl("errorWipeConfirm"))).toBeNull();
  });
});

describe("deleting a child", () => {
  it("needs the exact name and a PIN, and explains a lock", async () => {
    render(<ConfirmDelete token="t" name="Ada" device={null} onLeave={vi.fn()} onCancel={vi.fn()} />, { wrapper: I18nProvider });
    const button = screen.getByRole("button", { name: pl("adminDeleteConfirm") }) as HTMLButtonElement;
    const [name, pin] = [screen.getByRole("textbox"), screen.getByLabelText(pl("currentPin"))];
    fireEvent.change(pin, { target: { value: "1234" } });
    fireEvent.change(name, { target: { value: "Ad" } });
    expect(button.disabled).toBe(true);
    fireEvent.change(name, { target: { value: "Ada" } });
    expect(button.disabled).toBe(false);
    action.mockRejectedValueOnce(new Error("TOO_MANY_TRIES:15"));
    await act(async () => fireEvent.click(button));
    expect(screen.getByRole("alert").textContent).toBe(pl("pairLocked", { minutes: 15 }));
  });
});
