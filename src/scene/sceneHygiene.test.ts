import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const SRC = path.join(ROOT, "src");

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

interface CssBlock {
  prelude: string;
  body: string;
}

/** Extracts top-level CSS blocks (prelude + body), matching nested braces. */
function cssBlocks(css: string): CssBlock[] {
  const blocks: CssBlock[] = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open === -1) break;
    const prelude = css.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") depth--;
      j++;
    }
    blocks.push({ prelude, body: css.slice(open + 1, j - 1) });
    i = j;
  }
  return blocks;
}

describe("scene hygiene static guards (design §4.8)", () => {
  it("R1.1: no non-test source file references blocky model basenames", () => {
    const banned = [
      "woman_casual",
      "woman_worker",
      "man_casual",
      "man_casual2",
      "man_suit",
      "man_worker",
    ];
    const files = walk(SRC).filter(
      (f) =>
        /\.tsx?$/.test(f) &&
        !/\.test\.tsx?$/.test(f),
    );
    expect(files.length).toBeGreaterThan(0);
    const hits: string[] = [];
    for (const file of files) {
      let text = fs.readFileSync(file, "utf8");
      if (file.endsWith(`${path.sep}characterRig.ts`)) {
        // BLOCKY_MODEL_URLS is the explicit denylist constant itself; keep NPC_ROSTER guarded
        text = text.replace(/export const BLOCKY_MODEL_URLS\s*=\s*\[[\s\S]*?\]\s*as const;/, "");
      }
      for (const name of banned) {
        if (text.includes(name)) hits.push(`${path.relative(ROOT, file)}: ${name}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("R1.2 / R1.18: gltfLoader.ts has no face hack or point light", () => {
    const text = read("src/scene/gltfLoader.ts");
    for (const forbidden of [
      "SphereGeometry",
      "faceTextureUrl",
      "getFaceTexture",
      "new THREE.PointLight",
    ]) {
      expect(text, forbidden).not.toContain(forbidden);
    }
  });

  it("R1.12: exactly one castShadow = true, on ceilingLight1", () => {
    const text = read("src/scene/WorldCanvas.tsx");
    const matches = [
      ...text.matchAll(/\b\w*Light\d*\.castShadow\s*=\s*true/g),
    ].map((m) => m[0]);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toBe("ceilingLight1.castShadow = true");
  });

  it("R2.7: jumpscare / chase-flashlight-tunnel CSS has no filter or blend effects", () => {
    const css = read("src/index.css");
    const blocks = cssBlocks(css);
    const targeted = blocks.filter((b) => {
      if (/^@keyframes\s+jumpscare-/.test(b.prelude)) return true;
      if (b.prelude.startsWith("@")) return false;
      return (
        b.prelude.includes("jumpscare") ||
        b.prelude.includes("chase-flashlight-tunnel")
      );
    });
    expect(targeted.length).toBeGreaterThan(0);
    const banned = /\b(backdrop-filter|mix-blend-mode|filter)\s*:/;
    const offenders = targeted
      .filter((b) => banned.test(b.body))
      .map((b) => b.prelude);
    expect(offenders).toEqual([]);
  });

  it("R2.7 / R2.8: App.tsx has no mixBlendMode and no hallway_jumpsuit gate", () => {
    const text = read("src/App.tsx");
    expect(text).not.toContain("mixBlendMode");
    expect(text).not.toContain('!== "hallway_jumpsuit"');
  });

  it("R2.6: WorldCanvas.tsx does not attach the stranger flashlight to its slot", () => {
    const text = read("src/scene/WorldCanvas.tsx");
    expect(text).not.toContain("strangerSlot.root.add(strangerFlashlight");
  });

  it("U4: ghost image is masked and lunge animates only transform/opacity", () => {
    const css = read("src/index.css").replace(/\/\*[\s\S]*?\*\//g, "");
    const blocks = cssBlocks(css);

    const base = blocks.find((b) => b.prelude === ".jumpscare-ghost-img");
    expect(base, ".jumpscare-ghost-img block").toBeDefined();
    expect(base!.body).toContain("mask-image:");
    expect(base!.body).toContain("-webkit-mask-image:");

    const jumpsuit = blocks.find(
      (b) => b.prelude === '.jumpscare-ghost-img[src$="ghost_jumpsuit.png"]',
    );
    expect(jumpsuit, "jumpsuit mask block").toBeDefined();

    const lunge = blocks.find((b) => b.prelude === "@keyframes jumpscare-lunge");
    expect(lunge, "@keyframes jumpscare-lunge").toBeDefined();
    const names = [...lunge!.body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(["transform", "opacity"], name).toContain(name);
    }
  });
});
