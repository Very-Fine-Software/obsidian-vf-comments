import assert from "node:assert/strict";
import test from "node:test";

import {
  COLOR_BLIND_SAFE_COLORS,
  COLOR_STATES,
  DEFAULT_STATE_COLORS,
  PRE_SWAP_DEFAULT_COLORS,
  QUIET_GREY,
  chooseScheme,
  colorsEditable,
  customDiffersFromDefault,
  customizeFromPreset,
  customizingReplacesCustom,
  editColor,
  migrateColorSettings,
  migrateLegacyColors,
  readStateColors,
  resetColor,
  schemeColors,
  showsReset,
  toHex,
} from "../src/core/colors";

const mine = { review: "#111111", open: "#222222", fyi: "#555555", resolved: "#333333", problems: "#444444" };

test("each scheme draws with its own colours; custom with the saved set", () => {
  assert.deepEqual(schemeColors("default", mine), DEFAULT_STATE_COLORS);
  assert.deepEqual(schemeColors("color-blind-safe", mine), COLOR_BLIND_SAFE_COLORS);
  assert.deepEqual(schemeColors("custom", mine), mine);
});

test("switching to a preset keeps the custom set for when Custom is chosen again", () => {
  const choice = { scheme: "color-blind-safe" as const, custom: mine };
  assert.deepEqual(schemeColors("custom", choice.custom), mine);
});

test("custom with nothing saved draws the Default colours", () => {
  assert.deepEqual(schemeColors("custom", null), DEFAULT_STATE_COLORS);
});

test("only Custom is editable", () => {
  assert.equal(colorsEditable("custom"), true);
  assert.equal(colorsEditable("default"), false);
  assert.equal(colorsEditable("color-blind-safe"), false);
});

test("the first pick of Custom starts from the scheme in use just before", () => {
  assert.deepEqual(chooseScheme({ scheme: "color-blind-safe", custom: null }, "custom"), {
    scheme: "custom",
    custom: COLOR_BLIND_SAFE_COLORS,
  });
  // From Default, the theme-following nulls stay nulls.
  assert.deepEqual(chooseScheme({ scheme: "default", custom: null }, "custom"), {
    scheme: "custom",
    custom: DEFAULT_STATE_COLORS,
  });
});

test("a saved custom set is restored on going back to Custom, never reseeded", () => {
  const away = chooseScheme({ scheme: "custom", custom: mine }, "default");
  assert.deepEqual(away, { scheme: "default", custom: mine });
  const viaPreset = chooseScheme(away, "color-blind-safe");
  assert.deepEqual(chooseScheme(viaPreset, "custom"), { scheme: "custom", custom: mine });
});

test("choosing a preset with nothing saved keeps nothing saved", () => {
  assert.deepEqual(chooseScheme({ scheme: "default", custom: null }, "color-blind-safe"), {
    scheme: "color-blind-safe",
    custom: null,
  });
});

test("editing under a preset changes nothing and stays on the preset", () => {
  const before = { scheme: "color-blind-safe" as const, custom: mine };
  assert.deepEqual(editColor(before, "open", "#abcdef"), before);
  const fresh = { scheme: "default" as const, custom: null };
  assert.deepEqual(editColor(fresh, "open", "#abcdef"), fresh);
});

test("editing under Custom changes only that colour", () => {
  const out = editColor({ scheme: "custom", custom: mine }, "resolved", "#000000");
  assert.deepEqual(out, { scheme: "custom", custom: { ...mine, resolved: "#000000" } });
});

test("reset puts one custom colour back to the Default scheme's", () => {
  const out = resetColor({ scheme: "custom", custom: mine }, "review");
  assert.equal(out.scheme, "custom");
  assert.equal(out.custom?.review, null);
  assert.equal(out.custom?.open, "#222222");
  const open = resetColor({ scheme: "custom", custom: mine }, "open");
  assert.equal(open.custom?.open, DEFAULT_STATE_COLORS.open);
  assert.equal(open.custom?.resolved, "#333333");
});

test("reset under a preset changes nothing", () => {
  for (const scheme of ["default", "color-blind-safe"] as const) {
    const before = { scheme, custom: mine };
    assert.deepEqual(resetColor(before, "open"), before);
  }
});

test("a reset shows only under Custom, where the colour is not the Default's", () => {
  for (const s of COLOR_STATES) {
    assert.equal(showsReset({ scheme: "color-blind-safe", custom: mine }, s), false);
    assert.equal(showsReset({ scheme: "default", custom: mine }, s), false);
    assert.equal(showsReset({ scheme: "custom", custom: mine }, s), true);
    assert.equal(showsReset({ scheme: "custom", custom: DEFAULT_STATE_COLORS }, s), false);
  }
  assert.equal(
    showsReset({ scheme: "custom", custom: { ...DEFAULT_STATE_COLORS, open: "#B58CF6" } }, "open"),
    false,
  );
});

