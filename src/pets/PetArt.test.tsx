// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { ACCESSORIES, SPECIES_ORDER, accessoriesFor } from "@/engine";
import { PetArt } from "./PetArt";
import { AccessoryPreview } from "./art/accessories";
import { ACCESSORY_NAME } from "./names";
import { ScenePreview } from "./Scene";

describe("PetArt", () => {
  it.each(SPECIES_ORDER)("draws the %s, not an emoji", (species) => {
    const art = render(<PetArt species={species} />).container;
    expect(art.querySelector(".pet-head")).not.toBeNull();
    expect(art.querySelector(".pet-body")).not.toBeNull();
    expect(art.querySelector("text")).toBeNull();
  });

  it.each(SPECIES_ORDER)("shows the %s's mood on the drawing itself", (species) => {
    const gone = render(<PetArt species={species} mood="gone" />).container;
    expect(gone.querySelector(".pet-vet")).not.toBeNull();

    const sad = render(<PetArt species={species} mood="sad" />).container;
    expect(sad.querySelector(".pet-tear")).not.toBeNull();
    expect(sad.querySelector(".pet-vet")).toBeNull();
  });

  it("keeps the small avatars still unless asked to move", () => {
    const still = render(<PetArt species="horse" />).container.querySelector("svg");
    expect(still?.classList.contains("pet--still")).toBe(true);

    const moving = render(<PetArt species="horse" animated />).container.querySelector("svg");
    expect(moving?.classList.contains("pet--still")).toBe(false);
  });

  it("keeps each horse's shading local when an avatar and scene share the page", () => {
    const art = render(<><PetArt species="horse" /><PetArt species="horse" animated /></>).container;
    const horses = Array.from(art.querySelectorAll("svg"));
    const ids = Array.from(art.querySelectorAll("[id]")).map((part) => part.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const horse of horses) {
      const ownIds = new Set(Array.from(horse.querySelectorAll("[id]")).map((part) => part.id));
      const fills = Array.from(horse.querySelectorAll("[fill]")).filter((part) => part.getAttribute("fill")?.startsWith("url(#"));
      expect(fills.length).toBeGreaterThan(0);
      for (const part of fills) {
        const id = part.getAttribute("fill")!.slice(5, -1);
        expect(ownIds.has(id)).toBe(true);
      }
    }
  });

  it.each(SPECIES_ORDER)("gives the %s one mud splat per quarter of cleanliness lost, never more than four", (species) => {
    const splats = (mud: number) =>
      render(<PetArt species={species} mud={mud} />).container.querySelectorAll('path[fill="#6b4423"]').length;
    expect(splats(0)).toBe(0);
    expect(splats(2)).toBe(2);
    expect(splats(9)).toBe(4);
  });

  it.each(SPECIES_ORDER)("fits everything in the %s's wardrobe", (species) => {
    for (const item of accessoriesFor(species).filter((each) => each.slot !== "home")) {
      const art = render(<PetArt species={species} worn={{ [item.slot]: item.id }} />).container;
      expect(art.querySelector(`[data-worn="${item.id}"]`), item.id).not.toBeNull();
      // Worn and actually drawn, not an empty group.
      expect(art.querySelector(`[data-worn="${item.id}"] :is(path, circle, ellipse, rect)`), item.id).not.toBeNull();
    }
  });

  it("shows only what is worn", () => {
    const art = render(<PetArt species="cat" worn={{ hat: "crown" }} />).container;
    const worn = Array.from(art.querySelectorAll("[data-worn]")).map((part) => part.getAttribute("data-worn"));
    expect(new Set(worn)).toEqual(new Set(["crown"]));
  });

  it("names every accessory and draws it for its shop tile", () => {
    for (const item of ACCESSORIES) {
      expect(ACCESSORY_NAME[item.id], item.id).toBeDefined();
      if (item.slot === "home") continue;
      const tile = render(<AccessoryPreview id={item.id} slot={item.slot} />).container;
      expect(tile.querySelector("path, circle, ellipse, rect"), item.id).not.toBeNull();
    }
  });

  it("draws a place of its own for every home, never falling back to the meadow", () => {
    const place = (home: string) => {
      const art = render(<ScenePreview home={home} />).container;
      // Gradient ids differ on every render; the shapes are what counts.
      return Array.from(art.querySelectorAll("path")).map((part) => part.getAttribute("d")).join();
    };
    const homes = ACCESSORIES.filter((item) => item.slot === "home").map((item) => place(item.id));
    expect(new Set([place("meadow"), ...homes]).size).toBe(homes.length + 1);
  });

  it("leaves a unicorn its horn whatever is on its head", () => {
    const horn = 'path[d^="M120 35L129 1"]';
    for (const item of accessoriesFor("unicorn").filter((each) => each.slot === "hat")) {
      const art = render(<PetArt species="unicorn" worn={{ hat: item.id }} />).container;
      expect(art.querySelectorAll(horn), item.id).toHaveLength(1);
    }
  });

  it("marks what is being done to the pet, and bubbles a bath", () => {
    const washed = render(<PetArt species="dog" action="wash" animated />).container;
    expect(washed.querySelector("svg")?.classList.contains("act-wash")).toBe(true);
    expect(washed.querySelector(".pet-bubble")).not.toBeNull();
  });
});
