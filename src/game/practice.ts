import { dayKey } from "@/engine";
import { profileKey } from "@/sync/profileScope";

/** Small per-profile notes about playing, kept on this device only. */
const PRACTICE = "math_master_practice";
const TIPS = "math_master_tips";

function read(key: string): Record<string, unknown> {
  try {
    const value = JSON.parse(localStorage.getItem(profileKey(key)) ?? "{}") as unknown;
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function write(key: string, value: object): void {
  try {
    localStorage.setItem(profileKey(key), JSON.stringify(value));
  } catch {
    /* private mode: a level won still counts for the day */
  }
}

/** Right answers given today, for the daily bonus. */
export function practisedToday(now: number): number {
  const saved = read(PRACTICE);
  return saved.day === dayKey(now) && typeof saved.count === "number" ? saved.count : 0;
}

export function countPractice(now: number): number {
  const count = practisedToday(now) + 1;
  write(PRACTICE, { day: dayKey(now), count });
  return count;
}

/** True the first time only: tips are shown once, when they are first of use. */
export function firstTime(tip: "miss" | "combo"): boolean {
  const seen = read(TIPS);
  if (seen[tip] === true) return false;
  write(TIPS, { ...seen, [tip]: true });
  return true;
}
