import {
  type App,
  ColorComponent,
  type ButtonComponent,
  ExtraButtonComponent,
  PluginSettingTab,
  Modal,
  Platform,
  requireApiVersion,
  Setting,
  type SettingDefinitionItem,
  SettingGroup,
  setIcon,
  setTooltip,
} from "obsidian";

import { BUILD_SEPARATOR, type BuildInfo, buildIdentityParts } from "../core/build-identity";
import { addRunOnMobileRow } from "./mobile-settings";
import { markDestructive } from "./confirm-modal";
import { SEARCHABLE_SETTINGS } from "../core/settings-search";
import {
  COMMENT_ATTACHMENTS_FOLDER,
  DEFAULT_PATH_SETTINGS,
  type PastedImagesSetting,
  type ThreadsHome,
  isThreadsHome,
  describeAttachmentFolder,
  dirname,
  encodeLinkPath,
  joinPath,
  relativePath,
  threadFilePath,
  isPastedImagesSetting,
  agentNoteFileOr,
  unsafeAgentNoteFile,
  unsafeVaultPath,
  vaultPathOr,
} from "../core/paths";
import {
  QUIET_GREY,
  type ColorScheme,
  type ColorState,
  type CustomColors,
  colorsEditable,
  customizeFromPreset,
  customizingReplacesCustom,
  isColorScheme,
  migrateColorSettings,
  showsReset,
} from "../core/colors";
import type { PaneGroup } from "../core/review-state";
import { makeDefinition, makeReference } from "../core/footnotes";
import { DEFAULT_LINK_LINE_DISPLAY, type LinkLineDisplay, isLinkLineDisplay } from "../core/link-lines";
import { makeThreadId } from "../core/ids";
import { authorNameProblem } from "../core/thread-file";
import { type JumpScope, isJumpScope, migrateJumpScope } from "../core/jump";
import { type HighlightValues, applyHighlightMode, setHighlightMode, syncHighlightCustom } from "../core/highlight-mode";
import {
  FILES_SETTING_KEYS,
  type FilesSettingKey,
  type FilesValues,
  applyFilesMode,
  keepPre6RootFolder,
  keepPre8ThreadsHome,
  setFilesMode,
  syncFilesCustom,
} from "../core/files-mode";
import {
  type AgentNoteState,
  type AgentWhenDone,
  AGENT_SUMMARY_TEXT,
  agentSummaryState,
  agentSectionStatus,
  agentAuthorsHere,
  claudeButtonText,
  isAgentWhenDone,
} from "../core/agent-note";
import { type AgentTestState, isAgentTestState } from "../core/agent-test";
import { type PostKey, isPostKeySetting, postKeyBehaviour, postKeyLabels } from "../core/reply-box";
import { type MarkState, buildGlyph } from "./editor-ext";
import {
  ITEM_MARK,
  ITEM_STATES,
  ITEM_STATE_LABEL,
  ITEM_STATE_MEANING,
  type ItemState,
  WORDS_TOKEN,
  compilePatterns,
  defaultItemRows,
  describeHeadingVerdict,
  explainHeading,
  highlightHeadingsAfterLoad,
  migrateItemRows,
  sampleHeading,
  riskyPattern,
  parseWordList,
} from "../core/review-items";
import {
  type MarkerDisplay,
  type PaneLayout,
} from "../core/view-settings";
import {
  AGENT_AUTHORS_DESC,
  AGENT_WHEN_DONE_DESC,
  FOLDER_PATH_PARTS,
  FOLDER_ROW_NAME,
  DOCUMENT_HIGHLIGHTING_HEADING,
  SHOW_BUILD_IN_PANE_NAME,
  SHOW_BUILD_IN_PANE_DESC,
  HIGHLIGHT_TOGGLE_DESC,
  HIGHLIGHT_TOGGLE_NAME,
  HIGHLIGHTING_DOC_LINK_TEXT,
  HIGHLIGHTING_OFF_TEXT,
  ITEMS_INTRO_BEFORE_LINK,
  ITEMS_INTRO_AFTER_LINK,
  NEEDS_YOU_SCOPE_NAME,
  ITEMS_DOC_URL,
  ITEM_LEGEND_SHORT,
  PROBLEM_COLOR_TEXT,
  REPAIR_DESC,
  SHOW_MODELS_DESC,
  THREADS_HOME_DESC,
  threadsHomeOptions,
  TICKED_BOX_DESC,
  TICKED_BOX_NAME,
  TRY_HEADING_DESC,
  allStatusColorsDesc,
  customSettingsSwitchDesc,
  USE_CUSTOM_SETTINGS_NAME,
  claudeHelperDesc,
  hideFromSearchDesc,
  instructionsFileDesc,
  needsAttentionDesc,
} from "../core/settings-text";
import type VfCommentsPlugin from "../../main";

export {
  type MarkerDisplay,
  MARKER_DISPLAY_ORDER,
  type PaneLayout,
  PANE_LAYOUT_ORDER,
  LOCAL_SETTING_KEYS,
  LOCAL_STORAGE_KEY,
  hasLocalKeys,
  mergeLocalSettings,
  splitLocalSettings,
} from "../core/view-settings";

export const TAGLINE = "Very Fine Comments, a Very Fine Software production";

export interface VfCommentsSettings {
  /** Name written on every entry you add. Empty until set. */
  author: string;
  threadsFolder: string;
  /** Where the comments folder goes (`src/core/paths.ts`). */
  threadsHome: ThreadsHome;
  rootFolder: string;
  markerDisplay: MarkerDisplay;
  linkLineDisplay: LinkLineDisplay;
  /** Which of the pane's layouts is on (`PANE_LAYOUT_NAME`), per vault on this device. */
  paneLayout: PaneLayout;
  /** Pane groups switched off by the count chips (per vault on this device). */
  hiddenGroups: PaneGroup[];
  /** Off: nothing is drawn in documents, as without the plugin (per vault on this device). */
  showInDocuments: boolean;
  /** Development: the installed version and build beside the pane's document name. Off by default. */
  showBuildInPane: boolean;
  /** Set once the plugin has hidden the comment files, or offered to, in this vault (offerToHideCommentFiles). */
  hideFilesOffered: boolean;
  /** Mark every thread's passage in the editor, not only the one whose card was clicked. */
  highlightAnchors: boolean;
  /**
   * Draw each comment's glyph and passage mark in its own status color
   * (review, FYI as well as open and resolved) instead of the Open color for
   * every unresolved one. Off by default (settings-text D1, 2026-11-26).
   */
  allStatusColors: boolean;
  /** Resolved comments start collapsed in the pane. */
  collapseResolved: boolean;
  /**
   * What "Delete comment" does with the comment file once the document no
   * longer points at it: false moves it to the trash, true leaves it, to be
   * found under "Orphaned comment files".
   */
  keepFileOnDelete: boolean;
  /** New comment ids carry the day they were opened (`t-20261124-k3x9p2`). */
  idDate: boolean;
  /** New comment ids carry up to three words of the passage (`t-dog-was-lazy-k3x9p2`). */
  idWords: boolean;
  /**
   * The Comment files and IDs pane: false uses the defaults
   * (shown read-only, and following any later change to them), true the
   * reader's own values (settings-text D3, 2026-11-26).
   */
  filesUseCustom: boolean;
  /** The reader's own values for that pane, kept while the defaults are in use; null when never set. */
  filesCustom: FilesSettings | null;
  /**
   * Regular expression; an entry whose author matches is shown as an agent's.
   * Empty means no author is marked. Nothing in the file format marks agents;
   * this is display only.
   */
  agentPattern: string;
  /** Which colours comments are drawn in: a preset, or the custom set below. */
  colorScheme: ColorScheme;
  /** The reader's own colours, kept while a preset is in use; null until Custom is first chosen. */
  customColors: CustomColors;
  /**
   * The item table: for each state (open, review, FYI, closed) the heading
   * patterns that put a heading in it and the state's words (see review-items).
   */
  itemRows: Record<ItemState, { patterns: string[]; words: string[] }>;
  /** A ticked task box in an item's section closes it. */
  tickedBoxCloses: boolean;
  /**
   * Document highlighting's table and ticked-box switch: false uses the
   * defaults (shown read-only, and following any later change to them), true
   * the reader's own (src/core/highlight-mode.ts).
   */
  highlightUseCustom: boolean;
  /** The reader's own table and ticked-box switch, kept while the defaults are in use; null when never set. */
  highlightCustom: HighlightValues | null;
  /**
   * Document highlighting: headings that need the reader (items) are found,
   * marked and counted, and the agent instructions describe them. Off for a
   * new vault; on for a vault saved before version 9, which already had them.
   */
  highlightHeadings: boolean;
  /** The Needs you scope: what the pane's arrow and the Needs you commands walk. */
  jumpButton: JumpScope;
  /** Where an image pasted or dropped into a reply is saved. */
  pastedImages: PastedImagesSetting;
  /** Which key posts a reply or saves an edit in the pane. */
  postKey: PostKey;
  /** What the agent instructions tell an agent to do once it has done what a comment asked. */
  agentWhenDone: AgentWhenDone;
  /** Vault-root file the agent instructions are written into. */
  agentNoteFile: string;
  /** The running "Test with your agent", if any: its document, first comment file and that file's text when written. */
  agentTest: AgentTestState | null;
  /** Show an agent author's family and model after its handle in the pane. */
  showProvenance: boolean;
  /** Bumped when a saved default changes meaning; see `migrateSettings`. */
  settingsVersion: number;
}

