import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

it("allows exactly the inline script index.html has", () => {
  // Vercel builds from a checkout with LF line endings; a Windows one has CRLF.
  const html = read("index.html").replaceAll("\r\n", "\n");
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]!);
  const { headers } = JSON.parse(read("vercel.json")) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const policy = headers.find((entry) => entry.source === "/(.*)")?.headers
    .find((header) => header.key === "Content-Security-Policy")?.value ?? "";
  const hashes = inline.map((script) => `'sha256-${createHash("sha256").update(script).digest("base64")}'`);
  expect(policy.match(/'sha256-[^']+'/g)).toEqual(hashes);
});
