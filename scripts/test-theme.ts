import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  applyTheme,
  DEFAULT_THEME_ID,
  getThemeBootstrapScript,
  getThemePreset,
  isThemeId,
  readTheme,
  THEME_PRESETS,
  THEME_STORAGE_KEY,
} from "../lib/theme.ts";

assert.equal(DEFAULT_THEME_ID, "sage");
assert.deepEqual(THEME_PRESETS.map(({ id }) => id), ["sage", "ocean", "plum", "night"]);
assert.equal(isThemeId("plum"), true);
assert.equal(isThemeId("not-a-theme"), false);
assert.equal(getThemePreset("not-a-theme").id, DEFAULT_THEME_ID);
assert.equal(readTheme(), DEFAULT_THEME_ID);
assert.equal(readTheme({ getItem: () => "ocean" }), "ocean");
assert.equal(readTheme({ getItem: () => "unknown" }), DEFAULT_THEME_ID);
assert.equal(readTheme({ getItem: () => { throw new Error("storage disabled"); } }), DEFAULT_THEME_ID);

let appliedTheme = "";
const root = { setAttribute: (name: string, value: string) => {
  assert.equal(name, "data-theme");
  appliedTheme = value;
} };
assert.equal(applyTheme("plum", root), "plum");
assert.equal(appliedTheme, "plum");
assert.equal(applyTheme("unknown", root), DEFAULT_THEME_ID);
assert.equal(appliedTheme, DEFAULT_THEME_ID);
assert.equal(applyTheme("ocean"), "ocean");

const bootstrap = getThemeBootstrapScript();
assert.ok(bootstrap.includes(THEME_STORAGE_KEY));
assert.ok(bootstrap.includes('"sage","ocean","plum","night"'));
assert.ok(bootstrap.includes('setAttribute("data-theme",t)'));

function parseHex(value: string): [number, number, number] {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value);
  assert.ok(match, `expected a full hex color, received ${value}`);
  return [Number.parseInt(match[1], 16), Number.parseInt(match[2], 16), Number.parseInt(match[3], 16)];
}

function luminance(color: string): number {
  const [red, green, blue] = parseHex(color).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground: string, background: string): number {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

const css = readFileSync(fileURLToPath(new URL("../app/globals.css", import.meta.url)), "utf8");
const rootBlock = /:root\s*\{([^}]+)\}/.exec(css)?.[1];
assert.ok(rootBlock, "the default root palette exists");
const rootVariables = Object.fromEntries([...rootBlock.matchAll(/(--[\w-]+):\s*(#[\da-f]{6})\s*;/gi)].map(([, name, value]) => [name, value]));
const contrastPairs = [
  ["--foreground", "--background"],
  ["--foreground", "--card"],
  ["--foreground", "--surface-elevated"],
  ["--muted-foreground", "--background"],
  ["--muted-foreground", "--card"],
  ["--muted-foreground", "--surface-elevated"],
  ["--primary-foreground", "--primary"],
  ["--destructive-foreground", "--destructive"],
  ["--secondary-foreground", "--secondary"],
  ["--primary", "--secondary"],
  ["--accent-foreground", "--accent"],
  ["--error-ink", "--error-bg"],
  ["--error-ink", "--card"],
  ["--status-waiting", "--background"],
  ["--status-waiting", "--card"],
  ["--control-border", "--card"],
  ["--control-border", "--surface-elevated"],
  ["--price-up", "--card"],
  ["--price-down", "--card"],
] as const;
for (const preset of THEME_PRESETS) {
  const block = new RegExp(`:root\\[data-theme="${preset.id}"\\]\\s*\\{([^}]+)\\}`).exec(css)?.[1] ?? "";
  const variables = { ...rootVariables, ...Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[\da-f]{6})\s*;/gi)].map(([, name, value]) => [name, value])) };
  assert.equal(preset.preview.canvas, variables["--surface-canvas"], `${preset.id} preview canvas matches its surface token`);
  assert.equal(preset.preview.primary, variables["--primary"], `${preset.id} preview accent matches its primary token`);
  assert.equal(preset.preview.secondary, variables["--secondary"], `${preset.id} preview secondary matches its secondary token`);
  for (const [foregroundName, backgroundName] of contrastPairs) {
    const foreground = variables[foregroundName];
    const background = variables[backgroundName];
    assert.ok(foreground && background, `${preset.id} defines ${foregroundName} and ${backgroundName}`);
    const ratio = contrastRatio(foreground, background);
    const minimum = foregroundName === "--control-border" ? 3 : 4.5;
    assert.ok(ratio >= minimum, `${preset.id} ${foregroundName} on ${backgroundName} contrast is ${ratio.toFixed(2)}:1, expected at least ${minimum}:1`);
  }
  const priceDirectionContrast = contrastRatio(variables["--price-up"], variables["--price-down"]);
  assert.ok(priceDirectionContrast >= 1.4, `${preset.id} price direction colors need a luminance difference for grayscale, got ${priceDirectionContrast.toFixed(2)}:1`);
}

console.log("✅ theme preset and WCAG AA contrast tests passed");
