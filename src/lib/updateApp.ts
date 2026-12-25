/** Long enough for a slow tablet, short enough not to look stuck. */
const CHECK_MS = 8000;

/**
 * Loads the newest release now, instead of after the service worker has got
 * round to it a few launches later.
 *
 * Only downloaded app files go. The sign-in, the game and unsent answers live
 * in IndexedDB and localStorage, which this never touches. Rejects, with the
 * cache still in place, when the server cannot be reached: without a cache or
 * a connection the app would not open at all.
 */
export async function updateApp(reload: () => void = () => window.location.reload()): Promise<void> {
  // The worker's own file is never precached, so this really asks the server.
  const response = await fetch(`/sw.js?check=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(CHECK_MS) });
  if (!response.ok) throw new Error("App server not available");
  if ("serviceWorker" in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
  }
  if ("caches" in window) await Promise.all((await caches.keys()).map((key) => caches.delete(key)));
  reload();
}
