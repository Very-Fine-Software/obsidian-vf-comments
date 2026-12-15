/**
 * Whether the plugin runs on this device. On phones and tablets it is off
 * until the reader turns it on for that device; the choice is kept in the
 * vault's local storage on the device (never in the settings file, which
 * sync carries to every other device). Pure; no Obsidian imports.
 */

/** The local-storage key (Obsidian keeps local storage per vault) for "run on this phone or tablet". */
export const RUN_ON_MOBILE_KEY = "vf-comments-run-on-mobile";

/** The stored value read as a yes only when it is exactly true; anything else, missing or unreadable, is no. */
export function readRunOnMobile(stored: unknown): boolean {
  return stored === true;
}

/** True when the plugin should load in full: always on desktop, on mobile only once turned on there. */
export function runsOnThisDevice(isMobile: boolean, stored: unknown): boolean {
  return !isMobile || readRunOnMobile(stored);
}
