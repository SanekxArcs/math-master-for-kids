import { describe, expect, it } from "vitest";
import { ANY_PIN, AVATARS, CHILD_NAME_MAX, NEW_PIN, PAIR_CODE } from "./account";

// Written out rather than built from the constants, so changing a rule that
// existing profiles depend on has to be done here on purpose too.
describe("account rules", () => {
  it("offers the same eight buddies in the same order", () => {
    expect(AVATARS).toEqual(["🦊", "🐼", "🦁", "🐸", "🦄", "🐙", "🐝", "🦖"]);
  });

  it("allows a child's name of 24 characters", () => {
    expect(CHILD_NAME_MAX).toBe(24);
  });

  it("accepts pairing codes from the whole alphabet", () => {
    for (const code of ["ABCDEF", "GHJKLM", "NPQRTU", "VWXYZ2", "346789"]) expect(code).toMatch(PAIR_CODE);
  });

  it("refuses look-alike characters, lower case and other lengths in a pairing code", () => {
    for (const char of ["O", "0", "I", "1", "S", "5"]) expect(`ABC23${char}`).not.toMatch(PAIR_CODE);
    for (const code of ["abc234", "ABC23", "ABC2346"]) expect(code).not.toMatch(PAIR_CODE);
  });

  it("asks for six to eight digits in a new PIN", () => {
    for (const pin of ["123456", "12345678"]) expect(pin).toMatch(NEW_PIN);
    for (const pin of ["12345", "123456789", "12345a"]) expect(pin).not.toMatch(NEW_PIN);
  });

  it("still takes an old four-digit PIN", () => {
    for (const pin of ["1234", "12345678"]) expect(pin).toMatch(ANY_PIN);
    for (const pin of ["123", "123456789", "123a"]) expect(pin).not.toMatch(ANY_PIN);
  });
});
