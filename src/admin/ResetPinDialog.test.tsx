// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/useI18n";
import { ResetPinDialog } from "./ResetPinDialog";

const action = vi.hoisted(() => vi.fn());
vi.mock("@/lib/convex", () => ({ convex: { action } }));

it("asks first, survives a failure, then shows the new PIN until it is dismissed", async () => {
  localStorage.setItem("math_master_lang", "en");
  action.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ pin: "012345" });
  const onClose = vi.fn();
  render(<I18nProvider><ResetPinDialog token="owner" user={{ id: "p1", name: "Ada" }} onClose={onClose} /></I18nProvider>);
  expect(action).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Reset PIN" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not save");

  fireEvent.click(screen.getByRole("button", { name: "Reset PIN" }));
  expect(await screen.findByText("012345")).toBeInTheDocument();
  expect(action).toHaveBeenLastCalledWith(expect.anything(), { token: "owner", profileId: "p1" });

  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Got it" }));
  expect(onClose).toHaveBeenCalledOnce();
});
