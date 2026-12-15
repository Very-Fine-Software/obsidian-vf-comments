import { type App, Notice, Platform, type Plugin, PluginSettingTab, Setting, type SettingDefinitionItem } from "obsidian";

import { RUN_ON_MOBILE_KEY, readRunOnMobile } from "../core/mobile-gate";

export const MOBILE_OFF_TEXT =
  "VF Comments is off on phones and tablets for now. Comment markers show as ordinary footnotes, and the comment files are untouched.";
export const RUN_ON_MOBILE_NAME = "Run on this phone or tablet (experimental)";

/** Read the per-device choice; false when local storage cannot be read. */
export function runOnMobile(app: App): boolean {
  try {
    return readRunOnMobile(app.loadLocalStorage(RUN_ON_MOBILE_KEY) as unknown);
  } catch {
    return false;
  }
}

/**
 * Store the per-device choice and load the plugin again so it takes effect:
 * in full when turned on, as this settings tab alone when turned off. Falls
 * back to asking for a restart when the plugin cannot reload itself.
 */
export async function setRunOnMobile(plugin: Plugin, on: boolean): Promise<void> {
  plugin.app.saveLocalStorage(RUN_ON_MOBILE_KEY, on ? true : null);
  const plugins = (plugin.app as unknown as {
    plugins?: { disablePlugin(id: string): Promise<void>; enablePlugin(id: string): Promise<void> };
  }).plugins;
  try {
    if (!plugins) throw new Error("no plugin manager");
    await plugins.disablePlugin(plugin.manifest.id);
    await plugins.enablePlugin(plugin.manifest.id);
  } catch (err) {
    console.error("VF Comments: could not reload the plugin", err);
    new Notice("VF Comments: restart Obsidian for this to take effect.");
  }
}

/** The per-device switch, as one settings row; shown only on a phone or tablet. */
export function addRunOnMobileRow(containerEl: HTMLElement, plugin: Plugin): void {
  if (!Platform.isMobile) return;
  new Setting(containerEl)
    .setName(RUN_ON_MOBILE_NAME)
    .setDesc("On this device only. (Turning it on or off reloads the plugin.)")
    .addToggle((t) =>
      t.setValue(runOnMobile(plugin.app)).onChange((on) => void setRunOnMobile(plugin, on)),
    );
}

/**
 * The whole plugin on a phone or tablet where it is off: this tab, saying so,
 * and the switch that turns it on. Nothing else is registered.
 */
export class MobileOffSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly owner: Plugin,
  ) {
    super(app, owner);
  }

  /** Obsidian's settings search (1.13 and later) finds the one switch; display() still draws it. */
  getSettingDefinitions(): SettingDefinitionItem[] {
    return [{ name: RUN_ON_MOBILE_NAME, desc: "VF Comments", aliases: ["mobile", "phone", "tablet"] }];
  }

  /** Obsidian 1.13+ would draw the tab from its definitions; this one draws itself. */
  renderTab(): void {
    this.display();
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("p", { cls: "vf-comments-mobile-off", text: MOBILE_OFF_TEXT });
    addRunOnMobileRow(containerEl, this.owner);
  }
}
