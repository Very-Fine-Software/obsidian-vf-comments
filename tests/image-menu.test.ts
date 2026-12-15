import assert from "node:assert/strict";
import test from "node:test";

import { OPEN_IMAGE_HINT, imageMenuItems, isImageExtension } from "../src/core/image-menu";

type Host = Omit<Parameters<typeof imageMenuItems>[0], "extension"> & { extension?: string };
const titles = (host: Host) =>
  imageMenuItems({ extension: "png", ...host }).map((i) => i.title);

test("on a Mac desktop: new tab, default app, Reveal in Finder", () => {
  assert.deepEqual(
    titles({ desktop: true, mac: true, canOpenWithDefaultApp: true, canShowInFolder: true }),
    ["Open in new tab", "Open in default app", "Reveal in Finder"],
  );
});

test("on another desktop the file manager is named generically", () => {
  assert.deepEqual(
    titles({ desktop: true, mac: false, canOpenWithDefaultApp: true, canShowInFolder: true }),
    ["Open in new tab", "Open in default app", "Show in system explorer"],
  );
});

test("on mobile, or when the app lacks the calls, only the new tab", () => {
  assert.deepEqual(
    titles({ desktop: false, mac: false, canOpenWithDefaultApp: true, canShowInFolder: true }),
    ["Open in new tab"],
  );
  assert.deepEqual(
    titles({ desktop: true, mac: true, canOpenWithDefaultApp: false, canShowInFolder: false }),
    ["Open in new tab"],
  );
});

test("a file that is not an image gets no menu at all, so nothing can launch it", () => {
  const desktop = { desktop: true, mac: true, canOpenWithDefaultApp: true, canShowInFolder: true };
  for (const extension of ["command", "sh", "app", "exe", "md", "html", "js", ""])
    assert.deepEqual(titles({ ...desktop, extension }), [], extension);
  assert.deepEqual(titles({ ...desktop, extension: "PNG" }).length, 3);
  assert.equal(isImageExtension("JPeG"), true);
  assert.equal(isImageExtension("png.command"), false);
});

test("an image in a card says how to open it", () => {
  assert.match(OPEN_IMAGE_HINT, /^Double-click to open in a new tab$/);
});
