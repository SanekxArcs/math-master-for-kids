/**
 * Draws every wearable on every pet, to check the fit by eye.
 * Usage: node outputs/wardrobe-review/preview.mjs <out dir> [slot | "tiles" | "looks" | "moods"]
 */
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const [out = "outputs/wardrobe-review", only] = process.argv.slice(2);
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error" });
try {
  const { PetArt } = await server.ssrLoadModule("/src/pets/PetArt.tsx");
  const { AccessoryPreview } = await server.ssrLoadModule("/src/pets/art/accessories.tsx");
  const { ACCESSORIES, SPECIES_ORDER, accessoriesFor } = await server.ssrLoadModule("/src/engine/index.ts");
  const css = await fs.readFile("src/pets/pet-art.css", "utf8");
  let n = 0;
  const draw = (type, props) => renderToStaticMarkup(createElement(type, props), { identifierPrefix: `p${n++}-` });
  const pet = (species, worn, mood = "ok") => `<div class="c">${draw(PetArt, { species, worn, mood })}</div>`;
  const shoot = async (name, rows, cols, size) => {
    const html = `<!doctype html><meta charset="utf-8"><style>${css}
      body{margin:0;background:#cfeaf6;font:11px system-ui}.g{display:grid;grid-template-columns:repeat(${cols},${size}px)}
      .c{width:${size}px;height:${size}px;box-sizing:border-box;padding:${Math.round(size * 0.07)}px;position:relative;outline:1px solid #a9cfe0}
      .c svg{width:100%;height:100%}.c b{position:absolute;left:3px;top:1px}</style><div class="g">${rows.join("")}</div>`;
    const file = path.resolve(out, `${name}.html`);
    await fs.mkdir(out, { recursive: true });
    await fs.writeFile(file, html);
    execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${cols * size},${Math.ceil(rows.length / cols) * size}`, `--screenshot=${path.resolve(out, `${name}.png`)}`, pathToFileURL(file).href], { stdio: "ignore" });
    await fs.rm(file);
  };
  const wearable = ACCESSORIES.filter((item) => item.slot !== "home");
  for (const slot of ["hat", "neck", "face", "back"]) {
    if (only && only !== slot) continue;
    const items = wearable.filter((item) => item.slot === slot);
    for (let i = 0; i < items.length; i += 5) {
      const rows = items.slice(i, i + 5).flatMap((item) =>
        SPECIES_ORDER.map((species) => (accessoriesFor(species).includes(item) ? pet(species, { [slot]: item.id }) : `<div class="c"></div>`)));
      await shoot(`${slot}-${i / 5 + 1}`, rows, 6, 260);
    }
  }
  if (!only || only === "tiles") {
    await shoot("tiles", wearable.map((item) => `<div class="c"><b>${item.id}</b>${draw(AccessoryPreview, { id: item.id, slot: item.slot })}</div>`), 8, 170);
  }
  const has = (id) => ACCESSORIES.some((item) => item.id === id);
  const looks = [
    { hat: "crown", neck: "pearls", back: "cape" },
    { hat: "wizardHat", face: "roundGlasses", neck: "bowTie", back: "wings" },
    { hat: "micHeadset", face: "starShades", neck: "goldenNecklace", back: "hunterSword" },
    { hat: "cowboyHat", neck: "bandana", face: "sunglasses" },
    { hat: "santaHat", neck: "scarf", back: "backpack" },
  ].map((worn) => Object.fromEntries(Object.entries(worn).filter(([, id]) => has(id))));
  if (!only || only === "looks") await shoot("looks", looks.flatMap((worn) => SPECIES_ORDER.map((s) => pet(s, worn))), 6, 260);
  if (!only || only === "moods") {
    await shoot("moods", ["happy", "sad", "asleep", "vacation"].flatMap((mood, i) => SPECIES_ORDER.map((s) => pet(s, mood === "vacation" ? {} : looks[i], mood))), 6, 260);
  }
} finally {
  await server.close();
}
