import { describe, it, expect } from "vitest";
import { encodeGhost, decodeGhost } from "../../src/shared/codec";
import { text } from "../../src/shared/validation";
describe("ghost-v1", () => {
  for (const value of [
    "",
    "你好，鬼友！",
    " 你好\n👻é ",
    "\t\n ",
    "Hello!",
    "`",
  ])
    it("preserves " + JSON.stringify(value), () =>
      expect(decodeGhost(encodeGhost(value))).toBe(value),
    );
  it("uses stable vectors", () => {
    expect(encodeGhost("a")).toBe("O");
    expect(encodeGhost("`")).toBe("o");
    expect(decodeGhost("OoOooo OoO OOooO OoooooO")).toBe("Hey!");
  });
  it.each([
    "abc",
    "O  O",
    "O\nO",
    "O".repeat(22),
    "O".repeat(21),
    (0xd800 ^ 96).toString(2).replaceAll("1", "O").replaceAll("0", "o"),
  ])("rejects malformed %s", (v) => expect(() => decodeGhost(v)).toThrow());
  it("rejects isolated surrogates", () =>
    expect(() => encodeGhost("\ud800")).toThrow());
  it("legacy explicitly restores surrogate pairs", () => {
    const old = Array.from({ length: "👻".length }, (_, i) =>
      ("👻".charCodeAt(i) ^ 96)
        .toString(2)
        .replaceAll("1", "O")
        .replaceAll("0", "o"),
    ).join(" ");
    expect(() => decodeGhost(old)).toThrow();
    expect(decodeGhost(old, "legacy-js")).toBe("👻");
  });
  it("limits input", () => {
    expect(() => encodeGhost("a".repeat(5001))).toThrow();
    expect(() => decodeGhost("O".repeat(200000))).toThrow();
  });
});
describe("text validation", () => {
  for (const limit of [80, 3000, 1000, 5000])
    it("counts Unicode " + limit, () => {
      expect(text("👻".repeat(limit), limit)).toHaveLength(limit * 2);
      expect(() => text("👻".repeat(limit + 1), limit)).toThrow();
    });
  it("rejects blank but preserves surrounding whitespace", () => {
    expect(() => text("  ", 80)).toThrow();
    expect(text(" hi ", 80)).toBe(" hi ");
  });
});