export const SETTINGS_VERSION = 9;
const DEFAULT_AGENT_NOTE_FILE = "AGENTS.md";

/** The settings' examples: a sentence, a document when none has been open, and a fixed random six. */
const EXAMPLE_PASSAGE = "You and your very fine hat.";
const SAMPLE_DOCUMENT_NAME = "Some Document.md";

const EXAMPLE_TAIL = "k3x9p2";

/**
 * For a row whose controls are wide (two buttons, a long dropdown): the
 * controls sit on the name's line and the description runs the full width
 * beneath, instead of being squeezed into a narrow column beside them.
 */
const WIDE_CONTROL_CLASS = "vf-comments-setting-wide-control";

/** The Agents section's heading, and its sub-section on what agents are told. */
export const AGENTS_HEADING = "Agents";
export const AGENT_INSTRUCTIONS_HEADING = "Agent instructions";
/** On the Agents section, so the Agents row at the top of the tab can scroll to it. */
export const AGENTS_SECTION_CLASS = "vf-comments-agents-section";
/** On the Document highlighting section, so the top box's status row can scroll to it. */
export const HIGHLIGHTING_SECTION_CLASS = "vf-comments-highlighting-section";

/**
 * A row whose description is one status line that links somewhere in the
 * tab: the Agents row at the top, and any other "this is off / on" summary
 * that points to its section. Empty until `set` is called.
 */
export interface StatusRow {
  set(text: string, stateClass: string, onClick: () => void): void;
}

function statusRow(parent: HTMLElement, name: string): StatusRow {
  const row = new Setting(parent).setName(name).setClass("vf-comments-status-row");
  row.descEl.empty();
  let stateClass = "";
  return {
    set(text, nextClass, onClick) {
      row.descEl.empty();
      if (stateClass) row.settingEl.removeClass(stateClass);
      stateClass = nextClass;
      row.settingEl.addClass(nextClass);
      const link = row.descEl.createEl("a", { cls: "vf-comments-status-link", text, href: "#" });
      link.addEventListener("click", (e) => {
        e.preventDefault();
        onClick();
      });
    },
  };
}

/**
 * A group of settings under an optional heading, and the element its rows go
 * in. Obsidian 1.11 and later draw a SettingGroup as one block with its rows
 * divided, as its own tabs are; an older app (no SettingGroup export) gets a
 * heading row with the settings after it. With `help`, a (?) icon follows the
 * heading: hovering shows `help` as a tooltip, and a click, Enter or Space
 * shows it as a note under the heading, for touch screens and keyboards.
 */
function settingSection(
  containerEl: HTMLElement,
  heading?: string,
  help?: string,
  intro?: string,
  sectionClass?: string,
): HTMLElement {
  const title = heading && help ? headingWithHelp(heading, help) : null;
  const introEl = intro ? createDiv({ cls: "vf-comments-section-intro", text: intro }) : null;
  if (requireApiVersion("1.11.0") && typeof SettingGroup === "function") {
    const group = new SettingGroup(containerEl);
    if (sectionClass) group.listEl.parentElement?.addClass(sectionClass);
    if (heading) group.setHeading(title?.fragment ?? heading);
    if (title) group.listEl.insertAdjacentElement("beforebegin", title.note);
    if (introEl) group.listEl.insertAdjacentElement("beforebegin", introEl);
    return group.listEl;
  }
  if (heading) {
    const headingRow = new Setting(containerEl).setName(title?.fragment ?? heading).setHeading();
    if (sectionClass) headingRow.settingEl.addClass(sectionClass);
  }
  if (title) containerEl.appendChild(title.note);
  if (introEl) containerEl.appendChild(introEl);
  return containerEl;
}

/** The heading text with its (?) icon, and the note the icon shows and hides. */
function headingWithHelp(
  heading: string,
  help: string,
): { fragment: DocumentFragment; note: HTMLElement } {
  const note = createDiv({ cls: "vf-comments-help-note", text: help });
  note.hide();
  const fragment = createFragment((f) => {
    f.appendText(heading);
    const icon = f.createSpan({
      cls: "vf-comments-help",
      attr: { role: "button", tabindex: "0", "aria-expanded": "false" },
    });
    setIcon(icon, "help-circle");
    setTooltip(icon, help, { classes: ["vf-comments-help-tooltip"] });
    const toggle = () => {
      const open = !note.isShown();
      note.toggle(open);
      icon.setAttr("aria-expanded", String(open));
    };
    icon.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggle();
    });
    icon.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      toggle();
    });
  });
  return { fragment, note };
}

/** The mark each state has in the pane's outline, shown beside its name in the table. */
const ITEM_STATE_MARK: Record<ItemState, string> = { open: "●", review: "◆", fyi: "■", closed: "✓" };

/**
 * Show why a typed folder or file path is refused under its setting, and
 * true when it is safe to save.
 */
function checkVaultPath(setting: Setting, value: string, check: (value: string) => string | null = unsafeVaultPath): boolean {
  let warning = setting.descEl.querySelector<HTMLElement>(".vf-comments-path-error");
  const problem = check(value);
  if (!problem) {
    warning?.remove();
    return true;
  }
  warning ??= setting.descEl.createDiv({
    cls: ["vf-comments-pattern-errors", "vf-comments-path-error"],
  });
  warning.setText(`Not saved: ${problem}.`);
  return false;
}

/** The Comment files and IDs pane's values, behind its defaults / custom switch (src/core/files-mode.ts). */
export type FilesSettings = Pick<VfCommentsSettings, FilesSettingKey>;

export function defaultFilesSettings(): FilesValues {
  const out = {} as FilesValues;
  for (const k of FILES_SETTING_KEYS) out[k] = DEFAULT_SETTINGS[k];
  return out;
}

/**
 * Carry saved settings forward across renames of defaults. Version 0 (before
 * 0.3.1) saved the then-default threads folder "threads" into every vault, so
 * a vault that never chose a folder would keep the old name after the rename
 * to "vfcomments"; and "Anchor folder" became "Root folder".
 */
export function migrateSettings(
  saved: Record<string, unknown>,
): Partial<VfCommentsSettings> {
  const out: Record<string, unknown> = { ...saved };
  const version = typeof out.settingsVersion === "number" ? out.settingsVersion : 0;
  if (out.rootFolder === undefined && out.anchorFolder !== undefined)
    out.rootFolder = out.anchorFolder;
  delete out.anchorFolder;
  if (version < 1 && out.threadsFolder === "threads")
    out.threadsFolder = DEFAULT_PATH_SETTINGS.threadsFolder;
  // A folder or file setting that points outside the vault is never used.
  if (out.threadsFolder !== undefined)
    out.threadsFolder = vaultPathOr(out.threadsFolder, DEFAULT_PATH_SETTINGS.threadsFolder);
  if (out.rootFolder !== undefined)
    out.rootFolder = vaultPathOr(out.rootFolder, DEFAULT_PATH_SETTINGS.rootFolder);
  if (out.agentNoteFile !== undefined)
    out.agentNoteFile = agentNoteFileOr(out.agentNoteFile, DEFAULT_AGENT_NOTE_FILE);
  // 0.11.0: two settable colours became four, in schemes. 0.18.0: the custom
  // set is null until Custom is first chosen. 0.19.0: a fifth, FYI, seeded
  // from Default into a saved custom set. See migrateColorSettings.
  const colors = migrateColorSettings(out, version);
  out.colorScheme = colors.scheme;
  out.customColors = colors.custom;
  delete out.markerColor;
  // The marker-form trial (2026-11) is over: new markers are always footnotes.
  delete out.markerForm;
  delete out.markerCharacter;
  delete out.resolvedColor;
  // After 0.22.0: the four flat item lists became the table's Open and Closed
  // rows, unchanged, beside new Review and FYI rows. See migrateItemRows.
  // 7: the lettered-record pattern and the "bet" FYI word are added once.
  out.itemRows = migrateItemRows(out, version);
  delete out.itemPatterns;
  delete out.closedItemPatterns;
  delete out.openWords;
  delete out.closingWords;
  if (typeof out.tickedBoxCloses !== "boolean") out.tickedBoxCloses = true;
  // The table's defaults / custom switch: a vault whose table differs from
  // the defaults starts on Custom with it kept, so its headings read the same.
  applyHighlightMode(out);
  // 9: Document highlighting got a switch, off for new vaults. A vault saved
  // before it already had highlighting, so it keeps it.
  out.highlightHeadings = highlightHeadingsAfterLoad(out.highlightHeadings, version, Object.keys(saved).length);
  if (typeof out.idDate !== "boolean") out.idDate = false;
  if (typeof out.idWords !== "boolean") out.idWords = false;
  if (typeof out.allStatusColors !== "boolean") out.allStatusColors = false;
  out.jumpButton = migrateJumpScope(out.jumpButton);
  if (version < 6 && Object.keys(saved).length > 0) keepPre6RootFolder(out, defaultFilesSettings());
  if (version < 8 && Object.keys(saved).length > 0) keepPre8ThreadsHome(out, defaultFilesSettings());
  applyFilesMode(out, defaultFilesSettings());
  if (!isPostKeySetting(out.postKey)) out.postKey = "mod-enter";
  if (!isPastedImagesSetting(out.pastedImages)) out.pastedImages = "with-comment";
  if (!isAgentWhenDone(out.agentWhenDone)) out.agentWhenDone = "fyi";
  if (!isAgentTestState(out.agentTest)) out.agentTest = null;
  // The "Don't show again" on the old note at the top of the tab (before
  // the Agents row replaced it): nothing reads it now.
  delete out.agentNoteHintDismissed;
  out.settingsVersion = SETTINGS_VERSION;
  return out;
}

