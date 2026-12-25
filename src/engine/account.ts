/**
 * The buddies a child can pick. The server refuses any other, so the forms must
 * offer exactly these; the first is the one the setup form starts on.
 */
export const AVATARS: readonly string[] = ["🦊", "🐼", "🦁", "🐸", "🦄", "🐙", "🐝", "🦖"];

/** The server cuts a longer name, so the forms stop typing at the same length. */
export const CHILD_NAME_MAX = 24;

/** No O/0, I/1 or S/5 — this code gets read aloud and written on a fridge. */
export const PAIR_CODE_ALPHABET = "ABCDEFGHJKLMNPQRTUVWXYZ2346789";

/** Built from the alphabet, so a code the server makes is always one the app accepts. */
export const PAIR_CODE = new RegExp(`^[${PAIR_CODE_ALPHABET}]{6}$`);

/** New PINs. Profiles made with four digits keep working until they change it. */
export const NEW_PIN = /^\d{6,8}$/;

/** A PIN that may already be in use, so the old four-digit ones count too. */
export const ANY_PIN = /^\d{4,8}$/;
