/**
 * The right-click menu on an image in a comment card: which entries it has
 * and what they are called. Pure; the pane wires each entry to Obsidian.
 */

/** The file types shown as images in a card, and the only ones the menu acts on. */
export const IMAGE_EXTENSIONS: ReadonlySet<string> = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "bmp",
  "avif",
]);

/** True for an image file's extension (any case); anything else gets no menu. */
export function isImageExtension(extension: string): boolean {
  return IMAGE_EXTENSIONS.has(extension.toLowerCase());
}

export type ImageMenuAction = "open-tab" | "open-default" | "reveal";

export interface ImageMenuItem {
  action: ImageMenuAction;
  title: string;
  icon: string;
}

/**
 * What the host can do: open a file with the system's default app and show
 * it in the file manager exist only in the desktop app, and only when the
 * running Obsidian has those calls.
 */
export interface ImageMenuHost {
  /** The extension of the file the menu would act on. */
  extension: string;
  desktop: boolean;
  mac: boolean;
  canOpenWithDefaultApp: boolean;
  canShowInFolder: boolean;
}

/** The tooltip on an image in a card that a double-click opens. */
export const OPEN_IMAGE_HINT = "Double-click to open in a new tab";

export function imageMenuItems(host: ImageMenuHost): ImageMenuItem[] {
  // Checked again here, whatever the caller resolved: "Open in default app"
  // on a script or an executable would run it.
  if (!isImageExtension(host.extension)) return [];
  const items: ImageMenuItem[] = [
    { action: "open-tab", title: "Open in new tab", icon: "file-plus" },
  ];
  if (host.desktop && host.canOpenWithDefaultApp)
    items.push({ action: "open-default", title: "Open in default app", icon: "arrow-up-right" });
  if (host.desktop && host.canShowInFolder)
    items.push({
      action: "reveal",
      title: host.mac ? "Reveal in Finder" : "Show in system explorer",
      icon: "folder-open",
    });
  return items;
}