/**
 * The CSS variable each state's colour is set on, on the document body. A
 * state with no colour set leaves its variable unset, and the stylesheet's
 * fallback (the theme's yellow and orange, or today's purple, green and grey) shows.
 */
export const STATE_COLOR_VARS: Record<ColorState, string> = {
  review: "--vf-comments-review-color",
  open: "--vf-comments-marker-color",
  fyi: "--vf-comments-fyi-color",
  resolved: "--vf-comments-resolved-color",
  problems: "--vf-comments-problem-color",
};
/** What each state falls back to when its variable is unset; mirrors styles.css. */
export const STATE_COLOR_FALLBACKS: Record<ColorState, string> = {
  review: "var(--color-yellow)",
  open: "#b58cf6",
  fyi: "#8fd19e",
  resolved: QUIET_GREY,
  problems: "var(--color-orange)",
};

const COLOR_SCHEME_LABEL: Record<ColorScheme, string> = {
  default: "Default",
  "color-blind-safe": "Color-blind safe",
  custom: "Custom",
};

/** A swatch's hover text: with every status color shown in documents, open, review and FYI each color their own glyphs and passage marks. */
function colorStateText(state: ColorState, allStatusColors: boolean): string {
  if (!allStatusColors) return COLOR_STATE_LABEL[state].text;
  switch (state) {
    case "open":
      return "Open comments. (You made the last reply.) Also their glyphs and passage marks in the text.";
    case "review":
      return `${COLOR_STATE_LABEL.review.text} Also their glyphs and passage marks in the text.`;
    case "fyi":
      return `${COLOR_STATE_LABEL.fyi.text} Also their glyphs and passage marks in the text.`;
    default:
      return COLOR_STATE_LABEL[state].text;
  }
}

/** The swatches, in the order the row shows them: open first, as the color everything unresolved takes. */
const SWATCH_ORDER: readonly ColorState[] = ["open", "review", "fyi", "resolved", "problems"];

const COLOR_STATE_LABEL: Record<ColorState, { caption: string; text: string }> = {
  open: {
    caption: "Open",
    text: "Open comments. (You made the last reply.) Also the color of all unresolved glyphs and passage marks in the text.",
  },
  review: {
    caption: "Review",
    text: "Comments waiting for your review. Someone else made the last reply.",
  },
  fyi: {
    caption: "FYI",
    text: "Someone else made the last reply and marked it FYI: nothing needed from you.",
  },
  resolved: {
    caption: "Resolved",
    text: "Resolved comments. Also the color of the glyph and underline for resolved passages.",
  },
  problems: {
    caption: "Problem",
    text: PROBLEM_COLOR_TEXT,
  },
};

/** Asks before a click on a preset's swatch replaces the reader's own Custom colors. */
class ReplaceCustomColorsModal extends Modal {
  constructor(
    app: App,
    private readonly presetName: string,
    private readonly choose: (replace: boolean) => void,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle("Change a color");
    this.contentEl.createEl("p", {
      text: `Your Custom colors differ from the ${this.presetName} colors. Start Custom again from the ${this.presetName} colors, or switch to your own Custom colors?`,
    });
    new Setting(this.contentEl)
      .addButton((b) =>
        markDestructive(b.setButtonText(`Replace with ${this.presetName}`)).onClick(() => {
          this.close();
          this.choose(true);
        }),
      )
      .addButton((b) =>
        b.setButtonText("Use my Custom colors").setCta().onClick(() => {
          this.close();
          this.choose(false);
        }),
      )
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()));
  }
}

export const DEFAULT_SETTINGS: VfCommentsSettings = {
  author: "",
  threadsFolder: DEFAULT_PATH_SETTINGS.threadsFolder,
  threadsHome: DEFAULT_PATH_SETTINGS.threadsHome,
  rootFolder: DEFAULT_PATH_SETTINGS.rootFolder,
  markerDisplay: "glyph",
  linkLineDisplay: DEFAULT_LINK_LINE_DISPLAY,
  showInDocuments: true,
  showBuildInPane: false,
  hideFilesOffered: false,
  paneLayout: "flat",
  hiddenGroups: [],
  highlightAnchors: true,
  allStatusColors: false,
  collapseResolved: true,
  keepFileOnDelete: false,
  idDate: false,
  idWords: false,
  filesUseCustom: false,
  filesCustom: null,
  agentPattern: "",
  colorScheme: "default",
  customColors: null,
  itemRows: defaultItemRows(),
  tickedBoxCloses: true,
  highlightUseCustom: false,
  highlightCustom: null,
  highlightHeadings: false,
  jumpButton: "all",
  postKey: "mod-enter",
  pastedImages: "with-comment",
  agentWhenDone: "fyi",
  agentNoteFile: DEFAULT_AGENT_NOTE_FILE,
  agentTest: null,
  showProvenance: true,
  settingsVersion: SETTINGS_VERSION,
};

/** The compiled agent pattern, or null when the setting is empty or invalid. */
export function compileAgentPattern(pattern: string): RegExp | null {
  if (!pattern.trim() || riskyPattern(pattern)) return null;
  try {
    return new RegExp(pattern, "i");
  } catch {
    return null;
  }
}

// Replaced by esbuild's `define` at build time; absent when the bundle was built some other way.
declare const __BUILD_INFO__: BuildInfo | undefined;

export function currentBuildInfo(): BuildInfo {
  try {
    return typeof __BUILD_INFO__ === "undefined" ? {} : (__BUILD_INFO__ ?? {});
  } catch {
    return {};
  }
}

