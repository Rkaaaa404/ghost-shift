import { describe, expect, it } from "vitest";
import { PSX_FRAGMENT_SHADER, isPsxPostFXEnabled } from "./psxPostFX";

describe("isPsxPostFXEnabled", () => {
  it("is enabled by default", () => {
    expect(isPsxPostFXEnabled("", null)).toBe(true);
  });

  it("is disabled by ?psx=0", () => {
    expect(isPsxPostFXEnabled("?psx=0", null)).toBe(false);
    expect(isPsxPostFXEnabled("?cam=factory&psx=0", null)).toBe(false);
  });

  it("stays enabled for other psx values", () => {
    expect(isPsxPostFXEnabled("?psx=1", null)).toBe(true);
  });

  it("is disabled when storage returns \"0\"", () => {
    expect(isPsxPostFXEnabled("", { getItem: () => "0" })).toBe(false);
  });

  it("stays enabled when storage returns another value or null", () => {
    expect(isPsxPostFXEnabled("", { getItem: () => "1" })).toBe(true);
    expect(isPsxPostFXEnabled("", { getItem: () => null })).toBe(true);
  });

  it("stays enabled when storage throws", () => {
    const throwing = {
      getItem: (): string | null => {
        throw new Error("denied");
      },
    };
    expect(isPsxPostFXEnabled("", throwing)).toBe(true);
  });
});

describe("PSX_FRAGMENT_SHADER", () => {
  it("contains the Bayer dither and manual sRGB conversion", () => {
    expect(PSX_FRAGMENT_SHADER).toContain("bayer4");
    expect(PSX_FRAGMENT_SHADER).toContain("toSRGB");
  });

  it("does not include colorspace_fragment", () => {
    expect(PSX_FRAGMENT_SHADER).not.toContain("colorspace_fragment");
  });
});