test("a vault that changed the old open or resolved colour starts in Custom with it", () => {
  assert.deepEqual(migrateLegacyColors({ markerColor: "#ff0000", resolvedColor: "#8fd19e" }), {
    scheme: "custom",
    custom: { ...PRE_SWAP_DEFAULT_COLORS, open: "#ff0000" },
  });
  assert.deepEqual(migrateLegacyColors({ markerColor: "#B58CF6", resolvedColor: "#8fd19e" }), {
    scheme: "default",
    custom: null,
  });
  assert.deepEqual(migrateLegacyColors({}), { scheme: "default", custom: null });
});

test("migration: a vault saved in Custom keeps its colours", () => {
  assert.deepEqual(migrateColorSettings({ colorScheme: "custom", customColors: mine }, 2), {
    scheme: "custom",
    custom: mine,
  });
  // Even when they equal the Default's: Custom was the reader's choice.
  assert.deepEqual(
    migrateColorSettings({ colorScheme: "custom", customColors: DEFAULT_STATE_COLORS }, 2),
    { scheme: "custom", custom: DEFAULT_STATE_COLORS },
  );
});

test("migration: a custom set kept under a preset survives if it was changed", () => {
  assert.deepEqual(migrateColorSettings({ colorScheme: "color-blind-safe", customColors: mine }, 2), {
    scheme: "color-blind-safe",
    custom: mine,
  });
});

test("migration: the Default set every 0.17 vault saved under a preset becomes nothing saved", () => {
  const out = migrateColorSettings(
    { colorScheme: "color-blind-safe", customColors: { ...PRE_SWAP_DEFAULT_COLORS } },
    2,
  );
  assert.deepEqual(out, { scheme: "color-blind-safe", custom: null });
  // So the first pick of Custom starts from Color-blind safe.
  assert.deepEqual(chooseScheme(out, "custom").custom, COLOR_BLIND_SAFE_COLORS);
  assert.deepEqual(
    migrateColorSettings({ colorScheme: "default", customColors: { ...PRE_SWAP_DEFAULT_COLORS } }, 2),
    { scheme: "default", custom: null },
  );
});

test("migration: from version 3 on, a saved set equal to the Default's is kept", () => {
  assert.deepEqual(
    migrateColorSettings({ colorScheme: "default", customColors: DEFAULT_STATE_COLORS }, 3),
    { scheme: "default", custom: DEFAULT_STATE_COLORS },
  );
});

test("migration: pre-0.11 legacy colours, unknown schemes and missing sets", () => {
  assert.deepEqual(migrateColorSettings({ markerColor: "#ff0000" }, 0), {
    scheme: "custom",
    custom: { ...PRE_SWAP_DEFAULT_COLORS, open: "#ff0000" },
  });
  assert.deepEqual(migrateColorSettings({}, 0), { scheme: "default", custom: null });
  assert.deepEqual(migrateColorSettings({ colorScheme: "neon", customColors: mine }, 2), {
    scheme: "default",
    custom: mine,
  });
  assert.deepEqual(migrateColorSettings({ colorScheme: "custom" }, 3), {
    scheme: "custom",
    custom: null,
  });
  assert.deepEqual(
    migrateColorSettings({ colorScheme: "custom", customColors: { open: "#010203", problems: 7 } }, 2),
    { scheme: "custom", custom: { ...PRE_SWAP_DEFAULT_COLORS, open: "#010203" } },
  );
});

test("migration is safe to run again on its own output", () => {
  const cases: [Record<string, unknown>, number][] = [
    [{ markerColor: "#ff0000" }, 0],
    [{}, 0],
    [{ colorScheme: "custom", customColors: mine }, 2],
    [{ colorScheme: "color-blind-safe", customColors: { ...DEFAULT_STATE_COLORS } }, 2],
    [{ colorScheme: "color-blind-safe", customColors: mine }, 2],
  ];
  for (const [saved, version] of cases) {
    const once = migrateColorSettings(saved, version);
    const twice = migrateColorSettings({ colorScheme: once.scheme, customColors: once.custom }, 3);
    assert.deepEqual(twice, once);
  }
});

test("a saved custom set fills gaps from Default and keeps nulls", () => {
  assert.deepEqual(readStateColors({ open: "#010203", review: null, problems: 7 }), {
    ...DEFAULT_STATE_COLORS,
    open: "#010203",
  });
  assert.deepEqual(readStateColors(undefined), DEFAULT_STATE_COLORS);
  assert.equal(customDiffersFromDefault(DEFAULT_STATE_COLORS), false);
  assert.equal(customDiffersFromDefault(mine), true);
});