export class VfCommentsSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: VfCommentsPlugin,
  ) {
    super(app, plugin);
  }

  /**
   * Where the vault's attachment setting sends a comment's image, in words.
   * `getConfig` is undocumented; without it the sentence names the setting only.
   */
  private attachmentFolderInWords(): string {
    try {
      const vault = this.app.vault as unknown as {
        getConfig?: (key: string) => unknown;
      };
      if (typeof vault.getConfig === "function") {
        const value = vault.getConfig("attachmentFolderPath");
        if (typeof value === "string" || value === undefined)
          return describeAttachmentFolder(value);
      }
    } catch {
      // Fall through to the generic wording.
    }
    return "the folder that setting names";
  }

  /**
   * One compact row: the scheme in a dropdown, then a swatch per state with a
   * caption and its meaning on hover. Default and Color-blind safe are fixed:
   * their swatches show the colours and cannot be picked. Under Custom each
   * swatch opens a picker and, where it differs, has a reset to the Default
   * scheme's colour.
   */
  private displayColors(containerEl: HTMLElement): void {
    const { colorScheme } = this.plugin.settings;
    const editable = colorsEditable(colorScheme);
    const changed = async (redraw: boolean) => {
      await this.plugin.saveSettings();
      this.plugin.applyColors();
      if (redraw) this.display();
    };
    const row = new Setting(containerEl)
      .setName("Colors")
      .setDesc("Hover over a color for an explanation. Click one to change it: your own colors are kept as Custom.")
      .addDropdown((d) =>
        d
          .addOptions(COLOR_SCHEME_LABEL)
          .setValue(colorScheme)
          .onChange(async (value) => {
            if (!isColorScheme(value)) return;
            this.plugin.chooseColorScheme(value);
            await changed(true);
          }),
      );
    row.settingEl.addClass("vf-comments-colors", WIDE_CONTROL_CLASS);
    const swatches = row.settingEl.createDiv({ cls: "vf-comments-swatches" });
    this.swatchSamples = [];
    for (const state of SWATCH_ORDER) {
      const label = COLOR_STATE_LABEL[state];
      const text = colorStateText(state, this.plugin.settings.allStatusColors);
      const cell = swatches.createDiv({ cls: "vf-comments-swatch", attr: { "data-state": state } });
      cell.setAttr(
        "aria-label",
        editable ? text : `${text} Click to change it (as a Custom color).`,
      );
      const picker = new ColorComponent(cell).setValue(
        this.plugin.effectiveColorHex(state),
      );
      // The caption is its own sample: the word drawn as that status looks in
      // a document. Problem is shown in the pane only, so its caption is plain.
      const caption = cell.createSpan({ cls: "vf-comments-swatch-caption", text: label.caption });
      if (state !== "problems") {
        caption.addClass("vf-comments-swatch-sample");
        const drawSample = () => this.drawSwatchSample(caption, state, label.caption);
        this.swatchSamples.push(drawSample);
        drawSample();
      }
      if (!editable) {
        // A preset's colors are fixed: a click starts Custom from them and
        // opens this color's picker there, so the click still changes it.
        const input = cell.querySelector<HTMLInputElement>("input[type=color]");
        input?.addEventListener("click", (e) => {
          e.preventDefault();
          this.customizeFrom(state);
        });
        continue;
      }
      const reset = new ExtraButtonComponent(cell)
        .setIcon("rotate-ccw")
        .setTooltip("Back to the Default color")
        .onClick(async () => {
          this.plugin.resetColor(state);
          await changed(true);
        });
      reset.extraSettingsEl.addClass("vf-comments-swatch-reset");
      // Nothing to reset where the color already is the Default's.
      const showReset = () =>
        reset.extraSettingsEl.toggleClass(
          "is-hidden",
          !showsReset(
            { scheme: this.plugin.settings.colorScheme, custom: this.plugin.settings.customColors },
            state,
          ),
        );
      showReset();
      // No redraw while picking: it would close the picker.
      picker.onChange(async (value) => {
        this.plugin.editColor(state, value);
        showReset();
        await changed(false);
      });
    }
  }

  /** Redraws of the swatches' samples, for the settings they follow (highlighting, marker display). */
  private swatchSamples: (() => void)[] = [];

  /**
   * A swatch's state as it looks in the text: its caption and a marker,
   * following "Show all comment status colors in documents", the
   * highlighting setting and the marker display. Without the first, review
   * and FYI comments are drawn in the Open color, as in a document.
   */
  private drawSwatchSample(el: HTMLElement, state: Exclude<ColorState, "problems">, text: string): void {
    el.empty();
    const s = this.plugin.settings;
    const drawn: MarkState = state === "resolved" || s.allStatusColors ? state : "open";
    const passage = el.createSpan({ text });
    if (s.highlightAnchors) passage.addClass("vf-comments-passage", `is-${drawn}`);
    if (s.markerDisplay === "source") el.createSpan({ cls: "vf-comments-ref", text: "[^t-…]" });
    else if (s.markerDisplay !== "hidden")
      el.appendChild(buildGlyph("", s.markerDisplay === "count" ? 2 : null, drawn, () => {}));
  }

  /**
   * Switch from a preset to Custom, starting from the preset's colors, and
   * open `state`'s picker. Asks first when that would replace a custom set
   * the reader made; "Use my Custom colors" switches without replacing it.
   */
  private customizeFrom(state: ColorState): void {
    const s = this.plugin.settings;
    const choice = { scheme: s.colorScheme, custom: s.customColors };
    const apply = async (replace: boolean) => {
      if (replace) {
        const out = customizeFromPreset(choice);
        s.colorScheme = out.scheme;
        s.customColors = out.custom;
      } else this.plugin.chooseColorScheme("custom");
      await this.plugin.saveSettings();
      this.plugin.applyColors();
      this.display();
      this.containerEl
        .querySelector<HTMLInputElement>(`.vf-comments-swatch[data-state="${state}"] input[type=color]`)
        ?.click();
    };
    if (customizingReplacesCustom(choice))
      new ReplaceCustomColorsModal(this.app, COLOR_SCHEME_LABEL[s.colorScheme], (r) => void apply(r)).open();
    else void apply(true);
  }

  /**
   * The document the examples are drawn for: a made-up "Some Document.md"
   * one folder down (inside the named folder when that is the setting), so the
   * paths read as the user's document, not one of the plugin's, and show where
   * the threads folder goes relative to it.
   */
  private exampleDocument(): string {
    const s = this.plugin.settings;
    const folder = s.threadsHome === "named-folder" && s.rootFolder ? joinPath(s.rootFolder, "notes") : "notes";
    return joinPath(folder, SAMPLE_DOCUMENT_NAME);
  }

  /** The id a new comment would get under the current settings, with a fixed random six. */
  private exampleId(passage: string): string {
    const id = makeThreadId(new Date(), [], undefined, {
      date: this.plugin.settings.idDate,
      words: this.plugin.settings.idWords ? passage : null,
    });
    return id.slice(0, id.length - EXAMPLE_TAIL.length) + EXAMPLE_TAIL;
  }

  /**
   * Comment files: where they go, where pasted images go, and what
   * happens to a deleted thread's file. The example under the folders is
   * redrawn on every change without redrawing the rows, so a text box keeps
   * its focus.
   */
  private displayThreadFiles(containerEl: HTMLElement): HTMLElement {
    const files = settingSection(containerEl, "Comment files and IDs");
    files.createDiv({
      cls: "setting-item vf-comments-section-intro",
      text: "Comments each have their own file, organized into folders by document. Below you can adjust where these files sit, and what their IDs look like.",
    });
    const locked = !this.plugin.settings.filesUseCustom;
    new Setting(files)
      .setClass("vf-comments-files-switch")
      .setName(USE_CUSTOM_SETTINGS_NAME)
      .setDesc(customSettingsSwitchDesc(!locked))
      .addToggle((t) =>
        t.setValue(!locked).onChange(async (on) => {
          await this.setFilesCustom(on);
          this.display();
          this.plugin.offerMoveAfterSettingChange();
        }),
      );
    if (locked) files.addClass("is-defaults");
    const example = createDiv({ cls: "vf-comments-example" });
    const redraw = () => this.drawFilesExample(example);

    const s = this.plugin.settings;
    new Setting(files)
      .setName("Comment files go")
      .setDesc(THREADS_HOME_DESC[s.threadsHome])
      .addDropdown((d) =>
        d
          .addOptions(threadsHomeOptions(s.threadsHome))
          .setValue(s.threadsHome)
          .setDisabled(locked)
          .onChange(async (value) => {
            if (!isThreadsHome(value)) return;
            s.threadsHome = value;
            await this.saveFilesSettings();
            this.display();
            this.plugin.offerMoveAfterSettingChange();
          }),
      );

    // One row for the path: the parts the choice above fixes as text, the
    // parts you choose as fields, in the order they make the path.
    const folderRow = new Setting(files).setClass("vf-comments-folder-path-row").setName(FOLDER_ROW_NAME);
    const path = folderRow.controlEl.createDiv({ cls: "vf-comments-folder-path" });
    for (const part of FOLDER_PATH_PARTS[s.threadsHome]) {
      if ("text" in part) {
        path.createSpan({ cls: "vf-comments-folder-path-fixed", text: part.text });
        continue;
      }
      const field = part.field;
      const input = path.createEl("input", {
        type: "text",
        cls: `vf-comments-folder-path-field is-${field}`,
        attr: {
          placeholder: field === "rootFolder" ? "docs" : DEFAULT_SETTINGS.threadsFolder,
          "aria-label": field === "rootFolder" ? "Parent folder name" : "Comments folder",
          spellcheck: "false",
        },
      });
      input.value = s[field];
      input.disabled = locked;
      input.addEventListener("input", () => void (async () => {
        const value = input.value;
        const check =
          field === "rootFolder"
            ? (v: string) => (v.includes("/") || v.includes("\\") ? "a folder name, not a path" : unsafeVaultPath(v))
            : unsafeVaultPath;
        if (!checkVaultPath(folderRow, value, check)) return;
        if (field === "rootFolder") s.rootFolder = value.trim();
        else s.threadsFolder = value.trim().replace(/\/+$/, "") || DEFAULT_SETTINGS.threadsFolder;
        await this.saveFilesSettings();
        redraw();
        this.refreshFileManagement();
      })());
    }

    new Setting(files)
      .setName("Save images")
      .setDesc("Where images pasted or dropped into a comment are saved.")
      .addDropdown((d) =>
        d
          .addOptions({
            "with-comment": "With the comment",
            obsidian: "Obsidian's attachment setting",
          })
          .setValue(this.plugin.settings.pastedImages)
          .setDisabled(locked)
          .onChange(async (value) => {
            if (!isPastedImagesSetting(value)) return;
            this.plugin.settings.pastedImages = value;
            await this.saveFilesSettings();
            redraw();
            this.refreshFileManagement();
          }),
      );

    const exampleRow = new Setting(files).setClass("vf-comments-example-row");
    exampleRow.infoEl.appendChild(example);
    redraw();

    return files;
  }

  /** Where a new thread's file and a pasted image would go, for the example document. */
  private drawFilesExample(el: HTMLElement): void {
    el.empty();
    const doc = this.exampleDocument();
    const file = threadFilePath(doc, this.exampleId(EXAMPLE_PASSAGE), this.plugin.pathSettings());
    const line = (label: string, value: string) => {
      const row = el.createDiv({ cls: "vf-comments-example-line" });
      row.createSpan({ cls: "vf-comments-example-label", text: label });
      row.createEl("code", { text: value });
    };
    line("Document", doc);
    line("A comment file", file);
    line(
      "Pasted images",
      this.plugin.settings.pastedImages === "with-comment"
        ? joinPath(dirname(file), COMMENT_ATTACHMENTS_FOLDER, "comment-YYYYMMDDHHMM.png")
        : `Obsidian's setting: ${this.attachmentFolderInWords()}`,
    );
  }

  /**
   * Comment IDs: the random six always, the date and the passage's words
   * when ticked, and an example of a comment written with them.
   */
  private displayCommentIds(section: HTMLElement): void {
    section.createDiv({ cls: "setting-item setting-item-heading vf-comments-subheading", text: "Comment IDs" });
    const row = new Setting(section).setClass("vf-comments-ids-row");
    row.infoEl.empty();
    const parts = row.infoEl.createDiv({ cls: "vf-comments-id-parts" });
    const example = createDiv({ cls: "vf-comments-example" });
    const redraw = () => this.drawIdExample(example);

    const part = (
      label: string,
      summary: string,
      value: boolean | null,
      set?: (v: boolean) => void,
    ) => {
      const item = parts.createEl("label", { cls: "vf-comments-id-part" });
      const control = item.createDiv({ cls: "vf-comments-id-part-control" });
      if (value === null) {
        control.createSpan({ cls: "vf-comments-id-lozenge", text: label });
      } else {
        const box = control.createEl("input", { type: "checkbox" });
        box.checked = value;
        box.disabled = !this.plugin.settings.filesUseCustom;
        box.addEventListener("change", () => {
          set?.(box.checked);
          redraw();
        });
        control.createSpan({ text: label });
      }
      item.createDiv({ cls: "setting-item-description", text: summary });
    };
    part("ID", `Unique ID per comment (e.g., ${EXAMPLE_TAIL}). Required.`, null);
    part("Date", "Add the date to a comment ID.", this.plugin.settings.idDate, (v) => {
      this.plugin.settings.idDate = v;
      void this.saveFilesSettings();
    });
    part("Slug", "Add a text summary slug to the comment ID.", this.plugin.settings.idWords, (v) => {
      this.plugin.settings.idWords = v;
      void this.saveFilesSettings();
    });
    row.infoEl.appendChild(example);
    redraw();
    new Setting(section).setDesc(
      "Changing these never loses a comment: VF Comments still finds comments written under other settings.",
    );
  }

  /**
   * The rows used now and then, under the ones that say where comment files go
   * and what they look like: moving files into place, hiding them from search,
   * and what happens to a deleted comment's file.
   */
  /** Redraws the management rows' descriptions after a folder or image setting changes; set by displayFileManagement. */
  private refreshFileManagement: () => void = () => {};

  private displayFileManagement(files: HTMLElement): void {
    files.createDiv({ cls: "setting-item setting-item-heading vf-comments-subheading", text: "Comment file management" });
    const locked = !this.plugin.settings.filesUseCustom;
    // Not locked by the switch: moving files into place is not a setting.
    const move = new Setting(files).setClass("vf-comments-files-action").setName("Move comment files to match these settings");
    let moveButton: ButtonComponent | null = null;
    const moveDesc = () => {
      const { documents, example: one } = this.plugin.misplacedCommentFiles();
      move.setDesc(
        documents === 0
          ? "Every comment file is where these settings put it."
          : `The comment files of ${documents} document${documents === 1 ? " are" : "s are"} somewhere else, such as ${one?.doc}'s in ${one?.folder}/. Move them into place, with their images, and update the links. (They still work where they are, and nothing is overwritten.)`,
      );
      moveButton?.setDisabled(documents === 0);
    };
    move.addButton((b) => {
      moveButton = b;
      b.setButtonText("Move…").onClick(async () => {
        await this.plugin.moveCommentFiles(null);
        moveDesc();
      });
    });
    moveDesc();

    const exclude = new Setting(files).setClass("vf-comments-files-action").setName("Hide comment files from search");
    // A switch over Obsidian's Excluded files: it reads their state each time,
    // so an entry added or removed in Files and links shows here too.
    const excludeDesc = () => {
      const on = this.plugin.commentsExcluded();
      exclude.setDesc(hideFromSearchDesc(on, this.plugin.settings.threadsFolder));
      exclude.controlEl.empty();
      exclude.addToggle((t) =>
        t.setValue(on).onChange((want) => {
          this.plugin.setCommentsExcluded(want);
          excludeDesc();
        }),
      );
    };
    excludeDesc();

    if (Platform.isDesktopApp) {
      const claude = new Setting(files).setClass("vf-comments-files-action").setName("Hide comment files from Claude Code");
      const claudeDesc = async () => {
        const on = await this.plugin.claudeHelperOn();
        claude.setDesc(claudeHelperDesc(on));
        claude.controlEl.empty();
        claude.addToggle((t) =>
          t.setValue(on).onChange(async (want) => {
            await this.plugin.setClaudeHelper(want);
            await claudeDesc();
          }),
        );
      };
      void claudeDesc();
    }

    const keep = new Setting(files).setName("Keep the file of a deleted comment");
    const keepDesc = () =>
      keep.setDesc(
        this.plugin.settings.keepFileOnDelete
          ? `When a comment is deleted, its file stays in its “${this.plugin.settings.threadsFolder}” folder, listed at the bottom of the pane so you can re-attach it.`
          : this.plugin.settings.pastedImages === "with-comment"
            ? "When a comment is deleted, its file and the images pasted into it are deleted as well, into the trash."
            : "When a comment is deleted, its file is deleted as well, into the trash. Pasted images stay where Obsidian put them.",
      );
    keepDesc();
    keep.addToggle((toggle) =>
      toggle.setValue(this.plugin.settings.keepFileOnDelete).setDisabled(locked).onChange(async (value) => {
        this.plugin.settings.keepFileOnDelete = value;
        await this.saveFilesSettings();
        keepDesc();
      }),
    );
    this.refreshFileManagement = () => {
      keepDesc();
      moveDesc();
      excludeDesc();
    };
  }

  /** Save a change to the files and IDs pane, keeping the reader's own copy in step while Custom is on. */
  private async saveFilesSettings(): Promise<void> {
    syncFilesCustom(this.plugin.settings as unknown as Record<string, unknown>, defaultFilesSettings());
    await this.plugin.saveSettings();
  }

  /** Switch the files and IDs pane between the defaults and the reader's own values, losing neither. */
  private async setFilesCustom(on: boolean): Promise<void> {
    setFilesMode(this.plugin.settings as unknown as Record<string, unknown>, on, defaultFilesSettings());
    await this.plugin.saveSettings();
  }

  /** A comment on the sample sentence as it would be written now: the marker, then its link line. */
  private drawIdExample(el: HTMLElement): void {
    el.empty();
    const doc = this.exampleDocument();
    const id = this.exampleId(EXAMPLE_PASSAGE);
    const file = threadFilePath(doc, id, this.plugin.pathSettings());
    const head = el.createDiv({ cls: "vf-comments-example-head" });
    head.appendText(`Comment ID for “${EXAMPLE_PASSAGE}”: `);
    head.createEl("code", { text: id });
    el.createDiv({ cls: "setting-item-description", text: "Inline in Markdown:" });
    el.createEl("code", { cls: "vf-comments-example-block", text: `${EXAMPLE_PASSAGE}${makeReference(id)}` });
    el.createDiv({ cls: "setting-item-description", text: "Footnote (bottom of the document):" });
    el.createEl("code", {
      cls: "vf-comments-example-block",
      text: makeDefinition(id, EXAMPLE_PASSAGE, encodeLinkPath(relativePath(doc, file))),
    });
  }

  /**
   * The sample sentence with a comment on it: first as the Markdown is
   * written, then as a document shows it with the marker display and the
   * passage highlighting as set now.
   */
  private drawMarkerExample(el: HTMLElement): void {
    el.empty();
    const id = this.exampleId(EXAMPLE_PASSAGE);
    el.createDiv({ cls: "setting-item-description", text: "In Markdown:" });
    el.createEl("code", { cls: "vf-comments-example-block", text: `${EXAMPLE_PASSAGE}${makeReference(id)}` });
    el.createDiv({ cls: "setting-item-description", text: "In the document:" });
    const shown = el.createDiv({ cls: "vf-comments-example-rendered" });
    const passage = shown.createSpan({ text: EXAMPLE_PASSAGE });
    if (this.plugin.settings.highlightAnchors) passage.addClass("vf-comments-passage", "is-open");
    const display = this.plugin.settings.markerDisplay;
    if (display === "source") shown.createSpan({ cls: "vf-comments-ref", text: makeReference(id) });
    else if (display !== "hidden")
      shown.appendChild(buildGlyph(id, display === "count" ? 3 : null, "open", () => {}));
  }

  /** Two comment footnotes at a document's end, as the footnote setting shows them. */
  private drawFootnoteExample(el: HTMLElement): void {
    el.empty();
    const doc = this.exampleDocument();
    const ids = [this.exampleId(EXAMPLE_PASSAGE), this.exampleId("A second comment.").replace(EXAMPLE_TAIL, "p7m2q4")];
    const passages = [EXAMPLE_PASSAGE, "A second comment."];
    el.createDiv({ cls: "setting-item-description", text: "At the end of the document:" });
    const shown = el.createDiv({ cls: "vf-comments-example-rendered" });
    const mode = this.plugin.settings.linkLineDisplay;
    if (mode === "hidden") {
      shown.createSpan({ cls: "vf-comments-hidden-def", text: "⋯" });
      shown.createSpan({ cls: "setting-item-description", text: "  (one ⋯ per line; the cursor on it shows the line)" });
    } else if (mode === "folded") {
      const pill = shown.createSpan({ cls: "vf-comments-folded-links" });
      pill.appendChild(buildGlyph("", null, null, () => {}).querySelector("svg") as SVGSVGElement);
      pill.appendText(" 2 comment footnotes");
    } else
      ids.forEach((id, i) => {
        const file = threadFilePath(doc, id, this.plugin.pathSettings());
        shown.createEl("code", {
          cls: "vf-comments-example-block",
          text: makeDefinition(id, passages[i], encodeLinkPath(relativePath(doc, file))),
        });
      });
  }

  /** Where the Instructions file row says whether the file carries them; refreshed while the tab is open. */
  private agentStatusEl: HTMLElement | null = null;
  private stopWatching: (() => void) | null = null;

  /**
   * Keep the Agent instructions status line true while the tab is open: it
   * changes when the instructions file or a CLAUDE.md changes, and when a
   * setting the instructions are written from does.
   */
  private watchAgentStatus(): void {
    this.stopWatching?.();
    const { vault } = this.app;
    const onPath = (path: string) => {
      if (this.plugin.concernsAgentNote(path)) void this.refreshAgentStatus();
    };
    const refs = [
      vault.on("modify", (f) => onPath(f.path)),
      vault.on("create", (f) => onPath(f.path)),
      vault.on("delete", (f) => onPath(f.path)),
      vault.on("rename", (f, old) => {
        onPath(f.path);
        onPath(old);
      }),
    ];
    const stopSaved = this.plugin.onSettingsSaved(() => void this.refreshAgentStatus());
    this.stopWatching = () => {
      for (const ref of refs) vault.offref(ref);
      stopSaved();
      this.stopWatching = null;
    };
  }

  hide(): void {
    super.hide();
    this.stopWatching?.();
    this.agentStatusEl = null;
    this.agentSummary = null;
    this.agentsHereEl = null;
  }

  private async refreshAgentStatus(): Promise<void> {
    const el = this.agentStatusEl;
    if (!el) return;
    const { state, claude, agentsCommentHere } = await this.plugin.agentNoteStatus();
    // The tab was redrawn or closed while the files were read.
    if (el !== this.agentStatusEl) return;
    el.empty();
    const name = this.plugin.settings.agentNoteFile;
    this.drawAgentSummary(state, claude?.name ?? null, agentsCommentHere);
    this.drawAgentsHere();
    // The same story as the Agents row at the top: both come from agentSummaryState.
    for (const status of agentSectionStatus(state, claude?.name ?? null, agentsCommentHere, name)) {
      const line = el.createDiv({
        cls: `vf-comments-agent-status-line is-${state}${status.warning ? " vf-comments-setting-warning" : ""}${status.action === "add-claude-import" ? " is-claude" : ""}`,
      });
      line.createSpan({ text: status.text });
      if (status.action === "write-again")
        this.statusButton(line, "Write again", () => this.plugin.writeAgentNote());
      else if (status.action === "add-claude-import" && claude)
        this.statusButton(line, claudeButtonText(claude.name), () => this.plugin.addClaudeImport(claude.name));
    }
  }

  /** The "In this vault: …" line under Agent authors and Show agents' models; set by display. */
  private agentsHereEl: HTMLElement | null = null;

  private drawAgentsHere(): void {
    this.agentsHereEl?.setText(agentAuthorsHere(this.plugin.settings.agentPattern, this.plugin.firstAgentAuthor()));
  }

  /** The Agents row at the top of the tab, filled once the instructions file has been read. */
  private agentSummary: StatusRow | null = null;

  private drawAgentSummary(state: AgentNoteState, claudeName: string | null, agentsCommentHere: boolean): void {
    const summary = agentSummaryState(state, claudeName, agentsCommentHere);
    this.agentSummary?.set(AGENT_SUMMARY_TEXT[summary], `is-${summary}`, () =>
      this.scrollToSection(AGENTS_SECTION_CLASS),
    );
  }

  /** Scroll the tab to the section carrying `sectionClass`. */
  private scrollToSection(sectionClass: string): void {
    this.containerEl
      .querySelector(`.${sectionClass}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  private statusButton(parent: HTMLElement, text: string, run: () => Promise<void>): void {
    const button = parent.createEl("button", { cls: "vf-comments-agent-status-button", text });
    button.addEventListener("click", () => {
      button.disabled = true;
      void run().finally(() => void this.refreshAgentStatus());
    });
  }

  /**
   * Obsidian's settings search (1.13 and later) reads this; the tab still
   * draws itself in display(), so these are search entries only. Older
   * Obsidian never calls it.
   */
  getSettingDefinitions(): SettingDefinitionItem[] {
    return SEARCHABLE_SETTINGS.map(({ section, name, aliases }) => ({
      name,
      desc: section ? `VF Comments › ${section}` : "VF Comments",
      aliases: section ? [section, ...(aliases ?? [])] : aliases,
    }));
  }

  /**
   * Obsidian (1.13 and later) draws a tab from its setting definitions when it
   * has any; this tab draws itself, so it always goes to display(). Not in
   * the API's types: Obsidian calls it, the plugin never does.
   */
  renderTab(): void {
    this.display();
  }

  /**
   * The drawn row a search hit points at, so Obsidian's settings search can
   * scroll to it and mark it: the row whose name is the definition's.
   */
  getElementForDefinition(def: { name?: unknown }): HTMLElement | undefined {
    for (const row of Array.from(this.containerEl.querySelectorAll<HTMLElement>(".setting-item"))) {
      if (row.querySelector(".setting-item-name")?.textContent === def.name) return row;
    }
    return undefined;
  }

  display(): void {
    const { containerEl } = this;
    this.watchAgentStatus();
    // Redrawing (a dropdown changed, a reset) keeps the reader's place in
    // the tab instead of jumping back to its top.
    const scroller = containerEl.scrollHeight > containerEl.clientHeight ? containerEl : containerEl.parentElement;
    const keepScroll = scroller?.scrollTop ?? 0;
    this.drawTab();
    void this.refreshAgentStatus();
    if (scroller) scroller.scrollTop = keepScroll;
  }

  private drawTab(): void {
    const { containerEl } = this;
    containerEl.empty();
    // On a phone or tablet where it was turned on: the switch to turn it off.
    addRunOnMobileRow(containerEl, this.plugin);
    const general = settingSection(containerEl);
    const nameDesc = "This will be signed on each comment you add.";
    const nameRow = new Setting(general).setName("Your name").setDesc(nameDesc);
    nameRow.addText((text) =>
      text
        .setPlaceholder("e.g. alice")
        .setValue(this.plugin.settings.author)
        .onChange(async (value) => {
          // A name the format cannot hold is not saved; an empty one is (no name set).
          const problem = value.trim() ? authorNameProblem(value) : null;
          nameRow.setDesc(problem ?? nameDesc);
          if (problem) return;
          this.plugin.settings.author = value.trim();
          await this.plugin.saveSettings();
        }),
    );

    const status = this.plugin.suggestedHotkeyStatus();
    new Setting(general)
      .setClass(WIDE_CONTROL_CLASS)
      .setName("Hotkeys")
      .setDesc(
        createFragment((f) => {
          f.appendText(
            status?.allAssigned
              ? "All suggested hotkeys are currently assigned."
              : "No hotkeys are assigned by default. Click “Assign suggested hotkeys” to assign the plugin's suggested keys.",
          );
          if (status && status.clashes.length > 0)
            f.createDiv({
              cls: "vf-comments-setting-warning",
              text: `Note: some suggested hotkeys collide with other key assignments. ${status.clashes.join(" ")}`,
            });
        }),
      )
      .addButton((b) =>
        b
          .setButtonText("Assign suggested hotkeys")
          .onClick(async () => {
            await this.plugin.assignSuggestedHotkeys();
          }),
      )
      .addButton((b) =>
        b.setButtonText("Open hotkeys for VF Comments").onClick(() => this.plugin.openHotkeys()),
      );

    const postDesc = (mode: PostKey) =>
      `What Enter does in comment boxes. Now: ${postKeyBehaviour(mode, Platform.isMacOS)}`;
    const post = new Setting(general)
      .setClass(WIDE_CONTROL_CLASS)
      .setName("Post a comment or reply with")
      .setDesc(postDesc(this.plugin.settings.postKey))
      .addDropdown((d) =>
        d
          .addOptions(postKeyLabels(Platform.isMacOS))
          .setValue(this.plugin.settings.postKey)
          .onChange(async (value) => {
            if (!isPostKeySetting(value)) return;
            this.plugin.settings.postKey = value;
            post.setDesc(postDesc(value));
            await this.plugin.saveSettings();
            this.plugin.refreshPane();
          }),
      );

    new Setting(general)
      .setClass(WIDE_CONTROL_CLASS)
      .setName(NEEDS_YOU_SCOPE_NAME)
      .setDesc(needsAttentionDesc(Platform.isMacOS))
      .addDropdown((d) =>
        d
          .addOptions({
            all: "Everything that needs you",
            comments: "Comments only",
          })
          .setValue(this.plugin.settings.jumpButton)
          .onChange(async (value) => {
            if (!isJumpScope(value)) return;
            this.plugin.settings.jumpButton = value;
            await this.plugin.saveSettings();
            this.plugin.refreshPane();
          }),
      );

    // Last in the top box: a new reader is told how to comment before
    // anything about agents. Filled by refreshAgentStatus once the
    // instructions file has been read.
    this.agentSummary = statusRow(general, "Agents");
    // Shown only while Document highlighting is off: the switch sits far
    // down the tab, so the top says it is off and links to it.
    if (!this.plugin.settings.highlightHeadings)
      statusRow(general, DOCUMENT_HIGHLIGHTING_HEADING).set(HIGHLIGHTING_OFF_TEXT, "is-off", () =>
        this.scrollToSection(HIGHLIGHTING_SECTION_CLASS),
      );

    const display = settingSection(containerEl, "Display");
    const markerExample = createDiv({ cls: "vf-comments-example" });
    const markerRow = new Setting(display)
      .setName("Marker display")
      .setDesc("How a comment's marker appears in documents.")
      .addDropdown((dd) =>
        dd
          .addOptions({
            glyph: "Small glyph",
            count: "Glyph with comment count",
            hidden: "Hidden",
            source: "Raw Markdown",
          })
          .setValue(this.plugin.settings.markerDisplay)
          .onChange(async (value) => {
            this.plugin.settings.markerDisplay = value as MarkerDisplay;
            await this.plugin.saveSettings();
            this.plugin.refreshEditors();
            this.drawMarkerExample(markerExample);
            for (const redraw of this.swatchSamples) redraw();
          }),
      );

    markerRow.infoEl.appendChild(markerExample);
    this.drawMarkerExample(markerExample);

    this.displayColors(display);

    new Setting(display)
      .setName("Show all comment status colors in documents")
      .setDesc(allStatusColorsDesc(this.plugin.settings.allStatusColors))
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.allStatusColors).onChange(async (value) => {
          this.plugin.settings.allStatusColors = value;
          await this.plugin.saveSettings();
          this.plugin.refreshEditors();
          this.display();
        }),
      );

    new Setting(display)
      .setName("Highlight commented passages")
      .setDesc(
        "Turn passage highlighting on or off. (You can also toggle this in the pane or with a hotkey.)",
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.highlightAnchors)
          .onChange(async (value) => {
            this.plugin.settings.highlightAnchors = value;
            await this.plugin.saveSettings();
            this.plugin.refreshEditors();
            this.drawMarkerExample(markerExample);
            for (const redraw of this.swatchSamples) redraw();
          }),
      );

    const footnoteExample = createDiv({ cls: "vf-comments-example" });
    const footnotes = new Setting(display)
      .setName("Comment footnotes")
      .setDesc("How comment footnotes are displayed at the end of the document.")
      .addDropdown((d) =>
        d
          .addOptions({ shown: "Shown", folded: "Folded to one line", hidden: "Hidden" })
          .setValue(this.plugin.settings.linkLineDisplay)
          .onChange(async (value) => {
            if (!isLinkLineDisplay(value)) return;
            this.plugin.settings.linkLineDisplay = value;
            await this.plugin.saveSettings();
            this.plugin.refreshEditors();
            this.drawFootnoteExample(footnoteExample);
          }),
      );
    footnotes.infoEl.appendChild(footnoteExample);
    this.drawFootnoteExample(footnoteExample);

    new Setting(display)
      .setName("Collapse resolved comments")
      .setDesc("The pane shows only their first line until you expand them.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.collapseResolved)
          .onChange(async (value) => {
            this.plugin.settings.collapseResolved = value;
            await this.plugin.saveSettings();
            this.plugin.refreshPane();
          }),
      );

    // Set once and rarely changed: after the rows people change day to day.
    const files = this.displayThreadFiles(containerEl);
    this.displayCommentIds(files);
    this.displayFileManagement(files);

    this.openItemSettings(
      settingSection(containerEl, DOCUMENT_HIGHLIGHTING_HEADING, undefined, undefined, HIGHLIGHTING_SECTION_CLASS),
    );

    // How the pane shows agents, then what agents are told.
    const agentRows = settingSection(containerEl, AGENTS_HEADING, undefined, undefined, AGENTS_SECTION_CLASS);
    new Setting(agentRows)
      .setName("Agent authors")
      .setDesc(AGENT_AUTHORS_DESC)
      .addText((text) =>
        text
          .setPlaceholder("e.g. -bot$")
          .setValue(this.plugin.settings.agentPattern)
          .onChange(async (value) => {
            this.plugin.settings.agentPattern = value.trim();
            await this.plugin.saveSettings();
            this.plugin.refreshPane();
            this.drawAgentsHere();
          }),
      );

    new Setting(agentRows)
      .setName("Show agents' models")
      .setDesc(SHOW_MODELS_DESC)
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.showProvenance)
          .onChange(async (value) => {
            this.plugin.settings.showProvenance = value;
            await this.plugin.saveSettings();
            this.plugin.refreshPane();
          }),
      );

    this.agentsHereEl = agentRows.createDiv({ cls: "setting-item vf-comments-agents-here" });
    this.drawAgentsHere();

    const instructionRows = agentRows;
    instructionRows.createDiv({
      cls: "setting-item setting-item-heading vf-comments-subheading",
      text: AGENT_INSTRUCTIONS_HEADING,
    });
    new Setting(instructionRows)
      .setName("When an agent has done what a comment asked")
      .setDesc(AGENT_WHEN_DONE_DESC)
      .addDropdown((d) =>
        d
          .addOptions({
            fyi: "Reply FYI and leave resolving to you",
            resolve: "Resolve the comment",
          })
          .setValue(this.plugin.settings.agentWhenDone)
          .onChange(async (value) => {
            if (!isAgentWhenDone(value)) return;
            this.plugin.settings.agentWhenDone = value;
            await this.plugin.saveSettings();
          }),
      );

    const agentNote = new Setting(instructionRows)
      .setClass(WIDE_CONTROL_CLASS)
      .setName("Instructions file")
      .setDesc(
        createFragment((f) => {
          f.appendText(instructionsFileDesc(this.plugin.settings.agentNoteFile));
          this.agentStatusEl = f.createDiv({ cls: "vf-comments-agent-status" });
        }),
      )
      .addText((text) =>
        text
          .setPlaceholder("AGENTS.md")
          .setValue(this.plugin.settings.agentNoteFile)
          .onChange(async (value) => {
            if (!checkVaultPath(agentNote, value, unsafeAgentNoteFile)) return;
            this.plugin.settings.agentNoteFile =
              value.trim() || DEFAULT_SETTINGS.agentNoteFile;
            await this.plugin.saveSettings();
          }),
      )
      .addButton((b) =>
        b.setButtonText("Show").onClick(() => this.plugin.showAgentNote()),
      )
      .addButton((b) =>
        b
          .setButtonText("Test with your agent")
          .onClick(() => void this.plugin.startAgentTest()),
      );

    const advanced = settingSection(containerEl, "Advanced");
    new Setting(advanced)
      .setName("Show VF Comments in documents")
      .setDesc(
        "Toggle off to see documents as they would appear without the plugin (the pane still works normally). Mostly for debugging, and for seeing what commented documents look like to others without VF Comments.",
      )
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.showInDocuments)
          .onChange((value) => void this.plugin.setShowInDocuments(value)),
      );

    new Setting(advanced)
      .setName(SHOW_BUILD_IN_PANE_NAME)
      .setDesc(SHOW_BUILD_IN_PANE_DESC)
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.showBuildInPane).onChange(async (value) => {
          this.plugin.settings.showBuildInPane = value;
          await this.plugin.saveSettings();
          this.plugin.refreshPane();
        }),
      );

    new Setting(advanced)
      .setName("Repair comment links in the whole vault")
      .setDesc(REPAIR_DESC)
      .addButton((b) =>
        b.setButtonText("Repair all").onClick(() => void this.plugin.repairAllThreadLinks()),
      );

    new Setting(advanced)
      .setName("Reset to defaults")
      .setDesc("Resets every setting except your name.")
      .addButton((b) =>
        markDestructive(b.setButtonText("Reset")).onClick(async () => {
          // The name is kept, and so is a test that is running (its document is
          // still there).
          const { author, agentTest } = this.plugin.settings;
          this.plugin.settings = { ...DEFAULT_SETTINGS, author, agentTest };
          await this.plugin.saveSettings();
          this.plugin.applyColors();
          this.plugin.refreshEditors();
          this.plugin.refreshPane();
          this.display();
        }),
      );

    const footer = containerEl.createDiv({ cls: "vf-comments-build-footer" });
    footer.createSpan({
      cls: "vf-comments-tagline",
      text: TAGLINE,
    });
    const version = this.plugin.manifest.version;
    const parts = buildIdentityParts({ ...currentBuildInfo(), version });
    if (parts.length) {
      const pill = footer.createSpan({ cls: "vf-comments-build", title: "Installed build" });
      const [first, ...rest] = parts;
      if (version && first === version.trim()) {
        pill.createSpan({ cls: "vf-comments-build-version", text: first });
        if (rest.length) pill.appendText(BUILD_SEPARATOR + rest.join(BUILD_SEPARATOR));
      } else {
        pill.setText(parts.join(BUILD_SEPARATOR));
      }
    }
  }

  /**
   * What counts as an item and in which state: the rule in three lines, one
   * table with a row per state (its words, its heading patterns), the
   * ticked-box switch, a box to try a heading in, and a reset.
   */
  private openItemSettings(containerEl: HTMLElement): void {
    // Re-reads the test box below; every rule above calls it as it changes.
    let refreshTry = () => {};
    const rows = this.plugin.settings.itemRows;
    const changed = async () => {
      refreshTry();
      syncHighlightCustom(this.plugin.settings as unknown as Record<string, unknown>);
      await this.plugin.saveSettings();
      this.plugin.paneView()?.requestReload();
    };
    const intro = containerEl.createDiv({ cls: "setting-item vf-comments-section-intro", text: ITEMS_INTRO_BEFORE_LINK });
    intro.createEl("a", { text: HIGHLIGHTING_DOC_LINK_TEXT, href: ITEMS_DOC_URL });
    intro.appendText(ITEMS_INTRO_AFTER_LINK);
    new Setting(containerEl)
      .setName(HIGHLIGHT_TOGGLE_NAME)
      .setDesc(HIGHLIGHT_TOGGLE_DESC)
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.highlightHeadings).onChange(async (value) => {
          this.plugin.settings.highlightHeadings = value;
          await this.plugin.saveSettings();
          this.plugin.paneView()?.requestReload();
          // The rest of the section, and the top box's status row, follow it.
          this.display();
        }),
      );
    // Off: the table and the rest are not shown; their values are kept.
    if (!this.plugin.settings.highlightHeadings) return;
    // On the defaults the table and the ticked-box switch are read-only; the
    // reader's own, if any, wait behind the switch and come back when it is on.
    const locked = !this.plugin.settings.highlightUseCustom;
    new Setting(containerEl)
      .setClass("vf-comments-highlight-switch")
      .setName(USE_CUSTOM_SETTINGS_NAME)
      .setDesc(customSettingsSwitchDesc(!locked))
      .addToggle((t) =>
        t.setValue(!locked).onChange(async (on) => {
          setHighlightMode(this.plugin.settings as unknown as Record<string, unknown>, on);
          await this.plugin.saveSettings();
          this.plugin.paneView()?.requestReload();
          this.display();
        }),
      );
    const wrap = containerEl.createDiv({ cls: "vf-comments-item-rules" });
    wrap.toggleClass("is-defaults", locked);
    const table = wrap.createEl("table", { cls: "vf-comments-item-table" });
    const head = table.createEl("thead").createEl("tr");
    head.createEl("th", { text: "State" });
    head.createEl("th", { text: "Matching words" });
    head.createEl("th", { text: "Heading patterns" });
    const body = table.createEl("tbody");
    // Every row's problems are redrawn together: a word list feeds the
    // placeholders in every row's patterns.
    const problemEls = new Map<ItemState, HTMLElement>();
    const showProblems = () => {
      for (const state of ITEM_STATES) {
        const el = problemEls.get(state);
        if (!el) continue;
        el.empty();
        for (const e of compilePatterns(rows[state].patterns, rows).errors)
          el.createDiv({ text: `Ignored: ${e.pattern} (${e.message})` });
      }
    };
    for (const state of ITEM_STATES) {
      const tr = body.createEl("tr", { cls: `is-${state}` });
      const name = tr.createEl("td", { cls: "vf-comments-item-table-state" });
      const title = name.createDiv({ cls: "vf-comments-item-table-name" });
      title.createSpan({ cls: `vf-comments-item-dot is-${state}`, text: ITEM_STATE_MARK[state] });
      title.appendText(ITEM_STATE_LABEL[state]);
      name.createDiv({ cls: "vf-comments-item-table-meaning", text: ITEM_STATE_MEANING[state] });

      const wordsCell = tr.createEl("td");
      const words = wordsCell.createEl("textarea", { cls: "vf-comments-word-list" });
      words.rows = state === "closed" ? 6 : 2;
      words.spellcheck = false;
      words.setAttribute("aria-label", `${ITEM_STATE_LABEL[state]} words, separated by commas`);
      words.value = rows[state].words.join(", ");
      words.disabled = locked;
      words.addEventListener("input", () => {
        rows[state].words = parseWordList(words.value);
        showProblems();
        void changed();
      });
      const token = wordsCell.createDiv({ cls: "vf-comments-item-table-token" });
      token.appendText("In a pattern: ");
      token.createEl("code", { text: WORDS_TOKEN[state] });

      const patternsCell = tr.createEl("td");
      const patterns = patternsCell.createEl("textarea", { cls: "vf-comments-pattern-list" });
      // One pattern per row, never wrapped, so where one ends is visible.
      patterns.rows = Math.max(2, rows[state].patterns.length + 1);
      patterns.setAttribute("wrap", "off");
      patterns.spellcheck = false;
      patterns.setAttribute(
        "aria-label",
        `${ITEM_STATE_LABEL[state]} heading patterns, one regular expression per line`,
      );
      patterns.value = rows[state].patterns.join("\n");
      patterns.disabled = locked;
      patterns.addEventListener("input", () => {
        rows[state].patterns = patterns.value
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        showProblems();
        void changed();
      });
      problemEls.set(state, patternsCell.createDiv({ cls: "vf-comments-pattern-errors" }));
    }
    showProblems();
    wrap.createDiv({ cls: "vf-comments-item-table-legend", text: ITEM_LEGEND_SHORT });

    const ticked = new Setting(containerEl)
      .setClass("vf-comments-ticked-box")
      .setName(TICKED_BOX_NAME)
      .setDesc(TICKED_BOX_DESC)
      .addToggle((toggle) =>
        toggle.setDisabled(locked).setValue(this.plugin.settings.tickedBoxCloses).onChange(async (value) => {
          this.plugin.settings.tickedBoxCloses = value;
          await changed();
        }),
      );
    const refreshMock = this.tickedBoxExample(ticked.descEl);
    this.tryHeading(containerEl, (refresh) => (refreshTry = () => {
      refresh();
      refreshMock();
    }));
  }

  /**
   * A heading drawn as the pane's outline marks it: its level's size, the
   * state's mark and colour, dimmed when closed. Not a tracked heading: plain.
   */
  private drawHeadingPreview(el: HTMLElement, line: string, state: ItemState | null): void {
    el.empty();
    const text = line.replace(/^\s*#{1,6}\s*/, "").trim();
    if (!text) return;
    const level = Math.min(6, Math.max(1, /^\s*(#{1,6})/.exec(line)?.[1].length ?? 2));
    const h = el.createEl(`h${level}` as keyof HTMLElementTagNameMap, {
      cls: `vf-comments-heading-preview${state ? ` is-item is-${state}-item` : ""}`,
    });
    if (state) h.createSpan({ cls: `vf-comments-item-dot is-${state}`, text: ITEM_MARK[state].solid });
    h.createSpan({ cls: "vf-comments-heading-preview-text", text });
  }

  /**
   * The ticked-box example: a review heading with three boxes under it.
   * Ticking any one closes the heading while the switch is on; with it off,
   * the boxes change nothing. Returns the redraw, for when the rules change.
   */
  private tickedBoxExample(descEl: HTMLElement): () => void {
    const mock = descEl.createDiv({ cls: "vf-comments-ticked-example markdown-rendered" });
    const headingEl = mock.createDiv();
    const line = sampleHeading("review", this.plugin.settings.itemRows);
    const boxes: HTMLInputElement[] = [];
    const redraw = () => {
      const base = explainHeading(line, this.plugin.reviewItemRules()).state;
      const anyTicked = boxes.some((b) => b.checked);
      const state = base && anyTicked && this.plugin.settings.tickedBoxCloses ? "closed" : base;
      this.drawHeadingPreview(headingEl, line, state);
    };
    const list = mock.createEl("ul", { cls: "contains-task-list" });
    for (const label of ["do as recommended", "seen", "any other box"]) {
      const li = list.createEl("li", { cls: "task-list-item" });
      const box = li.createEl("input", { cls: "task-list-item-checkbox", type: "checkbox" });
      box.addEventListener("change", redraw);
      boxes.push(box);
      li.appendText(` ${label}`);
    }
    redraw();
    return redraw;
  }

  /**
   * "Try a heading": a heading typed here is read by the plugin's own rule
   * (`explainHeading`, the step the documents use) against the settings as
   * they stand, saved on every keystroke above. What is typed is not saved.
   */
  private tryHeading(containerEl: HTMLElement, onRefresh: (refresh: () => void) => void): void {
    const setting = new Setting(containerEl)
      .setName("Try a heading")
      .setDesc(TRY_HEADING_DESC);
    setting.settingEl.addClasses(["vf-comments-setting-stacked", "vf-comments-try-heading"]);
    const problems = setting.descEl.createDiv({ cls: "vf-comments-pattern-errors" });
    let input = "";
    let result: HTMLElement | null = null;
    let preview: HTMLElement | null = null;
    const refresh = () => {
      if (!result) return;
      // The same rules object the documents are read with.
      const verdict = explainHeading(input, this.plugin.reviewItemRules());
      if (preview) this.drawHeadingPreview(preview, input, verdict.state);
      problems.empty();
      for (const e of verdict.errors)
        problems.createDiv({ text: `Ignored: ${e.pattern} (${e.message})` });
      const line = describeHeadingVerdict(verdict);
      result.empty();
      result.dataset.state = line.state;
      if (line.label) result.createSpan({ cls: "vf-comments-try-heading-label", text: line.label });
      result.appendText(line.detail);
    };
    let inputEl: HTMLInputElement | null = null;
    setting.addText((text) => {
      inputEl = text.inputEl;
      text.inputEl.spellcheck = false;
      text.inputEl.addClass("vf-comments-try-heading-input");
      text.setPlaceholder("## 2026-11-23 · review").onChange((value) => {
        input = value;
        refresh();
      });
    });
    // The heading as the pane marks it, then why.
    preview = setting.controlEl.createDiv({ cls: "vf-comments-try-heading-preview markdown-rendered" });
    result = setting.controlEl.createDiv({ cls: "vf-comments-try-heading-result" });
    // "Try: open · review · fyi · closed": each drops a sample heading in the box.
    const samples = setting.controlEl.createDiv({ cls: "vf-comments-try-heading-samples" });
    samples.appendText("Try: ");
    ITEM_STATES.forEach((state, i) => {
      if (i > 0) samples.appendText(" · ");
      const link = samples.createEl("a", { text: ITEM_STATE_LABEL[state].toLowerCase(), href: "#" });
      link.addEventListener("click", (e) => {
        e.preventDefault();
        input = sampleHeading(state, this.plugin.settings.itemRows);
        if (inputEl) inputEl.value = input;
        refresh();
      });
    });
    refresh();
    onRefresh(refresh);
  }
}
