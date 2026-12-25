// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nProvider } from "@/i18n/useI18n";
import { UpdateButton } from "@/components/UpdateButton";
import { updateApp } from "./updateApp";

const unregister = vi.fn(async () => true);
const remove = vi.fn(async () => true);
const server = vi.fn(async () => new Response("worker"));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", server);
  vi.stubGlobal("caches", { keys: async () => ["precache", "on-demand-assets"], delete: remove });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistrations: async () => [{ unregister }] } });
});
afterEach(() => { vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, "serviceWorker"); });

it("drops the worker and every cache before reloading, and keeps the child's data", async () => {
  localStorage.setItem("math_master_stable", "child save");
  const reload = vi.fn(() => {
    expect(unregister).toHaveBeenCalledOnce();
    expect(remove.mock.calls).toEqual([["precache"], ["on-demand-assets"]]);
  });
  await updateApp(reload);
  expect(reload).toHaveBeenCalledOnce();
  expect(localStorage.getItem("math_master_stable")).toBe("child save");
});

it.each([
  ["offline", () => Promise.reject(new TypeError("offline"))],
  ["a server error", () => Promise.resolve(new Response("", { status: 503 }))],
])("keeps the working copy on %s", async (_name, answer) => {
  server.mockImplementationOnce(answer);
  const reload = vi.fn();
  await expect(updateApp(reload)).rejects.toThrow();
  expect(unregister).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

it("says so when there is no connection, and can be tried again", async () => {
  localStorage.setItem("math_master_lang", "en");
  server.mockRejectedValueOnce(new TypeError("offline"));
  render(<I18nProvider><UpdateButton /></I18nProvider>);
  await userEvent.setup().click(screen.getByRole("button", { name: "Update the app" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("No connection");
  expect(screen.getByRole("button", { name: "Update the app" })).toBeEnabled();
});
