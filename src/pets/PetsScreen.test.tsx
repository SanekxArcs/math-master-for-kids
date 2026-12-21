// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { NEW_STABLE, REVIVE_PRICE, SPECIES, newPet, type Pet, type Stable } from "@/engine";
import { I18nProvider } from "@/i18n/useI18n";
import { parseStable } from "@/game/useStable";
import { PetsScreen } from "./PetsScreen";

const KEY = "math_master_stable";

function seed(pets: Pet[], coins: number) {
  const stable: Stable = { ...NEW_STABLE, coins, pets, activeId: pets[0]?.id ?? null, savedAt: 1 };
  localStorage.setItem(KEY, JSON.stringify(stable));
}

function saved(): Stable {
  return parseStable(localStorage.getItem(KEY));
}

function renderPets() {
  localStorage.setItem("math_master_lang", "en");
  return render(
    <I18nProvider>
      <MemoryRouter>
        <PetsScreen />
      </MemoryRouter>
    </I18nProvider>,
  );
}

async function openCategory(user: ReturnType<typeof userEvent.setup>, name: string) {
  if (!screen.queryByRole("button", { name })) await user.click(screen.getByRole("button", { name: /Pet shop/ }));
  await user.click(screen.getByRole("button", { name }));
}

describe("PetsScreen", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("lets a sleeping pet sleep: no care until a sum is solved", () => {
    const horse = newPet("horse", "Sparky", Date.now());
    const stable: Stable = { ...NEW_STABLE, coins: 20, pets: [horse], activeId: "horse", savedAt: 1, asleepSince: 1 };
    localStorage.setItem(KEY, JSON.stringify(stable));
    renderPets();

    expect(document.querySelector(".pet-care-animal")).toHaveClass("mood-asleep");
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Pet shop/ }));
    expect(screen.getByRole("button", { name: "Use Hay, in stock: 0" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Hay, 2 coins" })).toBeEnabled();
  });

  it("shows the pet message as a temporary bubble only after the animal is tapped", () => {
    seed([newPet("horse", "Bella", Date.now())], 10);
    const view = renderPets();
    expect(screen.queryByRole("status")).toBeNull();
    const animal = view.container.querySelector(".pet-care-animal")?.closest("button");
    expect(animal).not.toBeNull();
    fireEvent.pointerDown(animal!, { clientX: 190, clientY: 180 });
    expect(screen.getByRole("status")).toHaveTextContent("Bella is very happy!");
    expect(screen.getByRole("status")).toHaveClass("pet-speech");
  });

  it("holds the paused game, with the way to finish for today", () => {
    seed([newPet("horse", "Sparky", Date.now())], 10);
    localStorage.setItem(
      "math_master_session",
      JSON.stringify({
        savedAt: Date.now(),
        score: { rawPoints: 40, goodStreak: 2, badStreak: 0, bestStreak: 3, correct: 4, wrong: 1 },
      }),
    );
    renderPets();

    const paused = screen.getByRole("region", { name: "Game paused" });
    expect(within(paused).getByRole("button", { name: /Finish for today/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Keep playing" })).toBeInTheDocument();
  });

  it("pins a favorite first and keeps it while caring for another pet and after reload", async () => {
    const user = userEvent.setup();
    seed([newPet("horse", "Bella", Date.now()), newPet("cat", "Rudy", Date.now())], 100);
    const view = renderPets();
    await user.click(screen.getByRole("button", { name: "Rudy" }));
    await user.click(screen.getByRole("button", { name: "Make Rudy your favorite" }));
    expect(saved().favoriteId).toBe("cat");
    const tabs = screen.getByRole("navigation", { name: "My pets" });
    expect(within(tabs).getAllByRole("button")[0]).toHaveAccessibleName("Rudy");
    expect(screen.getByRole("button", { name: "Rudy is your favorite" })).toHaveAttribute("aria-pressed", "true");
    await user.click(within(tabs).getByRole("button", { name: "Bella" }));
    expect(saved()).toMatchObject({ activeId: "horse", favoriteId: "cat" });
    view.unmount();
    renderPets();
    expect(within(screen.getByRole("navigation", { name: "My pets" })).getAllByRole("button")[0]).toHaveAccessibleName("Rudy");
    expect(saved().favoriteId).toBe("cat");
  });

  it("starts with a free horse, named by the child", async () => {
    const user = userEvent.setup();
    renderPets();

    await user.type(screen.getByLabelText("Your pet's name"), "Bella");
    await user.click(screen.getByRole("button", { name: "Adopt" }));

    expect(await screen.findByRole("heading", { name: "Bella" })).toBeInTheDocument();
    expect(saved().pets[0]).toMatchObject({ species: "horse", name: "Bella" });
    expect(saved().coins).toBe(10);
  });

  it("renames the pet whenever the child likes", async () => {
    const user = userEvent.setup();
    seed([newPet("horse", "Bella", Date.now())], 10);
    renderPets();

    await user.click(screen.getByRole("button", { name: "Change Bella's name" }));
    const dialog = screen.getByRole("dialog");
    const field = within(dialog).getByLabelText("Your pet's name");
    await user.clear(field);
    await user.type(field, "Star");
    await user.click(within(dialog).getByRole("button", { name: "Save name" }));

    expect(await screen.findByRole("heading", { name: "Star" })).toBeInTheDocument();
    expect(saved().pets[0]!.name).toBe("Star");
    expect(saved().coins).toBe(10);
  });

  it("has one collapsed shop with stock and purchases together, including for a full pet", async () => {
    const user = userEvent.setup();
    seed([{ ...newPet("horse", "Bella", Date.now()), food: 100, happy: 100 }], 20);
    const view = renderPets();
    expect(view.container.querySelector(".pet-supply-shelf")).toBeNull();
    expect(screen.queryByRole("button", { name: "Feed" })).toBeNull();
    expect(screen.getByRole("button", { name: /Pet shop/ })).toHaveAttribute("aria-expanded", "false");
    await openCategory(user, "Feed");
    const quantity = screen.getByRole("spinbutton", { name: "Quantity: Hay" });
    await user.clear(quantity);
    await user.type(quantity, "3");
    await user.click(screen.getByRole("button", { name: "Hay, 6 coins" }));
    expect(saved().inventory?.hay).toBe(3);
    expect(saved().coins).toBe(14);
    expect(screen.getByRole("button", { name: "Use Hay, in stock: 3" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Use Hay, in stock: 3" }).closest("article")).toHaveTextContent("In stock: 3");
    await user.click(screen.getByRole("button", { name: "Close options" }));
    expect(screen.queryByRole("button", { name: /Use Hay/ })).toBeNull();
  });

  it("feeds a hungry pet with one tap, buying the food on the way", async () => {
    const user = userEvent.setup();
    seed([{ ...newPet("horse", "Bella", Date.now()), food: 30 }], 10);
    renderPets();

    // 70 missing: oats (+45 for 5 coins) is the most helpful thing that fits.
    await user.click(screen.getByRole("button", { name: "Feed: Bella, 5 coins" }));
    expect(saved().coins).toBe(5);
    expect(saved().pets[0]!.food).toBeCloseTo(75, 0);
    expect(saved().inventory?.oats ?? 0).toBe(0);
  });

  it("keeps the way back to the sums off the adopt button when there is no pet yet", () => {
    renderPets();
    expect(screen.getByRole("link", { name: "Later. Back to the sums" })).toHaveAttribute("href", "/play");
    expect(screen.queryByRole("link", { name: "Back to the game" })).toBeNull();
  });

  it("buys into supplies, then feeds without charging again", async () => {
    const user = userEvent.setup();
    seed([{ ...newPet("horse", "Bella", Date.now()), food: 30 }], 10);
    renderPets();

    await openCategory(user, "Feed");
    await user.click(within(screen.getByRole("region", { name: "Care options" })).getByRole("button", { name: "Hay, 2 coins" }));

    await waitFor(() => expect(saved().coins).toBe(8));
    expect(saved().inventory?.hay).toBe(1);
    expect(saved().pets[0]!.food).toBeCloseTo(30, 1);
    await user.click(screen.getByRole("button", { name: "Use Hay, in stock: 1" }));
    expect(saved().inventory?.hay ?? 0).toBe(0);
    expect(saved().coins).toBe(8);
    expect(screen.getByRole("progressbar", { name: "Food" })).toHaveAttribute("aria-valuenow", "55");
  });

  it("offers care beside the animal, switches options, and keeps its reaction visible", async () => {
    const user = userEvent.setup();
    seed([{ ...newPet("horse", "Bella", Date.now()), food: 30, clean: 30 }], 30);
    const view = renderPets();
    await openCategory(user, "Feed");
    const options = screen.getByRole("region", { name: "Care options" });
    await user.click(within(options).getByRole("button", { name: "Hay, 2 coins" }));
    expect(saved().coins).toBe(28);
    await user.click(screen.getByRole("button", { name: "Use Hay, in stock: 1" }));
    expect(view.container.querySelector(".pet-care-dock .pet-horse")).toHaveClass("act-eat");
    expect(screen.getByRole("progressbar", { name: "Food" })).toHaveAttribute("aria-orientation", "vertical");
    expect(screen.getByRole("button", { name: "Feed" })).toHaveAttribute("aria-pressed", "true");
    await openCategory(user, "Wash");
    expect(within(options).queryByRole("button", { name: /Hay/ })).toBeNull();
    await user.click(within(options).getByRole("button", { name: "Sponge, 2 coins" }));
    await user.click(screen.getByRole("button", { name: "Use Sponge, in stock: 1" }));
    expect(view.container.querySelector(".pet-care-dock .pet-horse")).toHaveClass("act-wash");
    await user.click(screen.getByRole("button", { name: "Close options" }));
    expect(screen.queryByRole("region", { name: "Care options" })).toBeNull();
  });

  it("allows stocking supplies but prevents unaffordable purchases", async () => {
    const user = userEvent.setup();
    seed([newPet("horse", "Bella", Date.now())], 3);
    renderPets();

    await openCategory(user, "Heal");
    const medicine = within(screen.getByRole("region", { name: "Care options" })).getByRole("button", { name: "Medicine, 12 coins" });
    expect(medicine).toBeDisabled();
    expect(medicine.closest("article")).toHaveTextContent("9 more");
    await openCategory(user, "Wash");
    expect(within(screen.getByRole("region", { name: "Care options" })).getByRole("button", { name: "Shower, 5 coins" }).closest("article")).toHaveTextContent("2 more");
  });

  it("adopts an orange cat for coins, with its own menu, and switches back", async () => {
    const user = userEvent.setup();
    seed([newPet("horse", "Bella", Date.now())], SPECIES.cat.price + 5);
    renderPets();

    await user.click(screen.getByRole("button", { name: /New pet/ }));
    const dialog = screen.getByRole("dialog");
    // Too dear for now, but shown, so there is something to save up for.
    expect(within(dialog).getByRole("button", { name: /Unicorn/ })).toBeDisabled();

    await user.click(within(dialog).getByRole("button", { name: /Orange cat/ }));
    await user.type(within(dialog).getByLabelText("Your pet's name"), "Rudy");
    await user.click(within(dialog).getByRole("button", { name: /Adopt · 🪙 60/ }));

    expect(await screen.findByRole("heading", { name: "Rudy" })).toBeInTheDocument();
    expect(saved().coins).toBe(5);
    expect(saved().pets.map((pet) => pet.species)).toEqual(["horse", "cat"]);
    await openCategory(user, "Feed");
    expect(within(screen.getByRole("region", { name: "Care options" })).getByRole("button", { name: /^Fish,/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hay/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Bella" }));
    expect(await screen.findByRole("heading", { name: "Bella" })).toBeInTheDocument();
    await openCategory(user, "Feed");
    expect(within(screen.getByRole("region", { name: "Care options" })).getByRole("button", { name: /^Hay,/ })).toBeInTheDocument();
  });

  it("dresses the pet up: try it on, buy it, and it is on", async () => {
    const user = userEvent.setup();
    seed([newPet("horse", "Bella", Date.now())], 450);
    renderPets();

    const wardrobe = screen.getByRole("button", { name: "Dress up" });
    expect(wardrobe).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("tab", { name: /Hats/ })).toBeNull();
    await user.click(wardrobe);
    expect(wardrobe).toHaveAttribute("aria-expanded", "true");
    await user.click(screen.getByRole("tab", { name: /Hats/ }));
    await user.click(screen.getByRole("button", { name: "Golden crown, 400 coins" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("This is how Bella would look!")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /Buy · 🪙 400/ }));

    await waitFor(() => expect(saved().coins).toBe(50));
    expect(saved().pets[0]).toMatchObject({ owned: ["crown"], worn: { hat: "crown" } });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // Owned now: a tap takes it off, and another puts it back, for nothing.
    await user.click(screen.getByRole("button", { name: "Golden crown, Take off" }));
    await waitFor(() => expect(saved().pets[0]!.worn.hat).toBeUndefined());
    expect(saved().coins).toBe(50);
  });

  it("opens the wardrobe on the K-pop shelf, with idol and hunter gear from every slot", async () => {
    const user = userEvent.setup();
    seed([newPet("dog", "Buddy", Date.now())], 500);
    renderPets();

    await user.click(screen.getByRole("button", { name: "Dress up" }));
    expect(screen.getByRole("tab", { name: /K-pop/ })).toHaveAttribute("aria-selected", "true");
    for (const name of ["Idol headset", "Gat hat", "Magpie friend", "Golden necklace", "Star shades", "Hunter's sword", "Concert stage"]) {
      expect(screen.getByRole("button", { name: new RegExp(name) })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: /Golden crown/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: /Concert stage/ }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /Buy · 🪙 450/ }));
    await waitFor(() => expect(saved().pets[0]!.worn.home).toBe("stage"));
  });

  it("saves up for what is too dear, and shows how far there is to go", async () => {
    const user = userEvent.setup();
    seed([newPet("horse", "Bella", Date.now())], 120);
    renderPets();

    await user.click(screen.getByRole("button", { name: "Dress up" }));
    await user.click(screen.getByRole("tab", { name: /Hats/ }));
    await user.click(screen.getByRole("button", { name: "Golden crown, 400 coins" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: /Buy/ })).toBeNull();
    expect(within(dialog).getByText(/280 more coins to go/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Save up for this" }));

    await waitFor(() => expect(saved().wish).toEqual({ petId: "horse", itemId: "crown" }));
    expect(screen.getByText("Saving for: Golden crown")).toBeInTheDocument();
    expect(saved().coins).toBe(120);
  });

  it("plays catch: the pet gets happier for what was caught, and then rests", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      seed([{ ...newPet("horse", "Bella", Date.now()), happy: 20 }], 10);
      renderPets();

      await openCategory(user, "Play");
      await user.click(screen.getByRole("button", { name: /Play catch/ }));
      await user.click(screen.getByRole("button", { name: "Go!" }));
      await vi.advanceTimersByTimeAsync(700);
      const treat = screen.getAllByRole("button").find((button) => button.closest(".absolute.inset-0.z-30") && button.textContent);
      expect(treat).toBeDefined();
      await user.pointer({ keys: "[MouseLeft>]", target: treat! });

      await vi.advanceTimersByTimeAsync(21_000);
      expect(await screen.findByRole("button", { name: "Done" })).toBeInTheDocument();
      expect(saved().pets[0]!.happy).toBeGreaterThan(20);
      expect(saved().pets[0]!.lastPlayedAt).toBeGreaterThan(0);

      await user.click(screen.getByRole("button", { name: "Done" }));
      await openCategory(user, "Play");
      expect(screen.getByRole("button", { name: /Play catch/ })).toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  }, 30_000);

  it("adopts the blue tiger, who loves ramyeon", async () => {
    const user = userEvent.setup();
    seed([newPet("horse", "Bella", Date.now())], SPECIES.tiger.price);
    renderPets();

    await user.click(screen.getByRole("button", { name: /New pet/ }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /Blue tiger/ }));
    await user.click(within(dialog).getByRole("button", { name: /Adopt · 🪙 300/ }));

    expect(await screen.findByRole("heading", { name: "Derpy" })).toBeInTheDocument();
    expect(saved().coins).toBe(0);
    await openCategory(user, "Feed");
    expect(within(screen.getByRole("region", { name: "Care options" })).getByRole("button", { name: /^Ramyeon,/ })).toBeInTheDocument();
  });

  it("brings a pet home from the vet, for enough coins", async () => {
    const user = userEvent.setup();
    const gone = { ...newPet("horse", "Bella", Date.now()), alive: false, diedAt: Date.now(), health: 0 };
    seed([gone], REVIVE_PRICE);
    renderPets();

    expect(document.querySelector(".pet-care-animal")).toHaveClass("mood-gone");
    expect(screen.queryByRole("button", { name: /Hay/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: /Bring Bella home/ }));

    await waitFor(() => expect(saved().pets[0]!.alive).toBe(true));
    expect(saved().coins).toBe(0);
  });
});

describe("parseStable", () => {
  it("carries a one-horse save from the first version over as the first pet", () => {
    const old = {
      coins: 42,
      lastBonusDay: "2026-09-25",
      savedAt: 5,
      horse: { name: "Bella", food: 60, clean: 50, happy: 40, health: 90, alive: true, updatedAt: 1 },
    };
    const stable = parseStable(JSON.stringify(old));
    expect(stable.coins).toBe(42);
    expect(stable.activeId).toBe("horse");
    expect(stable.pets).toHaveLength(1);
    expect(stable.pets[0]).toMatchObject({ id: "horse", species: "horse", name: "Bella", food: 60 });
  });

  it("gives pets from before the wardrobe an empty one", () => {
    const old = { coins: 5, pets: [{ species: "cat", name: "Rudy", food: 60, clean: 50, happy: 40, health: 90, updatedAt: 1 }] };
    const stable = parseStable(JSON.stringify(old));
    expect(stable.pets[0]).toMatchObject({ owned: [], worn: {}, lastPlayedAt: 0 });
    expect(stable.wish).toBeNull();
  });

  it("drops accessories that do not exist, do not fit, or are not owned", () => {
    const raw = {
      coins: 5,
      pets: [
        {
          species: "cat",
          name: "Rudy",
          food: 60,
          clean: 50,
          happy: 40,
          health: 90,
          updatedAt: 1,
          owned: ["crown", "saddle", "jetpack", "crown"],
          worn: { hat: "crown", back: "saddle", face: "sunglasses" },
        },
      ],
      wish: { petId: "cat", itemId: "crown" },
    };
    const stable = parseStable(JSON.stringify(raw));
    expect(stable.pets[0]!.owned).toEqual(["crown"]);
    expect(stable.pets[0]!.worn).toEqual({ hat: "crown" });
    // Already owned, so not something to wish for any more.
    expect(stable.wish).toBeNull();
  });

  it("keeps the coins when the pets cannot be read", () => {
    const stable = parseStable(JSON.stringify({ coins: 7, pets: [{ nonsense: true }] }));
    expect(stable.coins).toBe(7);
    expect(stable.pets).toEqual([]);
    expect(stable.activeId).toBeNull();
  });

  it("migrates an old active pet to the favorite and ignores an unowned favorite", () => {
    const old = { ...NEW_STABLE, favoriteId: undefined, activeId: "cat", pets: [newPet("cat", "Rudy", Date.now())] };
    expect(parseStable(JSON.stringify(old)).favoriteId).toBe("cat");
    expect(parseStable(JSON.stringify({ ...old, favoriteId: "unicorn" })).favoriteId).toBe("cat");
  });
});