test("computed colours become hex for the colour pickers", () => {
  assert.equal(toHex("rgb(224, 172, 0)"), "#e0ac00");
  assert.equal(toHex("rgba(1, 2, 3, 0.5)"), "#010203");
  assert.equal(toHex("#ABC"), "#aabbcc");
  assert.equal(toHex("#b58cf6"), "#b58cf6");
  assert.equal(toHex("var(--x)"), null);
});

test("resolved is the quietest: both presets give it the same muted grey, and FYI the green", () => {
  assert.deepEqual([...COLOR_STATES], ["review", "open", "fyi", "resolved", "problems"]);
  assert.equal(DEFAULT_STATE_COLORS.resolved, QUIET_GREY);
  assert.equal(COLOR_BLIND_SAFE_COLORS.resolved, QUIET_GREY);
  assert.equal(DEFAULT_STATE_COLORS.fyi, "#8fd19e");
  assert.equal(COLOR_BLIND_SAFE_COLORS.fyi, "#4daf7c");
  assert.match(QUIET_GREY, /^#[0-9a-f]{6}$/);
  // The swap only reassigned colours: Default holds the same pair as before it.
  assert.deepEqual(
    [DEFAULT_STATE_COLORS.fyi, DEFAULT_STATE_COLORS.resolved].sort(),
    [PRE_SWAP_DEFAULT_COLORS.fyi, PRE_SWAP_DEFAULT_COLORS.resolved].sort(),
  );
});

test("the swap leaves saved colours alone: a custom set keeps its look", () => {
  // A Custom set saved before the swap from the old Default is the reader's own: unchanged.
  assert.deepEqual(migrateColorSettings({ colorScheme: "custom", customColors: PRE_SWAP_DEFAULT_COLORS }, 5), {
    scheme: "custom",
    custom: PRE_SWAP_DEFAULT_COLORS,
  });
  // A 0.17 vault on Default that saved the full old Default set: dropped, so Default draws.
  assert.deepEqual(migrateColorSettings({ colorScheme: "default", customColors: PRE_SWAP_DEFAULT_COLORS }, 2), {
    scheme: "default",
    custom: null,
  });
  // A legacy vault with the old defaults is on Default.
  assert.deepEqual(migrateLegacyColors({ markerColor: "#b58cf6", resolvedColor: "#8fd19e" }), { scheme: "default", custom: null });
});

test("0.19.0 migration: a 0.18 custom set gains FYI from Default, keeping every other colour", () => {
  const saved18 = {
    colorScheme: "custom",
    customColors: { review: "#111111", open: "#222222", resolved: "#333333", problems: "#444444" },
  };
  const out = migrateColorSettings(saved18, 3);
  assert.equal(out.scheme, "custom");
  assert.deepEqual(out.custom, {
    review: "#111111",
    open: "#222222",
    fyi: QUIET_GREY,
    resolved: "#333333",
    problems: "#444444",
  });
  // A null under Custom (a theme-following review colour) stays null.
  const withNull = migrateColorSettings(
    { colorScheme: "custom", customColors: { review: null, open: "#222222" } },
    3,
  );
  assert.equal(withNull.custom?.review, null);
  assert.equal(withNull.custom?.fyi, QUIET_GREY);
  // A preset with no custom set keeps none; a kept set under a preset gains FYI too.
  assert.deepEqual(migrateColorSettings({ colorScheme: "color-blind-safe", customColors: null }, 3), {
    scheme: "color-blind-safe",
    custom: null,
  });
  const kept = migrateColorSettings({ colorScheme: "default", customColors: saved18.customColors }, 3);
  assert.equal(kept.scheme, "default");
  assert.equal(kept.custom?.fyi, QUIET_GREY);
  assert.equal(kept.custom?.open, "#222222");
  // Run again on its own output: unchanged.
  const again = migrateColorSettings({ colorScheme: out.scheme, customColors: out.custom }, 4);
  assert.deepEqual(again, out);
});

test("a swatch clicked under a preset starts Custom from that preset", () => {
  const out = customizeFromPreset({ scheme: "color-blind-safe", custom: null });
  assert.equal(out.scheme, "custom");
  assert.deepEqual(out.custom, COLOR_BLIND_SAFE_COLORS);
});

test("starting Custom from a preset asks only when it would replace the reader's own colors", () => {
  assert.equal(customizingReplacesCustom({ scheme: "default", custom: null }), false);
  assert.equal(
    customizingReplacesCustom({ scheme: "default", custom: { ...DEFAULT_STATE_COLORS } }),
    false,
  );
  assert.equal(
    customizingReplacesCustom({ scheme: "default", custom: { ...DEFAULT_STATE_COLORS, open: "#123456" } }),
    true,
  );
  assert.equal(
    customizingReplacesCustom({ scheme: "custom", custom: { ...DEFAULT_STATE_COLORS, open: "#123456" } }),
    false,
  );
});
