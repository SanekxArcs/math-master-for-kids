/**
 * Draws every home as the pets screen shows it on a phone, with the corners the
 * name, the star and the stat bars cover, then as a wide screen and a shop tile.
 * Usage: node outputs/wardrobe-review/scenes.mjs <out dir>
 */
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const [out = "outputs/wardrobe-review"] = process.argv.slice(2);
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error" });
try {
  const { PetArt } = await server.ssrLoadModule("/src/pets/PetArt.tsx");
  const { Scene, ScenePreview } = await server.ssrLoadModule("/src/pets/Scene.tsx");
  const css = (await fs.readFile("src/pets/pet-art.css", "utf8")) + (await fs.readFile("src/pets/scene.css", "utf8"));
  let n = 0;
  const draw = (el) => renderToStaticMarkup(el, { identifierPrefix: `p${n++}-` });
  const homes = ["meadow", "beach", "snow", "candy", "castle", "space", "seoul", "stage"];
  const pets = ["cat", "dog", "bunny", "tiger", "horse", "unicorn", "cat", "bunny"];
  const scene = (home, i) => draw(createElement(Scene, { home }, createElement(PetArt, { species: pets[i], className: "animal" })));
  const covers = `<i style="left:12px;top:12px;width:78px;height:40px"></i><i style="right:12px;top:12px;width:44px;height:44px"></i>${[12, 49].map((x) => `<i style="left:${x}px;bottom:12px;width:31px;height:99px"></i><i style="right:${x}px;bottom:12px;width:31px;height:99px"></i>`).join("")}`;
  const html = `<!doctype html><meta charset="utf-8"><style>${css}
    body{margin:0;background:#222;width:1420px}.r{display:flex;flex-wrap:wrap;gap:8px;padding:4px}
    .p{position:relative;width:346px;height:253px;overflow:hidden}.w{position:relative;width:466px;height:230px;overflow:hidden}
    .p>div,.w>div{height:100%;position:relative;display:flex;justify-content:center;align-items:flex-end}.scene{position:absolute;inset:0;width:100%;height:100%}
    .t{width:160px;height:120px}.t .scene{position:static}.animal{position:relative;width:200px;height:200px;margin-bottom:24px}
    .pet *,.pet,.scene *{animation:none!important}.scene-cloud{display:none}.p i{position:absolute;background:#201c30aa;border-radius:16px}</style>
    <div class="r">${homes.map((h, i) => `<div class="p">${scene(h, i)}${covers}</div>`).join("")}</div>
    <div class="r">${homes.map((h) => `<div class="t">${draw(createElement(ScenePreview, { home: h }))}</div>`).join("")}</div>
    <div class="r">${homes.slice(1).map((h, i) => `<div class="w">${scene(h, i + 1)}</div>`).join("")}</div>`;
  await fs.mkdir(out, { recursive: true });
  const file = path.resolve(out, "scenes.html");
  await fs.writeFile(file, html);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1420,1390", `--screenshot=${path.resolve(out, "scenes.png")}`, pathToFileURL(file).href], { stdio: "ignore" });
  await fs.rm(file);
} finally {
  await server.close();
}
