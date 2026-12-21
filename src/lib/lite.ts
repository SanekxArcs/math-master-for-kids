/**
 * Is this a weak device: a 2 GB tablet, or one with hardly any cores?
 *
 * Such a device gets the `lite` class on <html> (see index.css) and skips what
 * only decorates: endless loops, colour morphs, wide blurred shadows. Whatever
 * tells the child how an answer went still moves. It is not a setting: the "no
 * animations" switch stays the child's or parent's own choice.
 */
let lite: boolean | undefined;

export function isLite(): boolean {
  if (lite === undefined) {
    const device: { deviceMemory?: number; hardwareConcurrency?: number } =
      typeof navigator === "undefined" ? {} : navigator;
    lite = (device.deviceMemory ?? 8) <= 2 || (device.hardwareConcurrency ?? 8) <= 2;
  }
  return lite;
}

export function applyLite(): void {
  document.documentElement.classList.toggle("lite", isLite());
}
