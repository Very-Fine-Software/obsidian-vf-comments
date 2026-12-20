import { fencedCodeRanges } from "./src/core/code-spans";
import { type CommentSearchHit, searchComments } from "./src/core/comment-search";
import { DocumentLeafUse, pickDocumentLeaf } from "./src/core/document-leaf";
import { claudeHelperOn, setClaudeHelper } from "./src/obsidian/claude-helper";
import { EditorSelection, type Extension } from "@codemirror/state";
import { EditorView as EditorViewClass, type EditorView } from "@codemirror/view";
import {
  type Editor,
  FileView,
  type WorkspaceLeaf,
  FuzzySuggestModal,
  type ObsidianProtocolData,
  SuggestModal,
  type MarkdownFileInfo,
  MarkdownView,
  Notice,
  Platform,
  Plugin,
  type TAbstractFile,
  TFile,
  TFolder,
  type View,
  normalizePath,
} from "obsidian";

import { type EditTarget, editLastEntry } from "./src/core/entry-edit";
import { LINK_LINE_DISPLAY_WORD, nextLinkLineDisplay } from "./src/core/link-lines";
import {
  computeSelector,
  findAnchor,
  lineAtOffset,
  offsetOfLine,
} from "./src/core/anchor";
import {
  type Edit,
  type MarkerStyle,
  FOOTNOTE_STYLE,
  applyEdits,
  convertEdits,
  definitionInsertion,
  definitionsWithoutReference,
  findDefinitions,
  forkEdits,
  findReferences,
  isInHeading,
  makeDefinition,
  mergeEdits,
  reattachEdits,
  referencesWithoutDefinition,
  relinkEdits,
  removalEdits,
  removalEditsForThreads,
  stripMarkers,
  threadIdsIn,
} from "./src/core/footnotes";
import {
  attachmentsToTrash,
  attachmentsTrashLines,
  deleteAllConfirmBody,
  deleteAllKind,
  planDeleteAll,
} from "./src/core/delete-all";
import {
  type PdfPin,
  type PdfPoint,
  isPdfPath,
  mayEditDocumentText,
  mayReadDocumentText,
  pdfChanged,
} from "./src/core/pdf";
import { type StartedSelection, redoneNewComments, selectionToRestore, undoneNewComments } from "./src/core/discard-new";
import {
  DRAWING_FRONTMATTER_KEY,
  PAIRABLE_ID_LENGTH,
  type Point,
  isDrawingPath,
  isQuoteless,
} from "./src/core/drawing";
import {
  COLOR_STATES,
  type ColorScheme,
  type ColorState,
  chooseScheme,
  editColor,
  resetColor,
  schemeColors,
  toHex,
} from "./src/core/colors";
import { findHeadings, headingIndexAt } from "./src/core/headings";
import { findEditedPassage, firstMarkers } from "./src/core/edited-passage";
import {
  type ReviewItem,
  type ReviewItemRules,
  findReviewItems,
  MATCH_BUDGET_MS,
  itemsWaitingOnOthers,
  agentPatternMatches,
  markSeenByKey,
  seenItemAt,
} from "./src/core/review-items";
import { DOCUMENT_HIGHLIGHTING_HEADING } from "./src/core/settings-text";
import { type ForkOutcome, runFork } from "./src/core/fork";
import { formatDateTime, isThreadId, makeThreadId, type IdOptions } from "./src/core/ids";
import {
  documentPointsAt,
  THREAD_LINK_ACTION,
  type ThreadLinkCandidate,
  threadLinkId,
  threadLinkTarget,
} from "./src/core/thread-link";
import { waitForLinkUpdate } from "./src/core/link-update-wait";
import {
  type ThreadHome,
  type ThreadLinker,
  linksToThread,
  pickThreadFileById,
  repairPlan,
  threadHome,
} from "./src/core/thread-home";
import {
  type Hotkey,
  type HotkeyOutcome,
  SUGGESTED_HOTKEYS,
  effectiveHotkeys,
  formatHotkey,
  planHotkeys,
} from "./src/core/hotkeys";
import {
  type JumpDirection,
  type JumpItem,
  type JumpWalk,
  currentCommentId,
  jumpPlace,
  otherJumpScope,
  jumpTarget,
  walkStops,
} from "./src/core/jump";
import {
  CHIP_WORD,
  type PaneGroup,
  reviewState,
  seenEntry,
  toggleGroup,
} from "./src/core/review-state";
import { soloGroup } from "./src/core/chip-click";
import {
  COMMENT_ATTACHMENTS_FOLDER,
  type PathSettings,
  commentImagePath,
  commentImageStem,
  decodeLinkPath,
  basename,
  dirname,
  encodeLinkPath,
  joinPath,
  relativePath,
  excludedFilesEntry,
  resolveRelative,
  sameExcludedEntry,
  readExcludedFilters,
  isExcludedEntry,
  threadsDirFor,
} from "./src/core/paths";
import {
  type MovePlan,
  type PlanDocument,
  type PlanThread,
  classifyEntryLink,
  findEntryLinks,
  isEmptyOnDisk,
  mayTrashEmptiedFolder,
  moveConfirmBody,
  planCommentMoves,
  rewriteEntryLinks,
} from "./src/core/move-plan";
import {
  type Thread,
  type ThreadEntry,
  appendEntry,
  entryHeadingAuthor,
  parseAuthor,
  parseThread,
  serializeThread,
  setAnchor,
  setDoc,
  setThreadId,
} from "./src/core/thread-file";
import {
  type AnchorRange,
  type MarkState,
  type ThreadMeta,
  anchorHighlightField,
  anchorMarksField,
  markerDecorations,
  passageClicks,
  placeIn,
  placeTracker,
  refreshMarkers,
  setAnchorHighlight,
  setAnchorMarks,
  setDocumentStrip,
  setThreadMeta,
  documentStrip,
  tableCellMarkers,
  threadMetaField,
} from "./src/obsidian/editor-ext";
import {
  type CommentSummary,
  definitionOnlyEdits,
  isWholeDocumentThread,
  statusBarText,
  stripText,
  summarizeComments,
  walkPosition,
  headingQuoteDraft,
  headingRefusalOffer,
  headingTextAt,
  wholeDocumentDefinition,
} from "./src/core/whole-document";
import {
  type BubbleFallback,
  DrawingBridge,
  EXCALIDRAW_VIEW_TYPE,
} from "./src/obsidian/drawing-bridge";
import { PDF_VIEW_TYPE, PdfBridge } from "./src/obsidian/pdf-bridge";
import { askAuthorName } from "./src/obsidian/name-modal";
import {
  COMMAND_NAMES,
  CONTEXT_MENU_COPY_WITHOUT_COMMENTS,
  CONTEXT_MENU_NEW_COMMENT,
  COPIED_WITHOUT_COMMENTS_NOTICE,
} from "./src/core/command-names";
import { stripComments } from "./src/core/strip-comments";
import { clearReadingHighlights, readingViewProcessor } from "./src/obsidian/reading-view";
import {
  layoutAfterItemJump,
  nextPaneLayout,
} from "./src/core/view-settings";
import {
  DRAFT_SAVE_DELAY_MS,
  DRAFT_STORAGE_KEY,
  type Drafts,
  getDraft,
  pruneDrafts,
  putDraft,
  readDrafts,
  writeDrafts,
} from "./src/core/draft-store";
import {
  FOLD_STORAGE_KEY,
  type Folds,
  pruneFolds,
  readFolds,
  renameFolds,
  writeFolds,
} from "./src/core/fold-store";
import { askAgreeNote } from "./src/obsidian/agree-modal";
import { askConfirm } from "./src/obsidian/confirm-modal";
import { MobileOffSettingTab } from "./src/obsidian/mobile-settings";
import { RUN_ON_MOBILE_KEY, runsOnThisDevice } from "./src/core/mobile-gate";
import { findAnswerBox } from "./src/core/answer-box";
import { insertDecisionRecord } from "./src/core/decision-record";
import { landOnTableCell } from "./src/obsidian/table-jump";
import { AgentNoteModal } from "./src/obsidian/agent-note-modal";
import { AgentTestModal } from "./src/obsidian/agent-test-modal";
import {
  type ThreadOwnership,
  isInCommentsFolder,
  notCommentFileText,
  threadFileOwnership,
} from "./src/core/ownership";
import {
  type AgentTestFile,
  type AgentTestResult,
  TEST_COMMENT,
  TEST_DOC_MARKER,
  TEST_DOC_TEXT,
  TEST_PASSAGE,
  agentTestNeedsNote,
  cleanUpSelection,
  gradeAgentTest,
  isAgentTestDocument,
  testDocPath,
  testPrompt,
} from "./src/core/agent-test";
import {
  type AgentNoteState,
  CLAUDE_FILES,
  type ClaudeFile,
  DEFAULT_ITEM_WORDS,
  type ItemWords,
  NOTE_BEGIN,
  NOTE_END,
  agentInstructions,
  agentNoteProblem,
  agentNoteState,
  appendClaudeImport,
  applyAgentNote,
  claudeFileToImportInto,
  rewriteForSettings,
} from "./src/core/agent-note";
import {
  type ThreadCard,
  type ThreadListing,
  type NotCommentFile,
  ThreadPaneView,
  VIEW_TYPE_THREADS,
  commentsByHeading,
} from "./src/obsidian/pane-view";
import {
  DEFAULT_SETTINGS,
  type VfCommentsSettings,
  VfCommentsSettingTab,
  STATE_COLOR_FALLBACKS,
  STATE_COLOR_VARS,
  MARKER_DISPLAY_ORDER,
  compileAgentPattern,
  migrateSettings,
  LOCAL_STORAGE_KEY,
  hasLocalKeys,
  mergeLocalSettings,
  splitLocalSettings,
} from "./src/obsidian/settings";

const HIGHLIGHT_MS = 4000;
/** How long the comment count waits after a change, so a burst of saves is counted once. */
const SUMMARY_DELAY_MS = 400;
/** How long after a comment is made its marker is looked for again. */
const MARKER_CHECK_MS = 1500;
const MARKER_LOST_NOTICE_MS = 12000;
/** Document texts read during one pass over the vault, by path (null: unreadable). */
type VaultTexts = Map<string, string | null>;

/** How long a rename follow waits for Obsidian's own link updates before checking the links itself. */
const RENAME_LINK_SETTLE_MS = 1000;

/** File extensions for the image types a clipboard or a drop can carry. */
const IMAGE_EXTENSION_BY_TYPE: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

/**
 * Obsidian exposes the CodeMirror 6 view as the undocumented `cm` property of an
 * Editor. This is the one place the plugin relies on it (to dispatch effects).
 */
/** Space kept above an open item's heading when a jump scrolls to it. */
const ITEM_JUMP_TOP_MARGIN_PX = 48;

/** The offset where the line holding `offset` ends. */
function lineEndAt(text: string, offset: number): number {
  const nl = text.indexOf("\n", offset);
  return nl === -1 ? text.length : nl;
}

/** An open item's id in a walk: where its heading starts. */
function jumpItemId(item: ReviewItem): string {
  return `item:${item.heading.from}`;
}

function editorViewOf(editor: Editor): EditorView | null {
  return (editor as unknown as { cm?: EditorView }).cm ?? null;
}

/** Obsidian's internal hotkey manager (no public API), as this plugin uses it. */
interface HotkeyInternals {
  manager: {
    customKeys: Record<string, Hotkey[] | undefined>;
    defaultKeys: Record<string, Hotkey[] | undefined>;
    setHotkeys: (id: string, keys: Hotkey[]) => void;
    save: () => Promise<void>;
    bake?: () => void;
  };
  commands: Record<string, { name?: string }>;
}

/** How long after the last settings change the instructions file is rewritten. */
const AGENT_REWRITE_DELAY_MS = 1500;

export default class VfCommentsPlugin extends Plugin {
  settings: VfCommentsSettings = { ...DEFAULT_SETTINGS };
  /** The latest grading of the running "Test with your agent", for the pane; null when none runs. */
  private agentTestResult: AgentTestResult | null = null;
  /** Every comment file of the test document the last grading saw, so Clean up finds a stray one too. */
  private agentTestFiles: string[] = [];
  private agentTestTimer: number | null = null;
  /** Called after every save of the settings (the settings tab's live status lines). */
  private readonly settingsListeners = new Set<() => void>();
  /** The one door to the Excalidraw plugin; inert when that plugin is absent. */
  /** The comment the jump commands last went to, and where they left the cursor (null on a drawing). */
  private lastJump: { docPath: string; id: string; cursor: number | null } | null =
    null;
  private readonly drawings = new DrawingBridge(this.app, {
    onBubbleClick: (docPath, id) => void this.openThreadOn(docPath, id),
    onBubbleSelect: (docPath, id) => {
      const pane = this.paneView();
      if (pane?.documentPath === docPath) pane.flashCard(id);
    },
    onBubblesChange: (docPath) => {
      const pane = this.paneView();
      if (pane?.documentPath === docPath) pane.requestReload();
    },
    leafUsedAt: (leaf) => this.documentLeafUse.usedAtOf(leaf),
  });

  /** The one door to Obsidian's PDF viewer; draws nothing when its internals are missing. */
  private readonly pdfs = new PdfBridge(this.app, {
    pinsFor: (docPath) => this.pdfPinsFor(docPath),
    onBubbleClick: (docPath, id) => {
      const pane = this.paneView();
      if (pane?.documentPath === docPath) pane.flashCard(id);
      void this.openThreadOn(docPath, id);
    },
    onReady: (docPath) => {
      const pane = this.paneView();
      if (pane?.documentPath === docPath) pane.requestReload();
    },
    leafUsedAt: (leaf) => this.documentLeafUse.usedAtOf(leaf),
  });

  /**
   * The pane's folded outline headings, by document path; kept in local
   * storage (per vault on this device) so they survive a restart.
   */
  folds: Folds = new Map();

  /**
   * Unsent text in the pane's boxes, kept in local storage (per vault on this
   * device) so a reload does not lose it (src/core/draft-store.ts).
   */
  drafts: Drafts = new Map();
  /**
   * The selection each comment started this session was made on, by thread
   * id, so Cancel before its first entry can put it back. Not saved: a thread
   * from an earlier session gets its passage selected instead.
   */
  private startedSelections = new Map<string, StartedSelection>();
  private draftSaveTimer: number | null = null;
  /** The rename follows still to run, in the order Obsidian reported them. */
  private renameFollows: Promise<void> = Promise.resolve();

  /** False on a phone or tablet where the plugin is off: only its settings tab was registered. */
  private loadedInFull = false;
  /** Everything the plugin draws in a document, built once in `onload`. */
  private documentExtensions: Extension[] = [];
  /** The array registered with Obsidian: `documentExtensions`, or empty while documents show plain. */
  private readonly registeredDocumentExtensions: Extension[] = [];

  async onload(): Promise<void> {
    // On a phone or tablet the plugin is off until turned on for that device:
    // only the settings tab that says so (and holds the switch) is
    // registered. Checked before anything that could throw.
    let mobileOff: boolean;
    try {
      mobileOff = !runsOnThisDevice(Platform.isMobile, this.app.loadLocalStorage(RUN_ON_MOBILE_KEY) as unknown);
    } catch {
      mobileOff = Platform.isMobile;
    }
    if (mobileOff) {
      this.addSettingTab(new MobileOffSettingTab(this.app, this));
      return;
    }
    this.loadedInFull = true;
    await this.loadSettings();
    // A settings change that changes the agent instructions rewrites the
    // block already in the instructions file (never on load: see
    // scheduleAgentNoteRewrite).
    this.lastAgentBlock = this.agentNoteBlock();
    this.onSettingsSaved(() => this.scheduleAgentNoteRewrite());
    this.folds = readFolds(this.app.loadLocalStorage(FOLD_STORAGE_KEY) as unknown);
    this.drafts = readDrafts(this.app.loadLocalStorage(DRAFT_STORAGE_KEY) as unknown, Date.now());
    // A reload (Cmd-R) or a closing window: whatever was typed in the last
    // second goes to storage now rather than after the save delay.
    this.registerDomEvent(window, "beforeunload", () => this.flushDrafts());
    this.trackWindows();
    this.applyColors();
    this.addSettingTab(new VfCommentsSettingTab(this.app, this));
    this.registerView(
      VIEW_TYPE_THREADS,
      (leaf) => new ThreadPaneView(leaf, this),
    );
    // Links in a comment show the page preview like any other view's
    // (Settings → Page preview lists it as VF Comments).
    this.registerHoverLinkSource(VIEW_TYPE_THREADS, { display: "VF Comments", defaultMod: true });

    // What the plugin draws in a document. Held in one array Obsidian keeps by
    // reference, so "Show comments in documents" empties or refills it and
    // reconfigures every editor (`setShowInDocuments`). The place tracker
    // stays registered on its own: the pane follows the cursor either way.
    this.documentExtensions = [
      markerDecorations({
        getMarkerDisplay: () => this.settings.markerDisplay,
        getLinkLineDisplay: () => this.settings.linkLineDisplay,
        getHideResolved: () => this.hidesResolved(),
        onMarkerClick: (id) => void this.openThread(id),
      }),
      threadMetaField,
      anchorMarksField,
      anchorHighlightField,
      passageClicks((id) => void this.openThread(id)),
      tableCellMarkers({
        getMarkerDisplay: () => this.settings.markerDisplay,
        getLinkLineDisplay: () => this.settings.linkLineDisplay,
        getHideResolved: () => this.hidesResolved(),
        onMarkerClick: (id) => void this.openThread(id),
      }),
      documentStrip(() => void this.activatePane()),
    ];
    if (this.settings.showInDocuments)
      this.registeredDocumentExtensions.push(...this.documentExtensions);
    this.registerEditorExtension(this.registeredDocumentExtensions);
    this.registerMarkdownPostProcessor(
      readingViewProcessor({
        enabled: () => this.settings.showInDocuments,
        getMarkerDisplay: () => this.settings.markerDisplay,
        getHideResolved: () => this.hidesResolved(),
        getHighlight: () => this.settings.highlightAnchors,
        threadInfo: (path, id) => this.readingInfo.get(path)?.get(id) ?? null,
        onMarkerClick: (path, id) => void this.openThreadOn(path, id),
      }),
    );
    this.registerEditorExtension(
      placeTracker((place, view) => {
        // With the document in two tabs, only the tab the reader is on moves the pane's place.
        const chosen = this.markdownViewOf(place.path);
        if (chosen && editorViewOf(chosen.editor) !== view) return;
        const pane = this.paneView();
        if (pane?.documentPath === place.path) pane.setPlace(place.path, place.offset, place.head);
      }),
    );

    this.addRibbonIcon(
      "message-square",
      "Open comments pane",
      () => void this.activatePane(),
    );

    this.addCommand({
      id: "open-pane",
      name: COMMAND_NAMES["open-pane"],
      callback: () => void this.activatePane(),
    });
    this.addCommand({
      id: "comment-on-selection",
      name: COMMAND_NAMES["comment-on-selection"],
      // No default key (Obsidian asks plugins not to ship them); the settings
      // button "Assign suggested hotkeys" binds Mod-Shift-M when it is free.
      editorCallback: (editor, ctx) =>
        void this.commentOnSelection(editor, ctx),
    });
    this.addCommand({
      id: "comment-on-document",
      name: COMMAND_NAMES["comment-on-document"],
      callback: () => void this.commentOnDocument(null),
    });
    this.addCommand({
      id: "copy-without-comments",
      name: COMMAND_NAMES["copy-without-comments"],
      callback: () => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (view) void this.copyWithoutComments(view.editor, null);
        else {
          const path = this.documentInFocus();
          if (path) void this.copyWithoutComments(null, path);
          else new Notice("VF Comments: open a document first.");
        }
      },
    });
    this.addCommand({
      id: "move-comment-files",
      name: COMMAND_NAMES["move-comment-files"],
      callback: () => {
        const path = this.documentInFocus();
        if (path) void this.moveCommentFiles(path);
        else new Notice("VF Comments: open a document first.");
      },
    });
    this.addCommand({
      id: "move-all-comment-files",
      name: COMMAND_NAMES["move-all-comment-files"],
      callback: () => void this.moveCommentFiles(null),
    });
    this.addCommand({
      id: "test-agent-instructions",
      name: COMMAND_NAMES["test-agent-instructions"],
      callback: () => void this.startAgentTest(),
    });
    this.addCommand({
      id: "delete-all-comments",
      name: COMMAND_NAMES["delete-all-comments"],
      callback: () => void this.deleteAllComments(null),
    });
    this.addCommand({
      id: "place-comment-bubble",
      name: COMMAND_NAMES["place-comment-bubble"],
      callback: () => void this.placeCommentBubble(null, null),
    });
    this.addCommand({
      id: "place-pdf-comment-bubble",
      name: COMMAND_NAMES["place-pdf-comment-bubble"],
      callback: () => {
        // The PDF in view, or last in view when the pane has focus.
        const path = this.documentInFocus();
        if (path && this.isPdf(path)) void this.placeCommentBubble(null, path);
        else new Notice("VF Comments: open a PDF first; this pins a comment to one of its pages.");
      },
    });
    // The instant drop stays for a hotkey: the keyboard way to the same gesture.
    this.addCommand({
      id: "drop-comment-bubble",
      name: COMMAND_NAMES["drop-comment-bubble"],
      callback: () => void this.commentOnDrawing(true, "pointer"),
    });
    this.addCommand({
      id: "agree-with-recommendation",
      name: COMMAND_NAMES["agree-with-recommendation"],
      editorCallback: (editor, ctx) =>
        void this.agreeWithRecommendation(editor, ctx),
    });
    this.addCommand({
      id: "mark-item-seen",
      name: COMMAND_NAMES["mark-item-seen"],
      editorCallback: (editor, ctx) => void this.markItemSeenAtCursor(editor, ctx),
    });
    this.addCommand({
      id: "insert-decision-record",
      name: COMMAND_NAMES["insert-decision-record"],
      editorCallback: (editor, ctx) => this.insertDecisionRecord(editor, ctx),
    });
    this.addCommand({
      id: "post-entry",
      name: COMMAND_NAMES["post-entry"],
      // No default hotkey: Mod-Enter is the compose box's own key, so a
      // binding here is only for someone who wants a different one.
      checkCallback: (checking) => {
        const active = activeDocument.activeElement;
        const inPane =
          !!active?.instanceOf(HTMLTextAreaElement) &&
          !!active.dataset.threadId &&
          !!active.closest(".vf-comments-pane");
        if (!inPane) return false;
        if (!checking) void this.paneView()?.postFocusedDraft();
        return true;
      },
    });
    this.addCommand({
      id: "mark-seen",
      name: COMMAND_NAMES["mark-seen"],
      // Mod-Shift-Enter is the suggested key for this (D4; Mod-Enter is
      // Obsidian's own "Open link in new tab"). While a box in the pane has
      // the keyboard the command stands aside (false), so a reader typing a
      // reply never marks the comment seen by accident. Obsidian still eats a
      // bound key whose command stands aside, so there the key does nothing;
      // Mod-Enter, the box's own key, posts.
      checkCallback: (checking) => {
        if (this.paneTextBoxFocused()) return false;
        if (!checking) void this.markCurrentSeen();
        return true;
      },
    });
    this.addCommand({
      id: "re-anchor-to-selection",
      name: COMMAND_NAMES["re-anchor-to-selection"],
      editorCallback: (editor, ctx) => {
        const docPath = ctx.file?.path ?? null;
        if (docPath && this.refuseOnDrawing(docPath)) return;
        const cards = this.paneView()?.cardsFor(docPath) ?? [];
        if (!docPath || cards.length === 0) {
          new Notice(
            "VF Comments: open the pane on a document with comments first.",
          );
          return;
        }
        new ThreadPicker(
          this.app,
          cards,
          (card) => void this.reanchorToSelection(card, docPath, editor),
        ).open();
      },
    });
    this.addCommand({
      id: "cycle-marker-display",
      name: COMMAND_NAMES["cycle-marker-display"],
      callback: () => {
        const i = MARKER_DISPLAY_ORDER.indexOf(this.settings.markerDisplay);
        this.settings.markerDisplay =
          MARKER_DISPLAY_ORDER[(i + 1) % MARKER_DISPLAY_ORDER.length];
        void this.saveSettings();
        this.refreshEditors();
        new Notice(
          `VF Comments: markers shown as ${this.settings.markerDisplay}`,
        );
      },
    });
    this.addCommand({
      id: "search-comments",
      name: COMMAND_NAMES["search-comments"],
      callback: () => this.searchComments(),
    });
    this.addCommand({
      id: "toggle-definitions",
      name: COMMAND_NAMES["toggle-definitions"],
      callback: () => {
        this.settings.linkLineDisplay = nextLinkLineDisplay(this.settings.linkLineDisplay);
        void this.saveSettings();
        this.refreshEditors();
        new Notice(`VF Comments: comment footnotes ${LINK_LINE_DISPLAY_WORD[this.settings.linkLineDisplay]}`);
      },
    });
    this.addCommand({
      id: "convert-markers-to-footnotes",
      name: COMMAND_NAMES["convert-markers-to-footnotes"],
      callback: () => void this.convertMarkers(FOOTNOTE_STYLE),
    });
    this.addCommand({
      id: "toggle-in-documents",
      name: COMMAND_NAMES["toggle-in-documents"],
      callback: () => {
        const show = !this.settings.showInDocuments;
        void this.setShowInDocuments(show);
        new Notice(
          show
            ? "VF Comments: comments shown in documents"
            : "VF Comments: documents shown as without the plugin",
        );
      },
    });
    this.addCommand({
      id: "toggle-anchor-highlights",
      name: COMMAND_NAMES["toggle-anchor-highlights"],
      callback: () => void this.toggleAnchorHighlights(),
    });
    this.addCommand({
      id: "cycle-pane-layout",
      name: COMMAND_NAMES["cycle-pane-layout"],
      callback: () => void this.cyclePaneLayout(),
    });
    this.addCommand({
      id: "toggle-resolved",
      name: COMMAND_NAMES["toggle-resolved"],
      callback: () => void this.togglePaneGroup("resolved"),
    });
    this.addCommand({
      id: "collapse-all-threads",
      name: COMMAND_NAMES["collapse-all-threads"],
      callback: () => this.paneView()?.setAllCollapsed(true),
    });
    this.addCommand({
      id: "expand-all-threads",
      name: COMMAND_NAMES["expand-all-threads"],
      callback: () => this.paneView()?.setAllCollapsed(false),
    });

    this.addCommand({
      id: "cycle-reply-box-size",
      name: COMMAND_NAMES["cycle-reply-box-size"],
      callback: () => {
        if (!this.paneView()?.cycleReplySize())
          new Notice("VF Comments: click into a reply box in the comments pane first.");
      },
    });

    // The Needs you pair follows the saved scope, as the pane's arrow does.
    this.addCommand({
      id: "jump-next-needs-you",
      name: COMMAND_NAMES["jump-next-needs-you"],
      callback: () => void this.jump(this.settings.jumpButton, "next"),
    });

    this.addCommand({
      id: "jump-previous-needs-you",
      name: COMMAND_NAMES["jump-previous-needs-you"],
      callback: () => void this.jump(this.settings.jumpButton, "previous"),
    });

    this.addCommand({
      id: "toggle-needs-attention-scope",
      name: COMMAND_NAMES["toggle-needs-attention-scope"],
      callback: () => void this.toggleNeedsAttentionScope(),
    });

    this.addCommand({
      id: "jump-to-reply",
      name: COMMAND_NAMES["jump-to-reply"],
      callback: async () => {
        const pane = this.paneView();
        if (!pane || !(await pane.backToReply()))
          new Notice("VF Comments: you are not writing a reply in the comments pane.");
      },
    });

    // The active document's comment count, with the pane open or not; a
    // click opens the pane. The strip at the top of a document is fed by the
    // same count (`showSummary`).
    this.statusBarEl = this.addStatusBarItem();
    this.statusBarEl.addClass("vf-comments-status", "mod-clickable");
    this.statusBarEl.setAttribute("aria-label", "Open the comments pane");
    this.statusBarEl.hide();
    this.registerDomEvent(this.statusBarEl, "click", () => void this.activatePane());
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => this.scheduleSummary()),
    );
    this.registerEvent(this.app.workspace.on("file-open", () => this.scheduleSummary()));
    const onChange = (path: string) => {
      const active = this.documentInFocus();
      if (path === active || isThreadId(basename(path).replace(/\.md$/i, "")))
        this.scheduleSummary();
    };
    this.registerEvent(this.app.vault.on("modify", (f) => onChange(f.path)));
    this.registerEvent(this.app.vault.on("create", (f) => onChange(f.path)));
    this.registerEvent(this.app.vault.on("delete", (f) => onChange(f.path)));
    // "Test with your agent": grade again whenever the test document or a
    // comment file changes while a test runs.
    const onTestChange = (path: string) => {
      const test = this.settings.agentTest;
      if (!test) return;
      if (path === test.doc || isThreadId(basename(path).replace(/\.md$/i, "")))
        this.scheduleAgentTestGrade();
    };
    for (const name of ["modify", "create", "delete"] as const)
      this.registerEvent(this.app.vault.on(name as "modify", (f) => onTestChange(f.path)));
    this.registerEvent(
      this.app.vault.on("rename", (f, old) => {
        onTestChange(f.path);
        onTestChange(old);
      }),
    );
    // A new comment file's frontmatter is indexed a moment after it is created.
    this.registerEvent(this.app.metadataCache.on("changed", (f) => onTestChange(f.path)));
    this.app.workspace.onLayoutReady(() => {
      if (this.settings.agentTest) this.scheduleAgentTestGrade();
    });
    this.registerEvent(
      this.app.vault.on("rename", (f, old) => {
        onChange(f.path);
        onChange(old);
      }),
    );
    this.app.workspace.onLayoutReady(() => this.scheduleSummary());
    this.app.workspace.onLayoutReady(() => void this.offerToHideCommentFiles());
    this.registerObsidianProtocolHandler(THREAD_LINK_ACTION, (params) => this.openThreadLink(params));

    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor, view) => {
        if (editor.getSelection())
          menu.addItem((item) =>
            item
              .setTitle(CONTEXT_MENU_NEW_COMMENT)
              .setIcon("message-square")
              .onClick(() => void this.commentOnSelection(editor, view)),
          );
        menu.addItem((item) =>
          item
            .setTitle(CONTEXT_MENU_COPY_WITHOUT_COMMENTS)
            .setIcon("clipboard-copy")
            .onClick(() => void this.copyWithoutComments(editor, null)),
        );
      }),
    );

    // Bubbles: listen on every drawing that is open, now and as the workspace changes.
    const watchDrawings = () => {
      this.drawings.watch();
      this.pdfs.watch();
    };
    this.registerEvent(this.app.workspace.on("layout-change", watchDrawings));
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        if (leaf && this.documentPathOf(leaf.view)) {
          this.documentLeafUse.markUsed(leaf);
          this.reportPlaceOf(leaf);
        }
        this.drawings.leafActivated(leaf);
        this.pdfs.leafActivated(leaf);
        watchDrawings();
      }),
    );
    this.app.workspace.onLayoutReady(watchDrawings);
    this.registerEvent(this.app.workspace.on("file-open", watchDrawings));
    // Folds follow a renamed document (or folder), and go with a deleted one.
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (renameFolds(this.folds, oldPath, file.path)) this.saveFolds();
      }),
    );
    this.app.workspace.onLayoutReady(() => {
      const exists = (path: string) =>
        this.app.vault.getAbstractFileByPath(path) !== null;
      if (pruneFolds(this.folds, exists)) this.saveFolds();
      // A draft whose comment was deleted goes too. Comments are found by id
      // (the comment file's name), so a moved document keeps its drafts.
      const ids = new Set(this.app.vault.getMarkdownFiles().map((f) => f.basename));
      if (pruneDrafts(this.drafts, (id) => ids.has(id))) this.flushDrafts();
    });
    // A drawing's comments point at it by path alone, so a rename is followed
    // at once; so are a Markdown document's, whose doc: tells a move from a copy.
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        // One at a time: a folder renamed in Obsidian reports each file in
        // it, and each follow may move comment files the next one reads.
        this.renameFollows = this.renameFollows.then(() =>
          this.followDrawingRename(file, oldPath).catch((err) => {
            console.error(`VF Comments: following the move of ${oldPath} failed`, err);
            new Notice(
              `VF Comments: could not follow the move of ${oldPath} to ${file.path}. Repair comment links (the pane's … menu) puts its comments right.`,
              15000,
            );
          }),
        );
      }),
    );
  }

  /**
   * Obsidian calls this when data.json changed on disk (a sync, a git pull,
   * a script that edits it). Without it the settings held in memory are written back
   * over the new file on the next save (a pane toggle is enough), undoing the
   * change. Read the file again and redraw what depends on it.
   */
  async onExternalSettingsChange(): Promise<void> {
    await this.loadSettings();
    for (const listener of this.settingsListeners) listener();
    this.refreshEditors();
    this.paneView()?.requestReload();
  }

  async loadSettings(): Promise<void> {
    const raw =
      ((await this.loadData()) as Record<string, unknown> | null) ?? {};
    this.newVault = Object.keys(raw).length === 0;
    const before = JSON.stringify(raw);
    const migrated = migrateSettings(raw);
    // The view toggles live in local storage. A data.json written before 0.3.4
    // still carries them; those values seed local storage once and are then
    // dropped from the file by the save below.
    const stored = this.app.loadLocalStorage(LOCAL_STORAGE_KEY) as unknown;
    this.settings = mergeLocalSettings(
      { ...DEFAULT_SETTINGS, ...migrated },
      stored,
    );
    if (
      JSON.stringify(migrated) !== before ||
      hasLocalKeys(raw) ||
      stored === null
    )
      await this.saveSettings();
  }

  /** Write the drafts about a second after the last change (src/core/draft-store.ts). */
  scheduleDraftSave(): void {
    if (this.draftSaveTimer !== null) window.clearTimeout(this.draftSaveTimer);
    this.draftSaveTimer = window.setTimeout(() => this.flushDrafts(), DRAFT_SAVE_DELAY_MS);
  }

  /** Write the drafts now: on blur, on post, on reload and on unload. */
  flushDrafts(): void {
    if (this.draftSaveTimer !== null) {
      window.clearTimeout(this.draftSaveTimer);
      this.draftSaveTimer = null;
    }
    this.app.saveLocalStorage(DRAFT_STORAGE_KEY, writeDrafts(this.drafts));
  }

  /** Store the folds; documents with nothing folded are left out. */
  saveFolds(): void {
    this.app.saveLocalStorage(FOLD_STORAGE_KEY, writeFolds(this.folds));
  }

  async saveSettings(): Promise<void> {
    this.followExcludedEntry();
    const { shared, local } = splitLocalSettings(this.settings);
    await this.saveData(shared);
    this.app.saveLocalStorage(LOCAL_STORAGE_KEY, local);
    for (const listener of this.settingsListeners) listener();
  }

  /** Run `listener` after each save of the settings; returns the call that stops it. */
  onSettingsSaved(listener: () => void): () => void {
    this.settingsListeners.add(listener);
    return () => this.settingsListeners.delete(listener);
  }

  /**
   * How new markers and definition lines are written: always footnotes
   * (format 1). Reference-link markers from the 2026-11 trial are still read.
   */
  markerStyle(): MarkerStyle {
    return FOOTNOTE_STYLE;
  }

  pathSettings(): PathSettings {
    return {
      threadsFolder: this.settings.threadsFolder,
      threadsHome: this.settings.threadsHome,
      rootFolder: this.settings.rootFolder,
    };
  }

  /** Set each state's colour variable from the scheme in use; an unset colour leaves the stylesheet's fallback. */
  applyColors(): void {
    const colors = schemeColors(
      this.settings.colorScheme,
      this.settings.customColors,
    );
    for (const doc of this.windowDocuments) {
      for (const state of COLOR_STATES) {
        const value = colors[state];
        if (value) doc.body.style.setProperty(STATE_COLOR_VARS[state], value);
        else doc.body.style.removeProperty(STATE_COLOR_VARS[state]);
      }
    }
  }

  /**
   * The documents of every open Obsidian window: the main one and each
   * popout, kept by "window-open" and "window-close". The colour variables
   * sit on each one's body, since a popout window has a body of its own.
   */
  private windowDocuments = new Set<Document>();

  private trackWindows(): void {
    // The main window's, and those of popouts already open (after a reload,
    // when no "window-open" comes for them).
    this.windowDocuments.add(this.app.workspace.containerEl.doc);
    this.app.workspace.iterateAllLeaves((leaf) => this.windowDocuments.add(leaf.view.containerEl.doc));
    this.registerEvent(
      this.app.workspace.on("window-open", (_win, win) => {
        this.windowDocuments.add(win.document);
        this.applyColors();
      }),
    );
    this.registerEvent(
      this.app.workspace.on("window-close", (_win, win) => {
        this.windowDocuments.delete(win.document);
      }),
    );
  }

  /** The colour a state is drawn in now, as "#rrggbb", for a colour picker. */
  effectiveColorHex(state: ColorState): string {
    const probe = activeDocument.body.createSpan();
    probe.style.color = `var(${STATE_COLOR_VARS[state]}, ${STATE_COLOR_FALLBACKS[state]})`;
    const computed = getComputedStyle(probe).color;
    probe.remove();
    return toHex(computed) ?? "#888888";
  }

  /**
   * "Search comments": a box that finds comments by their words, reading the
   * comment files itself, so it works when they are hidden from Obsidian's
   * search (Excluded files). Choosing one opens its document and its card.
   */
  searchComments(): void {
    new CommentSearchModal(this.app, () => this.allThreads(), (hit) => void this.openCommentFromSearch(hit)).open();
  }

  /** Every comment file in the vault, parsed; unreadable ones are skipped. */
  private async allThreads(): Promise<Thread[]> {
    const out: Thread[] = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!isThreadId(file.basename)) continue;
      const thread = parseThread(await this.app.vault.cachedRead(file));
      if (thread) out.push(thread);
    }
    return out;
  }

  /**
   * The comment link, `obsidian://vf-comments?vault=<vault>&thread=<id>`:
   * open the document the comment is on, with its card focused. Any page can
   * fire the link, so it only navigates, and the id is matched against the
   * names of the vault's comment files, never used as a path. A link that
   * starts Obsidian waits for the workspace to be ready.
   */
  private openThreadLink(params: ObsidianProtocolData): void {
    const id = threadLinkId(params);
    if (!id) {
      new Notice("VF Comments: this link does not name a comment.");
      return;
    }
    this.app.workspace.onLayoutReady(() => void this.goToThreadLink(id));
  }

  private async goToThreadLink(id: string): Promise<void> {
    const candidates: ThreadLinkCandidate[] = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (file.basename !== id) continue;
      const thread = parseThread(await this.app.vault.cachedRead(file));
      if (!thread) continue;
      const doc = this.app.vault.getAbstractFileByPath(thread.doc);
      const docExists = doc instanceof TFile;
      const docText = doc instanceof TFile && doc.extension === "md" ? await this.app.vault.cachedRead(doc) : "";
      const docPointsAt =
        doc instanceof TFile &&
        documentPointsAt(doc.extension, thread.anchor.exact, () => threadIdsIn(docText), id);
      candidates.push({ threadPath: file.path, doc: thread.doc, docExists, docPointsAt });
    }
    const target = threadLinkTarget(candidates);
    switch (target.kind) {
      case "none":
        new Notice(`VF Comments: there is no comment ${id} in this vault.`);
        return;
      case "one":
      case "file":
        await this.goToThreadLinkCandidate(id, target.candidate);
        return;
      case "several":
        new ThreadLinkPicker(this.app, target.candidates, (c) => void this.goToThreadLinkCandidate(id, c)).open();
        return;
    }
  }

  /**
   * Go to one comment file a link named: its document scrolled to the passage,
   * with the card focused;
   * the pane's orphaned files, opened at it, when the document no longer
   * points at it; the comment file itself when the document is gone.
   */
  private async goToThreadLinkCandidate(id: string, candidate: ThreadLinkCandidate): Promise<void> {
    if (!candidate.docExists) {
      const file = this.app.vault.getAbstractFileByPath(candidate.threadPath);
      if (file instanceof TFile) await this.app.workspace.getLeaf(false).openFile(file);
      new Notice(`VF Comments: the document comment ${id} is on, ${candidate.doc}, is not in this vault; this is the comment file.`);
      return;
    }
    if (!(await this.revealDocument(candidate.doc))) return;
    const pane = await this.activatePane();
    await pane.ensureLoaded(candidate.doc);
    if (candidate.docPointsAt) {
      // Scroll the document to the passage (or the bubble), as a card click
      // does, then put the keyboard in the card.
      const card = pane.cardsFor(candidate.doc).find((c) => c.thread.id === id);
      if (card) await this.revealAnchor(card, candidate.doc);
      pane.focusThread(id);
      return;
    }
    pane.revealOrphan(id);
    new Notice(`VF Comments: comment ${id} is orphaned: ${candidate.doc} no longer points at it. It is under "Orphaned comment files" in the pane.`);
  }

  /**
   * Bring a document forward in whichever window it is open in (a popout
   * included), or open it in the main area; false when it is not in the vault.
   */
  private async revealDocument(path: string): Promise<boolean> {
    // With the document in two tabs, the one in use (see documentLeafFor).
    const open = this.documentLeafFor(path, DOCUMENT_VIEW_TYPES);
    if (open) {
      await this.revealDocumentLeaf(open);
      return true;
    }
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) return false;
    await this.app.workspace.getLeaf(false).openFile(file);
    return true;
  }

  private async openCommentFromSearch(hit: CommentSearchHit): Promise<void> {
    // In whichever window the document is open, a drawing or a PDF included,
    // as the comment link does.
    if (!(await this.revealDocument(hit.doc))) {
      new Notice(`VF Comments: cannot open ${hit.doc}`);
      return;
    }
    const pane = await this.activatePane();
    await pane.setDocument(hit.doc);
    pane.focusThread(hit.id);
  }

  chooseColorScheme(scheme: ColorScheme): void {
    const out = chooseScheme(
      { scheme: this.settings.colorScheme, custom: this.settings.customColors },
      scheme,
    );
    this.settings.colorScheme = out.scheme;
    this.settings.customColors = out.custom;
  }

  editColor(state: ColorState, value: string): void {
    const out = editColor(
      { scheme: this.settings.colorScheme, custom: this.settings.customColors },
      state,
      value,
    );
    this.settings.colorScheme = out.scheme;
    this.settings.customColors = out.custom;
  }

  resetColor(state: ColorState): void {
    const out = resetColor(
      { scheme: this.settings.colorScheme, custom: this.settings.customColors },
      state,
    );
    this.settings.colorScheme = out.scheme;
    this.settings.customColors = out.custom;
  }

  onunload(): void {
    // Off on this phone or tablet: nothing was loaded, and the drafts in
    // storage must not be overwritten with none.
    if (!this.loadedInFull) return;
    if (this.agentRewriteTimer !== null) window.clearTimeout(this.agentRewriteTimer);
    clearReadingHighlights();
    this.flushDrafts();
    this.drawings.unwatch();
    this.pdfs.unwatch();
    for (const doc of this.windowDocuments)
      for (const name of Object.values(STATE_COLOR_VARS)) doc.body.style.removeProperty(name);
  }

  /** The agent instructions as the current settings would write them, markers included. */
  agentNoteBlock(): string {
    return agentInstructions(
      this.pathSettings(),
      this.settings.agentWhenDone,
      { date: this.settings.idDate, words: this.settings.idWords },
      this.itemWords(),
      this.settings.highlightHeadings,
    );
  }

  showAgentNote(): void {
    new AgentNoteModal(this.app, this).open();
  }

  /**
   * "Copy without comments": the editor's selection, else its whole document,
   * or with no editor the whole document at `path` (an open editor's text when
   * it is open, else the saved file), onto the clipboard
   * with the comment markers and thread definition lines taken out.
   */
  async copyWithoutComments(editor: Editor | null, path: string | null): Promise<void> {
    let text: string | null;
    if (editor) {
      const doc = editor.getValue();
      const selected = editor.somethingSelected();
      text = selected
        ? stripComments(
            doc,
            editor.posToOffset(editor.getCursor("from")),
            editor.posToOffset(editor.getCursor("to")),
          )
        : stripComments(doc);
    } else {
      // An open editor's text over the saved file: it may hold unsaved typing.
      const open = path ? this.markdownViewOf(path) : null;
      const raw = open ? open.editor.getValue() : path ? await this.vaultFileText(path) : null;
      text = raw === null ? null : stripComments(raw);
    }
    if (text === null) {
      new Notice("VF Comments: open a document first.");
      return;
    }
    await navigator.clipboard.writeText(text);
    new Notice(COPIED_WITHOUT_COMMENTS_NOTICE);
  }

  /** A vault file's text, or null when there is no such file (or it is a folder). */
  private async vaultFileText(path: string): Promise<string | null> {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
    return file instanceof TFile ? await this.app.vault.read(file) : null;
  }

  /** Why the instructions file was not changed, and what to do about it. */
  private agentNoteRefused(name: string, problem: string, cause: string): void {
    new Notice(
      `VF Comments: ${cause}${name} was not changed: ${problem}. Keep one ${NOTE_BEGIN} line and one ${NOTE_END} line after it around the instructions (or remove both), then write again.`,
      15000,
    );
  }

  /**
   * Write the instructions into the instructions file at the vault root,
   * replacing only the block between the markers (or appending it, or
   * creating the file). Nothing else in the file changes.
   */
  async writeAgentNote(): Promise<void> {
    const name = this.settings.agentNoteFile;
    const block = this.agentNoteBlock();
    const path = normalizePath(name);
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) {
      // The markers are checked on the text being rewritten: when they are
      // not one pair of whole lines, which lines are the plugin's is not
      // certain, so nothing is written.
      let problem: string | null = null;
      await this.app.vault.process(file, (current) => {
        problem = agentNoteProblem(current);
        return problem ? current : applyAgentNote(current, block);
      });
      if (problem) {
        this.agentNoteRefused(name, problem, "");
        return;
      }
      new Notice(`VF Comments: ${name} updated.`);
    } else if (file) {
      new Notice(`VF Comments: ${name} is a folder; nothing written.`);
    } else {
      await this.ensureFolder(dirname(path));
      await this.app.vault.create(path, applyAgentNote("", block));
      new Notice(`VF Comments: ${name} created.`);
    }
  }

  /** The agent instructions the settings gave at the last save, to tell when a save changes them. */
  private lastAgentBlock = "";
  /** The instructions as they were before the first of a run of quick changes (typing in a folder box). */
  private agentRewriteFrom: string | null = null;
  private agentRewriteTimer: number | null = null;

  /**
   * After a save that changes the agent instructions, rewrite the block in
   * the instructions file to match, once the changes stop (a folder name is
   * saved on every keystroke). Only a file that already carries a
   * well-formed block is touched. Never done on load, even when the block is
   * out of date because the plugin's own text changed: the plugin cannot
   * tell that from a block someone edited by hand, and two devices on
   * different versions would rewrite each other's file through sync. The
   * settings tab says "out of date" with a Write again button instead.
   */
  private scheduleAgentNoteRewrite(): void {
    const block = this.agentNoteBlock();
    if (block === this.lastAgentBlock) return;
    this.agentRewriteFrom ??= this.lastAgentBlock;
    this.lastAgentBlock = block;
    if (this.agentRewriteTimer !== null) window.clearTimeout(this.agentRewriteTimer);
    this.agentRewriteTimer = window.setTimeout(() => {
      this.agentRewriteTimer = null;
      const previous = this.agentRewriteFrom ?? "";
      this.agentRewriteFrom = null;
      void this.rewriteAgentNoteForSettings(previous).catch((err) =>
        console.error("VF Comments: rewriting the agent instructions failed", err),
      );
    }, AGENT_REWRITE_DELAY_MS);
  }

  /** The rewrite itself, through the same checks as the Write button (`rewriteForSettings`). */
  private async rewriteAgentNoteForSettings(previous: string): Promise<void> {
    const name = this.settings.agentNoteFile;
    const file = this.app.vault.getAbstractFileByPath(normalizePath(name));
    if (!(file instanceof TFile)) return;
    const block = this.agentNoteBlock();
    let outcome: ReturnType<typeof rewriteForSettings> = { kind: "none" };
    await this.app.vault.process(file, (current) => {
      outcome = rewriteForSettings(current, previous, block);
      return outcome.kind === "rewrite" ? outcome.text : current;
    });
    const done = outcome as ReturnType<typeof rewriteForSettings>;
    if (done.kind === "malformed") this.agentNoteRefused(name, done.problem, "the settings changed, but ");
    else if (done.kind === "rewrite")
      new Notice(
        done.replacedOther
          ? `VF Comments: ${name} updated to match the settings. (Its VF Comments block was not the one these settings wrote before, because it was edited or written by another version of the plugin; it was replaced.)`
          : `VF Comments: ${name} updated to match the settings.`,
        done.replacedOther ? 10000 : undefined,
      );
  }

  /**
   * Whether the instructions file carries the current instructions, and the
   * Claude Code file at the vault root that keeps Claude Code from reading
   * it, if any (`claudeFileToImportInto`).
   */
  async agentNoteStatus(): Promise<{
    state: AgentNoteState;
    claude: ClaudeFile | null;
    agentsCommentHere: boolean;
  }> {
    const name = this.settings.agentNoteFile;
    const state = await this.agentNoteFileState();
    const claudeFiles: ClaudeFile[] = [];
    // The vault root only: the plugin cannot see a CLAUDE.md in a folder above the vault.
    for (const claudeName of CLAUDE_FILES) {
      const text = await this.vaultFileText(claudeName);
      if (text !== null) claudeFiles.push({ name: claudeName, text });
    }
    return {
      state,
      claude: claudeFileToImportInto(claudeFiles, name),
      // Only asked when the file lacks the instructions: it is what tells
      // "no agents" from "agents with instructions from elsewhere".
      agentsCommentHere: state === "missing" && this.agentsCommentHere(),
    };
  }

  /** Whether the instructions file carries the current instructions. */
  private async agentNoteFileState(): Promise<AgentNoteState> {
    return agentNoteState(await this.vaultFileText(this.settings.agentNoteFile), this.agentNoteBlock());
  }

  /**
   * True when some comment file in the vault has an entry signed by an agent
   * (isAgent). Reads the headings Obsidian's metadata cache already holds, not
   * the files, and stops at the first agent found.
   */
  agentsCommentHere(): boolean {
    return this.firstAgentAuthor() !== null;
  }

  /** The first agent's name found signing an entry in a comment file, or null (see agentsCommentHere). */
  firstAgentAuthor(): string | null {
    const { metadataCache } = this.app;
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!isThreadId(file.basename)) continue;
      for (const heading of metadataCache.getFileCache(file)?.headings ?? []) {
        if (heading.level !== 2) continue;
        const author = entryHeadingAuthor(heading.heading);
        if (author && this.isAgent(author)) return author;
      }
    }
    return null;
  }

  /**
   * The instructions file the test's prompt and grading name: the setting,
   * or null when the file lacks the instructions and the agents get them
   * from elsewhere (the test was let start that way, agentTestNeedsNote).
   */
  private async agentTestInstructionsFile(): Promise<string | null> {
    return (await this.agentNoteFileState()) === "missing" ? null : this.settings.agentNoteFile;
  }

  /** Append the import of the instructions file to `claudeName` at the vault root; nothing else in it changes. */
  async addClaudeImport(claudeName: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(claudeName));
    if (!(file instanceof TFile)) return;
    const name = this.settings.agentNoteFile;
    await this.app.vault.process(file, (current) => appendClaudeImport(current, name));
    new Notice(`VF Comments: ${claudeName} now reads ${name}.`);
  }

  /**
   * "Test with your agent": write a short document with one comment that asks
   * an agent to reply and to open a comment of its own, open it, and show the
   * prompt to hand the agent. The pane grades what the agent writes.
   */
  async startAgentTest(): Promise<void> {
    if (!(await this.agentNoteReadyForTest())) return;
    const running = this.settings.agentTest;
    if (running && this.app.vault.getAbstractFileByPath(running.doc) instanceof TFile) {
      // One test at a time: a second click goes back to the one running.
      await this.openDocument(running.doc);
      const pane = await this.activatePane();
      await pane.setDocument(running.doc);
      await this.gradeAgentTestNow();
      await this.openAgentTestPrompt();
      return;
    }
    const author = await this.ensureAuthor();
    if (!author) return;
    const { vault } = this.app;
    const path = testDocPath((p) => vault.getAbstractFileByPath(normalizePath(p)) !== null);
    const file = await vault.create(path, TEST_DOC_TEXT);
    const leaf = this.app.workspace.getLeaf("tab");
    await leaf.openFile(file, { state: { mode: "source" } });
    const view = leaf.view instanceof MarkdownView ? leaf.view : null;
    if (!view) {
      new Notice(`VF Comments: could not open ${path} in an editor.`);
      return;
    }
    const editor = view.editor;
    const doc = editor.getValue();
    const from = doc.indexOf(TEST_PASSAGE);
    const to = from + TEST_PASSAGE.length;
    const stripped = stripMarkers(doc);
    const selector = computeSelector(
      stripped.text,
      stripped.toStripped(from),
      stripped.toStripped(to),
    );
    const id = await this.createThread(file, editor, selector, to, author, TEST_COMMENT);
    const def = findDefinitions(editor.getValue()).find((d) => d.id === id);
    const threadPath = def?.link ? resolveRelative(path, decodeLinkPath(def.link)) : null;
    const threadFile = threadPath ? vault.getAbstractFileByPath(threadPath) : null;
    if (!(threadFile instanceof TFile)) {
      new Notice("VF Comments: the test's comment was not written; nothing to test.");
      return;
    }
    this.settings.agentTest = { doc: path, thread: threadFile.path, before: await vault.read(threadFile) };
    await this.saveSettings();
    const pane = await this.activatePane();
    await pane.setDocument(path);
    await this.gradeAgentTestNow();
    await this.openAgentTestPrompt();
  }

  /**
   * True when the instructions file carries the current instructions, which
   * the test's prompt sends the agent to. Otherwise offer to write them
   * first (agentTestNeedsNote) and check again after: the write can be
   * refused (markers not one pair of whole lines, a folder by that name).
   * False when the reader cancels or the file still lacks them.
   */
  private async agentNoteReadyForTest(): Promise<boolean> {
    const name = this.settings.agentNoteFile;
    const status = await this.agentNoteStatus();
    const offer = agentTestNeedsNote(status.state, name, status.agentsCommentHere);
    if (!offer) return true;
    if (!(await askConfirm(this.app, { ...offer, warning: false }))) return false;
    await this.writeAgentNote();
    if ((await this.agentNoteStatus()).state === "current") return true;
    new Notice(`VF Comments: ${name} still lacks the current instructions, so the test was not started.`);
    return false;
  }

  /** The prompt for the running test, with Copy and Clean up; it names the instructions file, so that is checked first. */
  async showAgentTestPrompt(): Promise<void> {
    if (!this.settings.agentTest) return;
    if (!(await this.agentNoteReadyForTest())) return;
    await this.openAgentTestPrompt();
  }

  /** The prompt modal itself, for a caller that has just checked the instructions file. */
  private async openAgentTestPrompt(): Promise<void> {
    const test = this.settings.agentTest;
    if (!test) return;
    const noteFile = await this.agentTestInstructionsFile();
    new AgentTestModal(this.app, this, testPrompt(test.doc, noteFile)).open();
  }

  /** The running test's latest grading when `docPath` is its document, else null. */
  agentTestFor(docPath: string | null): AgentTestResult | null {
    return docPath && this.settings.agentTest?.doc === docPath ? this.agentTestResult : null;
  }

  private scheduleAgentTestGrade(): void {
    if (this.agentTestTimer !== null) window.clearTimeout(this.agentTestTimer);
    this.agentTestTimer = window.setTimeout(() => {
      this.agentTestTimer = null;
      void this.gradeAgentTestNow();
    }, SUMMARY_DELAY_MS);
  }

  /**
   * Read the test document and its comment files and grade them. The
   * candidates for the agent's comment are found three ways, so one written
   * in the wrong folder is still found: by \`doc:\`, by the document's
   * definition lines, and in the folder the settings give.
   */
  private async gradeAgentTestNow(): Promise<void> {
    const test = this.settings.agentTest;
    if (!test) return;
    const { vault } = this.app;
    if (!(vault.getAbstractFileByPath(test.doc) instanceof TFile)) {
      // The test document is gone (deleted or renamed by hand): the test ends.
      this.settings.agentTest = null;
      this.agentTestResult = null;
      this.agentTestFiles = [];
      await this.saveSettings();
      this.refreshPane();
      return;
    }
    const docText = await this.documentText(test.doc);
    const threadsDir = threadsDirFor(test.doc, this.pathSettings());
    const paths = new Set<string>();
    for (const { file } of await this.threadsNaming(test.doc)) paths.add(file.path);
    for (const d of findDefinitions(docText ?? ""))
      if (d.link) paths.add(resolveRelative(test.doc, decodeLinkPath(d.link)));
    for (const f of this.threadFilesIn(threadsDir)) paths.add(f.path);
    const others: AgentTestFile[] = [];
    for (const p of paths) {
      if (p === test.thread) continue;
      const f = vault.getAbstractFileByPath(p);
      if (f instanceof TFile) others.push({ path: p, text: await vault.read(f) });
    }
    const first = vault.getAbstractFileByPath(test.thread);
    const pattern = compileAgentPattern(this.settings.agentPattern);
    this.agentTestFiles = [test.thread, ...others.map((o) => o.path)];
    this.agentTestResult = gradeAgentTest({
      docPath: test.doc,
      docText,
      first: { path: test.thread, before: test.before, after: first instanceof TFile ? await vault.read(first) : null },
      others,
      threadsDir,
      whenDone: this.settings.agentWhenDone,
      noteFile: await this.agentTestInstructionsFile(),
      isAgentAuthor: (name) => agentPatternMatches(pattern, name),
    });
    this.refreshPane();
  }

  /**
   * Clean up the test: every comment on the test document through
   * "delete all" (no question, no file kept), any stray comment file the
   * grading saw, then the document itself. All of it goes to the trash.
   */
  async cleanUpAgentTest(): Promise<void> {
    const test = this.settings.agentTest;
    if (!test) {
      new Notice("VF Comments: no test of the agent instructions is running.");
      return;
    }
    await this.gradeAgentTestNow();
    const { vault } = this.app;
    // The settings name the document; only one that still carries the test
    // marker the plugin wrote into it is the test's. Anything else, and its
    // comments, is left alone and named.
    const recorded = vault.getAbstractFileByPath(normalizePath(test.doc));
    const isTestDoc = recorded instanceof TFile && isAgentTestDocument(await vault.read(recorded));
    if (!isTestDoc) {
      this.settings.agentTest = null;
      this.agentTestResult = null;
      this.agentTestFiles = [];
      await this.saveSettings();
      this.refreshPane();
      new Notice(
        recorded instanceof TFile
          ? `VF Comments: the test ended; nothing was moved to the trash: ${test.doc} is not the test document the plugin wrote (it has no ${TEST_DOC_MARKER} marker), so it and its comments are left as they are.`
          : `VF Comments: the test ended; ${test.doc} is already gone, so nothing was moved to the trash.`,
        12000,
      );
      return;
    }
    const files: AgentTestFile[] = [];
    for (const p of new Set([test.thread, ...this.agentTestFiles])) {
      const f = vault.getAbstractFileByPath(p);
      if (f instanceof TFile) files.push({ path: p, text: await vault.read(f) });
    }
    const { trash, leave } = cleanUpSelection({
      docPath: test.doc,
      testDir: threadsDirFor(test.doc, this.pathSettings()),
      threadsFolder: this.settings.threadsFolder,
      files,
    });
    const folders = new Set<string>();
    const failed: string[] = [];
    for (const p of trash) {
      const f = vault.getAbstractFileByPath(p);
      if (!(f instanceof TFile)) continue;
      try {
        await this.app.fileManager.trashFile(f);
        folders.add(dirname(p));
      } catch (err) {
        console.warn(`VF Comments: could not move ${p} to the trash`, err);
        failed.push(p);
      }
    }
    await this.trashEmptyCommentFolders(folders, test.doc);
    // The document the plugin created, by the path recorded then, checked
    // again for its marker just before it goes.
    const doc = vault.getAbstractFileByPath(normalizePath(test.doc));
    let docLeft = false;
    if (doc instanceof TFile) {
      if (isAgentTestDocument(await vault.read(doc))) await this.app.fileManager.trashFile(doc);
      else docLeft = true;
    }
    this.settings.agentTest = null;
    this.agentTestResult = null;
    this.agentTestFiles = [];
    await this.saveSettings();
    this.refreshPane();
    let message = docLeft
      ? `VF Comments: the test's comments are in the trash; ${test.doc} no longer carries the test marker, so it is left as it is.`
      : "VF Comments: the test document and its comments are in the trash.";
    if (leave.length > 0)
      message += ` Left alone, as they are not the test's comment files: ${leave.join(", ")}.`;
    if (failed.length > 0) message += ` Could not move to the trash: ${failed.join(", ")}.`;
    new Notice(message, leave.length + failed.length > 0 ? 12000 : undefined);
  }

  /** True when a change at `path` can change what `agentNoteStatus` says. */
  concernsAgentNote(path: string): boolean {
    const p = normalizePath(path);
    return p === normalizePath(this.settings.agentNoteFile) || (CLAUDE_FILES as readonly string[]).includes(p);
  }

  /** Whether the person has a hotkey on the post-entry command (then the textarea's own handler stays out of the way). */
  /**
   * Move a thread to the editor's current selection: the thread's anchor is
   * rewritten (SPEC rule 1, amended), the reference marker moves to right
   * after the new selection, and `doc:` is repaired at the same time.
   */
  async reanchorToSelection(
    card: ThreadCard,
    docPath: string | null,
    editorArg?: Editor,
  ): Promise<void> {
    if (this.refuseOnCopy(card)) return;
    // A thread whose doc: names a path that is gone (moved outside Obsidian)
    // is repaired here; one naming another document that exists is not.
    if (!(await this.stillOwned(card, true))) return;
    const path = docPath ?? card.thread.doc;
    const view = editorArg ? null : await this.openDocument(path);
    const editor = editorArg ?? view?.editor;
    if (!editor) {
      new Notice(`VF Comments: cannot open ${path}`);
      return;
    }
    const sel = editor.listSelections()[0];
    if (!sel) return;
    const a = editor.posToOffset(sel.anchor);
    const h = editor.posToOffset(sel.head);
    let from = Math.min(a, h);
    let to = Math.max(a, h);
    if (from === to) {
      new Notice(
        "VF Comments: select the new passage in the editor first, then re-anchor.",
      );
      return;
    }
    const doc = editor.getValue();
    if (isInHeading(doc, from)) {
      new Notice("VF Comments: a comment cannot anchor on a heading line.");
      return;
    }
    const id = card.thread.id;
    // Markers and definition lines are not part of the text anchors are found
    // in, so the selector is the same before and after the edits below.
    if (fencedCodeRanges(doc).some((r) => to > r.from && to <= r.to)) {
      // A marker inside a code block is code text, and after its closing
      // fence it would break the fence.
      new Notice(
        "VF Comments: a comment cannot end inside a code block. Select text outside it, or comment on the whole document.",
      );
      return;
    }
    const stripped = stripMarkers(doc);
    const selector = computeSelector(
      stripped.text,
      stripped.toStripped(from),
      stripped.toStripped(to),
    );
    if (!selector.exact.trim()) {
      new Notice("VF Comments: the selection is only whitespace.");
      return;
    }
    // One change for the old marker going, the new one arriving, and the
    // definition line when the document has none: one undo takes all three.
    // (The comment file's anchor, written below, is outside the editor's undo.)
    const { edits, cursor } = reattachEdits(
      doc,
      to,
      id,
      this.definitionFor(card, path, selector.exact),
      this.markerStyle(),
    );
    this.applyEditsToEditor(editor, edits);
    editor.setCursor(editor.offsetToPos(cursor));
    await this.saveEditor(editor);
    this.checkMarkerStayed(editor, id);

    const line = lineAtOffset(doc, to);
    await this.processOwned(
      card,
      (text) => {
        const anchored = setAnchor(text, selector, line);
        return card.thread.doc !== path ? setDoc(anchored, path) : anchored;
      },
      true,
    );
    new Notice(
      `VF Comments: ${id} now anchors on “${selector.exact.slice(0, 40)}${selector.exact.length > 40 ? "…" : ""}”.`,
    );
  }

  private definitionFor(
    card: ThreadCard,
    docPath: string,
    quote: string,
  ): string {
    return makeDefinition(
      card.thread.id,
      quote,
      encodeLinkPath(relativePath(docPath, card.file.path)),
      this.markerStyle(),
    );
  }

  /** Apply edits made against the editor's current text as one change (one undo). */
  private applyEditsToEditor(editor: Editor, edits: Edit[]): void {
    // Merged edits never touch each other; later offsets first, so the result
    // is the same whether the editor reads the offsets against the original
    // text or applies the changes in turn.
    const changes = mergeEdits(edits)
      .reverse()
      .map((e) => ({
        from: editor.offsetToPos(e.from),
        to: editor.offsetToPos(e.to),
        text: e.text,
      }));
    if (changes.length > 0) editor.transaction({ changes });
  }

  /**
   * Write an editor's document to disk now. A marker or definition line put in
   * through the editor otherwise sits in Obsidian's save delay (about 2 s), and
   * a reload in that window (Cmd-R reloads without saving) loses it while the
   * comment file stays, orphaned. No-op for an editor that is not a note's.
   */
  private async saveEditor(editor: Editor): Promise<void> {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (view instanceof MarkdownView && view.editor === editor) {
        await view.save();
        return;
      }
    }
  }

  /**
   * Edit a document through its open editor when it has one (so the change is
   * undoable and the editor never disagrees with the file), else on disk.
   * `build` gets the current text and returns edits against it.
   */
  private async editDocument(
    path: string,
    build: (text: string) => Edit[],
  ): Promise<boolean> {
    // Only a Markdown file's text is ever edited: a PDF (or any other file
    // that is not ours to edit) is refused before it is read.
    if (!mayEditDocumentText(path)) {
      console.warn(`VF Comments: refused to edit ${path}, which is not a Markdown file`);
      return false;
    }
    const view = this.markdownViewOf(path);
    if (view) {
      this.applyEditsToEditor(view.editor, build(view.editor.getValue()));
      await this.saveEditor(view.editor);
      return true;
    }
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) {
      new Notice(`VF Comments: cannot open ${path}`);
      return false;
    }
    await this.app.vault.process(file, (text) => applyEdits(text, build(text)));
    return true;
  }

  /**
   * Rewrite the focused document's comment markers and definition lines in
   * `style`'s form (one undo). One document at a time, by hand: a document
   * read by an older build after conversion shows its comments as problems.
   */
  async convertMarkers(style: MarkerStyle): Promise<void> {
    const path = this.documentInFocus();
    if (!path) {
      new Notice("VF Comments: open a document first.");
      return;
    }
    let count = 0;
    await this.editDocument(path, (text) => {
      const edits = convertEdits(text, style);
      count = edits.length;
      return edits;
    });
    new Notice(
      count === 0
        ? "VF Comments: nothing to convert in this document."
        : `VF Comments: converted ${count} marker${count === 1 ? "" : "s"} and comment footnote${count === 1 ? "" : "s"} to ${style.form === "footnote" ? "footnotes" : "reference links"}.`,
    );
    this.paneView()?.requestReload();
  }

  /**
   * Repair a document's comments after a move: rewrite `doc:` in every thread
   * that names another path, and point every definition line whose link no
   * longer leads to its comment file from here at the file's real relative
   * path. Refuses a thread another document owns (a copy), and a stale one
   * other documents also link to, unless this document's link is the only one
   * that resolves strictly; says so. Returns the number of threads repaired.
   */
  async repairThreadLinks(
    docPath: string | null,
    quiet = false,
  ): Promise<number> {
    if (!docPath) return 0;
    const listing = await this.loadThreadsFor(docPath);
    // One read of the vault for every card Repair weighs, not one per card.
    const texts: VaultTexts = new Map();
    let fixed = 0;
    let relinked = 0;
    let copies = 0;
    const shared: string[] = [];
    const failed: string[] = [];
    const relinks: Array<{ id: string; link: string }> = [];
    // doc: lines naming another document that exists: handing those threads
    // here takes them from that document, so they are asked about first.
    const rehome: Array<{ card: ThreadCard; from: string; relink: string | null }> = [];
    const leftOtherDocs: string[] = [];
    const plans: Array<{ card: ThreadCard; setDoc: boolean; relink: string | null }> = [];
    for (const card of listing.cards) {
      const plan = await this.repairPlanFor(docPath, card, texts);
      if (plan.kind === "none") continue;
      if (plan.kind === "confirm-rehome") {
        rehome.push({ card, from: plan.from, relink: plan.relink });
        continue;
      }
      // Another document's comment, carried here by a duplicate: re-pointing
      // it would take it away from the document it belongs to.
      if (plan.kind === "refuse-copy") {
        copies++;
        continue;
      }
      if (plan.kind === "refuse-shared") {
        shared.push(`${card.thread.id} (also linked from ${plan.others.join(", ")})`);
        continue;
      }
      plans.push({ card, setDoc: plan.setDoc, relink: plan.relink });
    }
    if (rehome.length > 0) {
      const confirmed =
        !quiet &&
        (await askConfirm(this.app, {
          title: "Hand these comments to this document?",
          body: [
            `${rehome.length === 1 ? "This comment file names another document" : "These comment files name other documents"} in doc:, and ${rehome.length === 1 ? "that document still exists" : "those documents still exist"}. Repair would rewrite doc: to ${docPath}, taking ${rehome.length === 1 ? "the thread" : "the threads"} from ${rehome.length === 1 ? "it" : "them"}:`,
            ...rehome.map((r) => `${r.card.file.path}: doc: ${r.from} → ${docPath}`),
            "Only do this when the commented passage really moved here.",
          ],
          confirm: `Hand ${rehome.length === 1 ? "it" : "them"} over`,
        }));
      for (const r of rehome)
        if (confirmed) plans.push({ card: r.card, setDoc: true, relink: r.relink });
        else leftOtherDocs.push(`${r.card.file.path} (names ${r.from})`);
    }
    for (const { card, setDoc: rewrite, relink } of plans) {
      if (rewrite) {
        try {
          // Checked on the text being rewritten: still a comment file named for
          // this thread inside a comments folder.
          let refused = false;
          await this.app.vault.process(card.file, (text) => {
            if (this.ownershipOfText(card.file.path, text, card.thread.id, docPath).kind === "not-a-comment-file") {
              refused = true;
              return text;
            }
            return setDoc(text, docPath);
          });
          if (refused) {
            failed.push(card.file.path);
            continue;
          }
          fixed++;
        } catch (err) {
          console.error(`VF Comments: repairing ${card.file.path} failed`, err);
          failed.push(card.file.path);
          continue;
        }
      }
      if (relink !== null) relinks.push({ id: card.thread.id, link: relink });
    }
    // The document was moved outside Obsidian: a comment folder that is its
    // own follows it to the mirrored path, and its links are worked out again
    // from where the files are now.
    let movedFiles = 0;
    if (fixed > 0)
      movedFiles = await this.moveCommentFiles(docPath, {
        quiet: true,
        ownFoldersOnly: true,
        relinkSkip: docPath,
        threadFiles: listing.cards.map((c) => c.file),
      });
    if (movedFiles > 0) {
      relinks.length = 0;
      if (!(await this.relinkOwnThreads(docPath))) failed.push(docPath);
    }
    if (relinks.length > 0) {
      const edited = await this.editDocument(docPath, (text) =>
        relinks.flatMap(({ id, link }) => relinkEdits(text, id, link)),
      );
      if (edited) relinked = relinks.length;
      else failed.push(docPath);
    }
    if (!quiet || shared.length > 0 || failed.length > 0 || leftOtherDocs.length > 0) {
      const parts: string[] = [];
      if (fixed > 0) parts.push(`repaired doc: in ${fixed} comment file${fixed === 1 ? "" : "s"}.`);
      if (movedFiles > 0)
        parts.push(`moved ${movedFiles} comment file${movedFiles === 1 ? "" : "s"} to ${threadsDirFor(docPath, this.pathSettings())}/ and updated the links.`);
      if (relinked > 0)
        parts.push(`pointed ${relinked} link${relinked === 1 ? "" : "s"} at ${relinked === 1 ? "its" : "their"} comment file${relinked === 1 ? "" : "s"}.`);
      if (fixed === 0 && relinked === 0 && movedFiles === 0 && copies === 0 && shared.length === 0 && leftOtherDocs.length === 0 && failed.length === 0 && !quiet)
        parts.push("every comment of this document already names it and links to its file.");
      if (copies > 0)
        parts.push(`${copies} comment${copies === 1 ? "" : "s"} belonging to another document left alone (Fork to this note gives this one its own).`);
      if (shared.length > 0)
        parts.push(`left ${shared.length} comment${shared.length === 1 ? "" : "s"} alone: more than one document links to ${shared.length === 1 ? "it" : "them"}, so which one owns ${shared.length === 1 ? "it" : "them"} is not certain (${shared.join("; ")}). In the copy, Fork to this note; then repair the original.`);
      if (leftOtherDocs.length > 0)
        parts.push(`left ${leftOtherDocs.length} comment${leftOtherDocs.length === 1 ? "" : "s"} alone, as ${leftOtherDocs.length === 1 ? "it names" : "they name"} another document that exists: ${leftOtherDocs.join("; ")}. Repair this document on its own to be asked about ${leftOtherDocs.length === 1 ? "it" : "them"}.`);
      if (failed.length > 0) parts.push(`could not write ${failed.join(", ")}.`);
      if (parts.length > 0)
        new Notice(
          `VF Comments: ${parts.map((p) => p[0].toUpperCase() + p.slice(1)).join(" ")}`,
          shared.length > 0 || failed.length > 0 || leftOtherDocs.length > 0 ? 15000 : undefined,
        );
    }
    return fixed + relinked + movedFiles;
  }

  /**
   * The name to sign with. Asks once when none is set, and returns null when
   * the person cancels: nothing is written in that case, because an entry with
   * nobody's name on it is the one thing the format exists to avoid.
   */
  async ensureAuthor(): Promise<string | null> {
    if (this.settings.author) return this.settings.author;
    const name = await askAuthorName(this.app);
    if (!name) {
      new Notice("VF Comments: nothing written; set your name to add replies.");
      return null;
    }
    this.settings.author = name;
    await this.saveSettings();
    return name;
  }

  /** An author with provenance (handle/family/model) is an agent; so is one matching the pattern. */
  isAgent(author: string): boolean {
    if (parseAuthor(author).family) return true;
    return agentPatternMatches(compileAgentPattern(this.settings.agentPattern), author);
  }

  /** Open Settings on this plugin's own tab. */
  openSettings(): void {
    const setting = (
      this.app as unknown as { setting?: { open(): void; openTabById(id: string): unknown } }
    ).setting;
    if (!setting) return;
    setting.open();
    setting.openTabById(this.manifest.id);
  }

  /** Open Settings → Hotkeys filtered on this plugin; the filter relies on an undocumented tab API and degrades to the unfiltered tab. */
  openHotkeys(): void {
    const setting = (
      this.app as unknown as {
        setting?: {
          open(): void;
          openTabById(id: string): unknown;
          activeTab?: {
            searchComponent?: {
              setValue(v: string): unknown;
              inputEl?: HTMLInputElement;
            };
            updateHotkeyVisibility?: () => void;
          };
        };
      }
    ).setting;
    if (!setting) return;
    setting.open();
    setting.openTabById("hotkeys");
    const tab = setting.activeTab;
    try {
      tab?.searchComponent?.setValue(this.manifest.name);
      tab?.searchComponent?.inputEl?.dispatchEvent(new Event("input"));
      tab?.updateHotkeyVisibility?.();
    } catch {
      // The tab's internals changed; the unfiltered hotkeys tab is still open.
    }
  }

  /**
   * Obsidian's internal hotkey manager and command list, when every member
   * this plugin uses is there; null otherwise.
   */
  private hotkeyInternals(): HotkeyInternals | null {
    const internals = this.app as unknown as {
      hotkeyManager?: Partial<HotkeyInternals["manager"]>;
      commands?: { commands?: Record<string, { name?: string }> };
    };
    const manager = internals.hotkeyManager;
    const commands = internals.commands?.commands;
    if (
      !manager ||
      !commands ||
      typeof manager.customKeys !== "object" ||
      manager.customKeys === null ||
      typeof manager.defaultKeys !== "object" ||
      manager.defaultKeys === null ||
      typeof manager.setHotkeys !== "function" ||
      typeof manager.save !== "function"
    )
      return null;
    return { manager: manager as HotkeyInternals["manager"], commands };
  }

  /**
   * The key bound to "new comment on the selection", as this machine writes
   * it; null when none is, or when Obsidian's hotkey manager is not as
   * expected.
   */
  newCommentKeyName(): string | null {
    const internals = this.hotkeyInternals();
    if (!internals) return null;
    try {
      const id = `${this.manifest.id}:comment-on-selection`;
      const keys =
        effectiveHotkeys([id], internals.manager.customKeys, internals.manager.defaultKeys).get(id) ?? [];
      return keys[0] ? formatHotkey(keys[0], Platform.isMacOS) : null;
    } catch {
      return null;
    }
  }

  /** A command's name as the Hotkeys tab lists it, without this plugin's own prefix. */
  private shortCommandName(commands: Record<string, { name?: string }>, id: string): string {
    const name = commands[id]?.name ?? id;
    const prefix = `${this.manifest.name}: `;
    return name.startsWith(prefix) ? name.slice(prefix.length) : name;
  }

  private planSuggested(internals: HotkeyInternals): HotkeyOutcome[] {
    return planHotkeys(
      SUGGESTED_HOTKEYS.map((s) => ({
        commandId: `${this.manifest.id}:${s.command}`,
        hotkey: s.hotkey,
      })),
      effectiveHotkeys(
        Object.keys(internals.commands),
        internals.manager.customKeys,
        internals.manager.defaultKeys,
      ),
      Platform.isMacOS,
    );
  }

  /**
   * The suggested hotkeys for the settings pane: one line per key, the keys
   * another command holds, and whether all are already ours. Null when
   * Obsidian's hotkey manager is not as expected.
   */
  suggestedHotkeyStatus(): { lines: string[]; clashes: string[]; allAssigned: boolean } | null {
    const internals = this.hotkeyInternals();
    if (!internals) return null;
    try {
      const plan = this.planSuggested(internals);
      const isMac = Platform.isMacOS;
      const lines = SUGGESTED_HOTKEYS.map(
        (s) =>
          `${formatHotkey(s.hotkey, isMac)}: ${this.shortCommandName(internals.commands, `${this.manifest.id}:${s.command}`)}`,
      );
      const clashes: string[] = [];
      for (const o of plan)
        if (o.kind === "clash")
          clashes.push(
            `${formatHotkey(o.suggestion.hotkey, isMac)} is held by “${internals.commands[o.holderId]?.name ?? o.holderId}”.`,
          );
      return { lines, clashes, allAssigned: plan.every((o) => o.kind === "already") };
    } catch {
      return null;
    }
  }

  /**
   * Bind the suggested hotkeys (SUGGESTED_HOTKEYS) on the reader's say-so,
   * skipping any key another command holds, then open the Hotkeys tab on this
   * plugin so the result, and any key left unbound, is in front of them. A
   * notice says what changed, one line per key. Obsidian has no public hotkey
   * API: this reads and writes its internal hotkey manager, checks every
   * member first, and only opens the tab when any is missing or throws.
   */
  async assignSuggestedHotkeys(): Promise<void> {
    const internals = this.hotkeyInternals();
    const isMac = Platform.isMacOS;
    const fallBack = (why: string) => {
      this.openHotkeys();
      new Notice(`VF Comments: could not assign hotkeys here (${why}). The Hotkeys tab is open on VF Comments.`, 15000);
    };
    if (!internals) {
      fallBack("Obsidian's hotkey manager is not as expected");
      return;
    }
    const { manager, commands } = internals;
    const name = (id: string) => this.shortCommandName(commands, id);
    try {
      const plan = this.planSuggested(internals);
      if (plan.every((o) => o.kind === "already")) {
        this.openHotkeys();
        new Notice("VF Comments: all suggested hotkeys are already assigned.", 8000);
        return;
      }
      const lines: string[] = [];
      let bound = 0;
      for (const outcome of plan) {
        const { commandId, hotkey } = outcome.suggestion;
        const key = formatHotkey(hotkey, isMac);
        if (outcome.kind === "bind") {
          manager.setHotkeys(commandId, [{ modifiers: [...hotkey.modifiers], key: hotkey.key }]);
          bound++;
          lines.push(`${key}: assigned to ${name(commandId)}.`);
        } else if (outcome.kind === "already") {
          lines.push(`${key}: already assigned.`);
        } else if (outcome.kind === "kept") {
          lines.push(
            `${key}: not assigned; ${name(commandId)} keeps your key (${outcome.existing.map((h) => formatHotkey(h, isMac)).join(", ")}).`,
          );
        } else {
          lines.push(`${key}: not assigned; “${commands[outcome.holderId]?.name ?? outcome.holderId}” has it.`);
        }
      }
      if (bound > 0) {
        await manager.save();
        manager.bake?.();
      }
      this.openHotkeys();
      new Notice(
        createFragment((f) => {
          f.createDiv({ text: "VF Comments hotkeys", cls: "vf-comments-notice-title" });
          for (const line of lines) f.createDiv({ text: line, cls: "vf-comments-notice-line" });
        }),
        15000,
      );
    } catch (err) {
      console.error("VF Comments: assigning hotkeys failed", err);
      fallBack("Obsidian's hotkey manager refused");
    }
  }

  /** Repair doc: in every thread of every document in the vault. */
  async repairAllThreadLinks(): Promise<void> {
    let docs = 0;
    let fixed = 0;
    for (const file of this.app.vault.getMarkdownFiles()) {
      const text = await this.app.vault.cachedRead(file);
      if (findDefinitions(text).length === 0) continue;
      docs++;
      fixed += await this.repairThreadLinks(file.path, true);
    }
    new Notice(
      `VF Comments: checked ${docs} document${docs === 1 ? "" : "s"} with comments and repaired ${fixed} comment${fixed === 1 ? "" : "s"} (their doc: line or link).`,
    );
  }

  paneView(): ThreadPaneView | null {
    const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_THREADS)[0];
    return leaf?.view instanceof ThreadPaneView ? leaf.view : null;
  }

  refreshPane(): void {
    this.paneView()?.render();
  }

  /**
   * Draw comments in documents, or show documents as they look without the
   * plugin. Swaps the registered editor extensions and reconfigures every
   * open editor; on the way back the pane re-sends the passage marks and
   * comment details the fresh editor state starts without.
   */
  async setShowInDocuments(show: boolean): Promise<void> {
    this.settings.showInDocuments = show;
    await this.saveSettings();
    this.registeredDocumentExtensions.length = 0;
    if (show) this.registeredDocumentExtensions.push(...this.documentExtensions);
    this.app.workspace.updateOptions();
    this.refreshEditors();
    this.scheduleSummary();
  }

  async toggleAnchorHighlights(): Promise<void> {
    this.settings.highlightAnchors = !this.settings.highlightAnchors;
    await this.saveSettings();
    this.refreshEditors();
    this.refreshPane();
  }

  /**
   * Tell every open editor to rebuild its marker decorations, and re-push the
   * passage marks (or clear them) according to the highlight setting.
   */
  refreshEditors(): void {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (view instanceof MarkdownView)
        editorViewOf(view.editor)?.dispatch({
          effects: refreshMarkers.of(null),
        });
    }
    const pane = this.paneView();
    if (pane?.documentPath) void pane.reload();
    else if (!this.settings.highlightAnchors) this.clearAnchorMarks();
    this.rerenderReadingViews();
  }

  private clearAnchorMarks(): void {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (view instanceof MarkdownView)
        editorViewOf(view.editor)?.dispatch({
          effects: setAnchorMarks.of(null),
        });
    }
  }

  /** Give the document's editor what the pane just learned: entry counts, states, passage ranges. */
  pushEditorState(docPath: string, listing: ThreadListing): void {
    this.showSummary(docPath, listing);
    const meta = new Map<string, ThreadMeta>();
    const ranges: AnchorRange[] = [];
    for (const card of listing.cards) {
      meta.set(card.thread.id, {
        id: card.thread.id,
        state: this.markState(card.thread),
        entries: card.thread.entries.length,
      });
      const hidden = this.hidesResolved() && card.thread.state === "resolved";
      if (card.range && !hidden)
        ranges.push({
          id: card.thread.id,
          state: this.markState(card.thread),
          from: card.range.from,
          to: card.range.to,
          edited: card.passageEdited === true,
        });
    }
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || view.file?.path !== docPath)
        continue;
      editorViewOf(view.editor)?.dispatch({
        effects: [
          setThreadMeta.of(meta),
          setAnchorMarks.of(this.settings.highlightAnchors ? ranges : null),
        ],
      });
    }
  }

  /**
   * The state a thread's glyph and passage mark are drawn in: open or
   * resolved, or its review state (review, open, FYI, resolved) with "Show all
   * comment status colors in documents" on.
   */
  markState(thread: Thread): MarkState {
    return this.settings.allStatusColors
      ? reviewState(thread, this.settings.author.trim())
      : thread.state;
  }

  /** Per document, each thread's state and entry count as last counted, for Reading view. */
  private readingInfo = new Map<
    string,
    Map<string, { state: MarkState; entries: number; passage: string | null }>
  >();

  private statusBarEl: HTMLElement | null = null;
  private summaryTimer: number | null = null;
  /** Bumped by each count, so a slower one for a document since left is dropped. */
  private summaryRun = 0;

  /** Count the active document's comments soon; several requests close together become one. */
  scheduleSummary(): void {
    if (this.summaryTimer !== null) window.clearTimeout(this.summaryTimer);
    this.summaryTimer = window.setTimeout(() => {
      this.summaryTimer = null;
      void this.refreshSummary();
    }, SUMMARY_DELAY_MS);
  }

  /**
   * Count the active document's comments for the strip and the status bar.
   * When the pane is on that document its reload already counted them
   * (`pushEditorState`), so this reads the comments only with the pane
   * closed or elsewhere.
   */
  private async refreshSummary(): Promise<void> {
    const run = ++this.summaryRun;
    const path = this.documentInFocus();
    if (!path) {
      this.renderStatusBar(null);
      return;
    }
    const pane = this.paneView();
    if (pane?.documentPath === path && pane.isLoaded(path)) {
      pane.pushSummary();
      return;
    }
    const listing = await this.loadThreadsFor(path);
    if (run !== this.summaryRun || this.documentInFocus() !== path) return;
    this.showSummary(path, listing);
  }

  /** Give `docPath`'s editors their strip, and the status bar its count when `docPath` is the active document. */
  showSummary(docPath: string, listing: ThreadListing): void {
    const summary = summarizeComments(
      listing.cards.map((c) => ({ thread: c.thread, wholeDocument: c.wholeDocument === true })),
      this.settings.author,
    );
    const strip = listing.drawing || listing.pdf ? null : stripText(summary);
    const info = new Map<string, { state: MarkState; entries: number; passage: string | null }>();
    for (const card of listing.cards)
      info.set(card.thread.id, {
        state: this.markState(card.thread),
        entries: card.thread.entries.length,
        // Only a passage found as quoted is matched in Reading view.
        passage: card.range && !card.passageEdited ? card.thread.anchor.exact || null : null,
      });
    const before = this.readingInfo.get(docPath);
    const changed =
      !before ||
      before.size !== info.size ||
      [...info].some(([id, v]) => {
        const b = before.get(id);
        return !b || b.state !== v.state || b.entries !== v.entries || b.passage !== v.passage;
      });
    this.readingInfo.set(docPath, info);
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || view.file?.path !== docPath) continue;
      editorViewOf(view.editor)?.dispatch({ effects: setDocumentStrip.of(strip) });
      this.setReadingStrip(view, this.settings.showInDocuments ? strip : null);
      if (changed && view.getMode() === "preview") view.previewMode.rerender(true);
    }
    if (docPath === this.documentInFocus()) this.renderStatusBar(summary);
  }

  /**
   * Reading view's counterpart of the editor's strip: the same line, at the
   * top of the reading view, opening the pane on a click. Null removes it.
   */
  private setReadingStrip(view: MarkdownView, text: string | null): void {
    const host = view.previewMode.containerEl;
    let el = host.querySelector<HTMLElement>(":scope > .vf-comments-doc-strip");
    if (text === null) {
      el?.remove();
      return;
    }
    if (!el) {
      el = createDiv();
      el.className = "vf-comments-doc-strip vf-comments-reading-strip";
      el.setAttribute("role", "button");
      el.setAttribute("aria-label", "Open the comments pane on this document's comments");
      el.addEventListener("mousedown", (e) => {
        e.preventDefault();
        void this.activatePane();
      });
      host.prepend(el);
    }
    el.textContent = text;
  }

  /** Draw Reading view again everywhere, after a setting it depends on changed. */
  private rerenderReadingViews(): void {
    clearReadingHighlights();
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView)) continue;
      if (!this.settings.showInDocuments) this.setReadingStrip(view, null);
      if (view.getMode() === "preview") view.previewMode.rerender(true);
    }
  }

  /**
   * The document the reader is on: the active one, or, while a sidebar (the
   * pane) has focus, the one last active in the main area, as Obsidian's own
   * status bar items do.
   */
  private documentInFocus(): string | null {
    return (
      this.activeDocumentPath() ??
      this.recentDocumentPath()
    );
  }

  private renderStatusBar(summary: CommentSummary | null): void {
    const el = this.statusBarEl;
    if (!el) return;
    const text = summary ? statusBarText(summary) : null;
    if (text === null || !summary) {
      el.hide();
      return;
    }
    el.empty();
    el.createSpan({ cls: "vf-comments-status-icon", text: "💬" });
    const [all, waiting] = text.split(" · ");
    el.createSpan({ text: all });
    if (waiting) {
      el.createSpan({ text: "·" });
      el.createSpan({ cls: "vf-comments-status-waiting", text: waiting });
    }
    el.show();
  }

  /**
   * Start a comment on a document as a whole: write a comment file that quotes
   * nothing, add its definition line (no marker) to the document, and open
   * the pane on the new card. On a drawing it comments on the drawing as a
   * whole (no bubble): one command serves both.
   */
  async commentOnDocument(pathArg: string | null, draft: string | null = null): Promise<void> {
    const docPath = pathArg ?? this.documentInFocus();
    if (!docPath) {
      new Notice("VF Comments: open a document first; this comments on the document as a whole.");
      return;
    }
    if (this.isDrawing(docPath)) {
      await this.commentOnDrawing(false, "centre");
      return;
    }
    if (this.isPdf(docPath)) {
      await this.commentOnPdf(docPath, null);
      return;
    }
    if (!mayEditDocumentText(docPath)) {
      new Notice("VF Comments: this kind of file cannot have comments yet.");
      return;
    }
    const author = await this.ensureAuthor();
    if (!author) return;
    const made = await this.writeQuotelessComment(docPath, author);
    const link = encodeLinkPath(relativePath(docPath, made.threadPath));
    await this.editDocument(docPath, (doc) =>
      definitionOnlyEdits(doc, made.id, wholeDocumentDefinition(made.id, link, this.markerStyle())),
    );
    // A starting text for the reply box (the heading a selection was in).
    if (draft && putDraft(this.drafts, made.id, "reply", draft, Date.now())) this.scheduleDraftSave();
    await this.openThreadOn(docPath, made.id);
  }

  async activatePane(): Promise<ThreadPaneView> {
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_THREADS)[0];
    if (!leaf) {
      const right = this.app.workspace.getRightLeaf(false);
      if (!right)
        throw new Error("VF Comments: no right sidebar leaf available");
      leaf = right;
      await leaf.setViewState({ type: VIEW_TYPE_THREADS, active: true });
    }
    await this.app.workspace.revealLeaf(leaf);
    return leaf.view as ThreadPaneView;
  }

  /** The comments-only walk; kept under its 0.11.0 name for the commands that call it. */
  /** Switch the Needs you scope between everything and comments only, and say which it is now. */
  async toggleNeedsAttentionScope(): Promise<void> {
    this.settings.jumpButton = otherJumpScope(this.settings.jumpButton);
    await this.saveSettings();
    this.refreshPane();
    new Notice(
      this.settings.jumpButton === "all"
        ? "VF Comments: Needs you now goes through everything that needs you."
        : "VF Comments: Needs you now goes through comments only.",
    );
  }

  /**
   * Step to the next (or previous) stop of a walk through this document:
   * comments waiting for the reader's review, open items (headings that still
   * ask for something, by the open-item settings), or both in document order.
   * A comment: scroll to its passage or bubble, light it, and bring its card
   * into view in the pane without taking the keyboard. An item: put the cursor
   * on its heading, scrolled near the top of the view. It steps on from the stop
   * it last went to while the cursor is still where it left it, else from the
   * cursor, else from the top; it wraps round at either end, and says where it
   * is ("3 of 7"): in a notice, or beside the pane's button when it was clicked.
   */
  async jump(
    walk: JumpWalk,
    direction: JumpDirection,
    from: "command" | "button" = "command",
    /** A count chip's walk: only the comments in this group, whatever needs the reader. */
    only: PaneGroup | null = null,
  ): Promise<void> {
    const docPath =
      this.activeDocumentPath() ?? this.paneView()?.documentPath ?? null;
    if (!docPath) {
      new Notice("VF Comments: open a document or a drawing first.");
      return;
    }
    const reader = this.settings.author.trim();
    if (walk === "comments" && !reader && only === null) {
      new Notice(
        "VF Comments: set your name in the plugin's settings first. Without it, no comment can be told apart as waiting for your review.",
      );
      return;
    }
    const cursor = this.cursorOffsetIn(docPath);
    const pane = await this.activatePane();
    await pane.ensureLoaded(docPath);
    const allCards = pane.cardsFor(docPath);
    const cards = walk === "items" && only === null ? [] : allCards;
    const items = walk === "comments" || only !== null ? [] : pane.itemsFor(docPath);
    const stops =
      only === null
        ? this.walkStopsOf(walk, allCards, items)
        : allCards.map((card) => ({
            id: card.thread.id,
            review: reviewState(card.thread, reader) === only,
            position: walkPosition(card.wholeDocument === true, card.range?.from ?? null),
          }));
    const last =
      this.lastJump?.docPath === docPath &&
      (cursor === null || cursor === this.lastJump.cursor)
        ? this.lastJump.id
        : null;
    const id = jumpTarget(stops, direction, { id: last, position: cursor });
    if (!id && only !== null) {
      new Notice(`VF Comments: no ${CHIP_WORD[only]} comments in this document.`);
      return;
    }
    if (!id) {
      new Notice(
        walk === "comments"
          ? "Nothing in this document is waiting for your review."
          : walk === "items"
            ? "No open or review headings in this document."
            : reader
              ? "Nothing in this document needs you: no comment is waiting for your review and no open or review heading is waiting on you."
              : "No open or review headings in this document. Set your name in the plugin's settings to include the comments waiting for your review.",
      );
      return;
    }
    const { index, total } = jumpPlace(stops, id);
    const item = items.find((i) => jumpItemId(i) === id);
    let left: number | null = null;
    if (item) {
      const view = await this.openDocument(docPath);
      if (view) {
        view.editor.setCursor(view.editor.offsetToPos(item.landAt));
        // The heading near the top of the view, so the item reads downward, and lit.
        this.landNearTop(view.editor, item.landAt, lineEndAt(view.editor.getValue(), item.landAt));
        left = item.landAt;
      }
      // Comments only has no heading row to show the item on: switch to the
      // outline, kept as if the layout button had been clicked.
      const layout = layoutAfterItemJump(this.settings.paneLayout);
      if (layout !== this.settings.paneLayout) {
        this.settings.paneLayout = layout;
        await this.saveSettings();
        pane.render();
      }
      // Light the item's heading row now, rather than when the editor next
      // reports where the cursor is.
      pane.setPlace(docPath, item.landAt);
      pane.revealHeading(item.heading.from);
    } else {
      const card = cards.find((c) => c.thread.id === id);
      if (!card) return;
      // A jump to a card the pane is not showing would show nothing there:
      // bring back the groups that hide it, and say so.
      const hiding: PaneGroup[] = only === null ? ["review"] : [only];
      const hidden = this.settings.hiddenGroups;
      if (hiding.some((g) => hidden.includes(g))) {
        this.settings.hiddenGroups = hidden.filter((g) => !hiding.includes(g));
        await this.saveSettings();
        if (only !== null && hiding.includes("resolved")) this.refreshEditors();
        pane.render();
        // A chip click asked for this group; no need to say it is shown again.
        if (only === null) new Notice(
          "VF Comments: showing the comments waiting for your review again, so the jump can show this one.",
        );
      }
      await this.revealAnchor(card, docPath);
      const view = this.markdownViewOf(docPath);
      if (view && card.range) {
        view.editor.setCursor(view.editor.offsetToPos(card.range.from));
        left = card.range.from;
      } else if (card.wholeDocument) {
        // Nothing in the text to land on, so the cursor stays where it was;
        // the next step goes on from this comment while it does.
        left = cursor;
      }
      pane.flashCard(card.thread.id, "top");
    }
    this.lastJump = { docPath, id, cursor: left };
    // From the pane's button the place is shown beside the button: a notice
    // lands over the pane's top edge, on the button, and would take the next
    // click of someone stepping through.
    if (from === "button") {
      pane.showJumpPlace(only === null ? `${index} of ${total}` : `${CHIP_WORD[only]} ${index} of ${total}`);
      return;
    }
    new Notice(
      walk === "items"
        ? `${item?.state === "review" ? "Review" : "Open"} heading ${index} of ${total}`
        : walk === "comments"
          ? `Comment ${index} of ${total} waiting for your review`
          : `${index} of ${total} needing you: ${item ? (item.state === "review" ? "a review heading" : "an open heading") : "a comment waiting for your review"}`,
      2500,
    );
  }

  /**
   * The stops of a walk through a document's comments and items, for the
   * reader in the settings (src/core/jump.ts `walkStops`). The jump and the
   * pane's jump button both read this, so the button is lit exactly when the
   * jump has somewhere to go.
   */
  walkStopsOf(walk: JumpWalk, cards: ThreadCard[], items: ReviewItem[]): JumpItem[] {
    const reader = this.settings.author.trim();
    // An open or review item whose newest comment is the reader's waits on
    // someone else: still standing, no longer something that needs the reader.
    const waiting = itemsWaitingOnOthers(items, commentsByHeading(cards), reader);
    return walkStops(
      walk,
      cards.map((card) => ({
        id: card.thread.id,
        review: reader !== "" && reviewState(card.thread, reader) === "review",
        position: walkPosition(card.wholeDocument === true, card.range?.from ?? null),
      })),
      // An item stands at its heading, where a jump lands on it, so a walk
      // through both kinds keeps going down the page.
      items.map((item) => ({
        id: jumpItemId(item),
        state: item.state,
        waitsOnOthers: waiting.has(item.heading.from),
        position: item.landAt,
      })),
    );
  }

  /** Patterns already named in a slow-pattern notice this session. */
  private slowPatternsWarned = new Set<string>();

  /** Say once per pattern per session that it made matching stop early. */
  private warnSlowPattern(pattern: string): void {
    if (this.slowPatternsWarned.has(pattern)) return;
    this.slowPatternsWarned.add(pattern);
    new Notice(
      `VF Comments: the heading pattern ${pattern} is too slow, so this document's headings were matched only in part. Change it under Settings → ${DOCUMENT_HIGHLIGHTING_HEADING}.`,
      10000,
    );
  }

  /** The word the agent note writes for each item state: this vault's own, from the item table. */
  private itemWords(): ItemWords {
    const rows = this.settings.itemRows;
    const first = (words: readonly string[], fallback: string) =>
      words.map((w) => w.trim()).find((w) => w.length > 0) ?? fallback;
    const closing = rows.closed.words.map((w) => w.trim());
    return {
      open: first(rows.open.words, DEFAULT_ITEM_WORDS.open),
      review: first(rows.review.words, DEFAULT_ITEM_WORDS.review),
      fyi: first(rows.fyi.words, DEFAULT_ITEM_WORDS.fyi),
      closed: closing.includes(DEFAULT_ITEM_WORDS.closed)
        ? DEFAULT_ITEM_WORDS.closed
        : first(closing, DEFAULT_ITEM_WORDS.closed),
    };
  }

  reviewItemRules(): ReviewItemRules {
    return {
      rows: this.settings.itemRows,
      tickedBoxCloses: this.settings.tickedBoxCloses,
    };
  }

  /**
   * Mark a review or FYI item seen: tick the first unticked box under its
   * heading, or add "- [x] seen" there when it has none (src/core/review-items
   * `markSeenEdit`). The heading is found again by its key in the text as it
   * stands now, in the editor when the document is open (so it can be undone
   * there) and in the file otherwise. The heading line is never changed.
   */
  async markItemSeen(docPath: string, key: string): Promise<void> {
    if (!this.settings.tickedBoxCloses) {
      new Notice(
        `VF Comments: a ticked box does not close a heading in this vault (Settings → ${DOCUMENT_HIGHLIGHTING_HEADING}), so there is nothing to tick.`,
      );
      this.paneView()?.requestReload();
      return;
    }
    const rules = this.reviewItemRules();
    // A row that could not be marked is redrawn, so its box does not stay ticked.
    const gone = () => {
      new Notice("VF Comments: that heading is no longer a review or FYI heading.");
      this.paneView()?.requestReload();
    };
    const view = this.markdownViewOf(docPath);
    // In Reading view the editor is not what is shown: write the file.
    if (view && view.getMode() === "source") {
      const edit = markSeenByKey(view.editor.getValue(), key, rules);
      if (!edit) return gone();
      view.editor.replaceRange(
        edit.insert,
        view.editor.offsetToPos(edit.from),
        view.editor.offsetToPos(edit.to),
      );
    } else {
      if (!mayEditDocumentText(docPath)) return gone();
      const file = this.app.vault.getAbstractFileByPath(docPath);
      if (!(file instanceof TFile)) return gone();
      let found = false;
      await this.app.vault.process(file, (text) => {
        const edit = markSeenByKey(text, key, rules);
        if (!edit) return text;
        found = true;
        return text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
      });
      if (!found) return gone();
    }
    this.paneView()?.requestReload();
  }

  /** The command: mark seen the review or FYI item the cursor is in. */
  async markItemSeenAtCursor(editor: Editor, ctx: MarkdownView | MarkdownFileInfo): Promise<void> {
    const file = ctx.file;
    if (!file) {
      new Notice("VF Comments: no file behind this editor.");
      return;
    }
    if (this.refuseOnDrawing(file.path)) return;
    if (!this.settings.highlightHeadings) {
      new Notice(`VF Comments: ${DOCUMENT_HIGHLIGHTING_HEADING} is off in this vault (Settings), so no heading is marked.`);
      return;
    }
    const item = seenItemAt(
      editor.getValue(),
      editor.posToOffset(editor.getCursor()),
      this.reviewItemRules(),
    );
    if (!item) {
      new Notice(
        "VF Comments: the cursor is not under a review or FYI heading (a heading ending “· review” or “· fyi”, by default).",
      );
      return;
    }
    await this.markItemSeen(file.path, item.key);
  }


  private cursorOffsetIn(docPath: string): number | null {
    const view = this.markdownViewOf(docPath);
    return view ? view.editor.posToOffset(view.editor.getCursor()) : null;
  }

  /** Open the pane on the active document and focus the card for `id`. */
  async openThread(id: string): Promise<void> {
    await this.openThreadOn(this.activeDocumentPath(), id);
  }

  /** Open the pane on `docPath` (when given) and focus the card for `id`. */
  async openThreadOn(docPath: string | null, id: string): Promise<void> {
    const pane = await this.activatePane();
    if (docPath) await pane.ensureLoaded(docPath);
    pane.focusThread(id);
  }

  /** The path behind a view the pane can follow: a Markdown view, or a drawing. */
  documentPathOf(view: View | null | undefined): string | null {
    if (view instanceof MarkdownView || this.drawings.isDrawingView(view) || this.pdfs.isPdfView(view))
      return view.file?.path ?? null;
    return null;
  }

  /** The document in the active view, when that view is one the pane follows. */
  /** True when a leaf in the main area (not a sidebar) shows `path`. */
  isOpenInMainArea(path: string): boolean {
    const { leftSplit, rightSplit } = this.app.workspace;
    let open = false;
    // The main area and every popout window, not the sidebars.
    this.app.workspace.iterateAllLeaves((leaf) => {
      const root = leaf.getRoot();
      if (root !== leftSplit && root !== rightSplit && this.documentPathOf(leaf.view) === path) open = true;
    });
    return open;
  }

  /**
   * The document leaves in use, in order, in the main window or a popout: the
   * one record behind both the document the pane follows and the tab a jump
   * picks (see DocumentLeafUse).
   */
  private readonly documentLeafUse = new DocumentLeafUse<WorkspaceLeaf>();

  /**
   * Bring a document leaf forward and record it as the one in use. Revealing
   * a leaf in a popout does not make it the active one, and the pane, once it
   * takes the focus, follows the document leaf used last.
   */
  private async revealDocumentLeaf(leaf: WorkspaceLeaf): Promise<void> {
    await this.app.workspace.revealLeaf(leaf);
    this.documentLeafUse.markUsed(leaf);
  }

  /**
   * The open leaf showing `path` that a jump should go to, among `types`
   * (Markdown by default): the active one, else the one on it used last, so
   * with one document in two tabs the pane works on the tab the user is on.
   */
  private documentLeafFor(path: string, types: readonly string[] = ["markdown"]): WorkspaceLeaf | null {
    // Every window's leaves, popouts included.
    const candidates: WorkspaceLeaf[] = [];
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (types.includes(leaf.view.getViewType()) && this.documentPathOf(leaf.view) === path) candidates.push(leaf);
    });
    // With none of them used yet, the first of `types` wins (a drawing's own view before its Markdown).
    candidates.sort((a, b) => types.indexOf(a.view.getViewType()) - types.indexOf(b.view.getViewType()));
    const active = this.app.workspace.getActiveViewOfType(FileView)?.leaf ?? null;
    return pickDocumentLeaf(candidates, active, (leaf) => this.documentLeafUse.usedAtOf(leaf));
  }

  /**
   * Tell the pane where the reader is in `leaf`, when it shows the pane's
   * document: switching between two tabs on one document moves no cursor, so
   * nothing else would.
   */
  private reportPlaceOf(leaf: WorkspaceLeaf): void {
    const pane = this.paneView();
    if (!pane || !(leaf.view instanceof MarkdownView) || pane.documentPath !== leaf.view.file?.path) return;
    const editorView = editorViewOf(leaf.view.editor);
    const place = editorView ? placeIn(editorView) : null;
    if (place) pane.setPlace(place.path, place.offset, place.head);
  }

  /** The Markdown view of `path` a jump should go to (see documentLeafFor), or null. */
  private markdownViewOf(docPath: string): MarkdownView | null {
    const view = this.documentLeafFor(docPath)?.view;
    return view instanceof MarkdownView ? view : null;
  }

  /**
   * The document last in use, for when the pane (or another non-document
   * view) has focus: the last document leaf made active while it is still
   * on screen, in whichever window; else the main area's most recent.
   */
  recentDocumentPath(): string | null {
    const last = this.documentLeafUse.lastUsed();
    const lastPath = last?.view.containerEl.isConnected ? this.documentPathOf(last.view) : null;
    return (
      lastPath ??
      this.documentPathOf(this.app.workspace.getMostRecentLeaf(this.app.workspace.rootSplit)?.view)
    );
  }

  activeDocumentPath(): string | null {
    return this.documentPathOf(
      this.app.workspace.getActiveViewOfType(FileView),
    );
  }

  /**
   * True when `path` is an Excalidraw drawing: by its name, by the frontmatter
   * key the Excalidraw plugin gives every drawing, or because it is open as one.
   */
  isDrawing(path: string): boolean {
    if (isDrawingPath(path)) return true;
    const file = this.app.vault.getAbstractFileByPath(path);
    if (
      file instanceof TFile &&
      this.app.metadataCache.getFileCache(file)?.frontmatter?.[
        DRAWING_FRONTMATTER_KEY
      ] !== undefined
    )
      return true;
    return this.drawings.viewFor(path) !== null;
  }

  /** True when `path` is a PDF: its comments are found by `doc:`, and the file is never written. */
  isPdf(path: string): boolean {
    return isPdfPath(path);
  }

  /** Say why a passage command does nothing on a drawing or a PDF; true when `path` is one. */
  private refuseOnDrawing(path: string): boolean {
    if (this.isPdf(path)) {
      new Notice(
        "VF Comments: this is a PDF. Use “Comment: new comment on this document”, or the pane's “Place a comment bubble” to pin one to a page.",
      );
      return true;
    }
    if (!this.isDrawing(path)) return false;
    new Notice(
      "VF Comments: this is a drawing, which has no passages to comment on. Use “Comment: new comment on this document” or “Excalidraw: drop a comment bubble at once”.",
    );
    return true;
  }

  /**
   * Start a thread on the editor's selection: write the comment file, insert the
   * reference right after the selected words (never replacing them), append the
   * footnote definition, and open the pane on the new card's compose box.
   */
  async commentOnSelection(
    editor: Editor,
    ctx: MarkdownView | MarkdownFileInfo,
  ): Promise<void> {
    const file = ctx.file;
    if (!file) {
      new Notice("VF Comments: no file behind this editor.");
      return;
    }
    if (this.refuseOnDrawing(file.path)) return;
    const sel = editor.listSelections()[0];
    if (!sel) return;
    const a = editor.posToOffset(sel.anchor);
    const h = editor.posToOffset(sel.head);
    const from = Math.min(a, h);
    const to = Math.max(a, h);
    if (from === to) {
      new Notice("VF Comments: select the passage to comment on first.");
      return;
    }
    const doc = editor.getValue();
    if (isInHeading(doc, from)) {
      // A marker in a heading breaks links to it: offer the whole document
      // instead, with the heading quoted in the new comment's reply box.
      const heading = headingTextAt(doc, from) ?? "";
      if (!(await askConfirm(this.app, { ...headingRefusalOffer(heading), warning: false }))) return;
      await this.commentOnDocument(file.path, heading ? headingQuoteDraft(heading) : null);
      return;
    }

    const stripped = stripMarkers(doc);
    const selector = computeSelector(
      stripped.text,
      stripped.toStripped(from),
      stripped.toStripped(to),
    );
    if (!selector.exact.trim()) {
      new Notice("VF Comments: the selection is only whitespace.");
      return;
    }

    const author = await this.ensureAuthor();
    if (!author) return;
    const id = await this.createThread(file, editor, selector, to, author);
    // Cancel before the first entry is posted takes the thread away again and
    // puts this selection back (discardNewThread).
    this.startedSelections.set(id, { anchor: a, head: h, text: doc.slice(from, to) });
    const pane = await this.activatePane();
    await pane.setDocument(file.path);
    pane.focusThread(id);
  }

  /**
   * Insert an open decision record (the DECISIONS.md template) as its own
   * block at the cursor, numbered one past the document's highest "Dn", with
   * its title placeholder selected for typing over.
   */
  insertDecisionRecord(
    editor: Editor,
    ctx: MarkdownView | MarkdownFileInfo,
  ): void {
    const file = ctx.file;
    if (file && this.refuseOnDrawing(file.path)) return;
    const ins = insertDecisionRecord(
      editor.getValue(),
      editor.posToOffset(editor.getCursor()),
    );
    editor.replaceRange(
      ins.text,
      editor.offsetToPos(ins.from),
      editor.offsetToPos(ins.to),
    );
    editor.setSelection(
      editor.offsetToPos(ins.selectFrom),
      editor.offsetToPos(ins.selectTo),
    );
    editor.focus();
  }

  /**
   * Tick "do as recommended" in the decision record the cursor is in, then
   * offer an optional comment; only typed text opens a comment, anchored on
   * the box's words so it sits inside the record.
   */
  async agreeWithRecommendation(
    editor: Editor,
    ctx: MarkdownView | MarkdownFileInfo,
  ): Promise<void> {
    const file = ctx.file;
    if (!file) {
      new Notice("VF Comments: no file behind this editor.");
      return;
    }
    if (this.refuseOnDrawing(file.path)) return;
    const doc = editor.getValue();
    const box = findAnswerBox(doc, editor.posToOffset(editor.getCursor()));
    if (!box) {
      new Notice(
        'VF Comments: no "- [ ] do as recommended" box in this section; put the cursor inside the decision record.',
      );
      return;
    }
    if (box.declined) {
      new Notice(
        "VF Comments: decline is already ticked in this record; untick it first.",
      );
      return;
    }
    if (!box.ticked) {
      editor.replaceRange(
        "x",
        editor.offsetToPos(box.boxOffset),
        editor.offsetToPos(box.boxOffset + 1),
      );
    }
    const text = await askAgreeNote(this.app, box.heading);
    if (!text) return;
    const author = await this.ensureAuthor();
    if (!author) return;
    const current = editor.getValue();
    const stripped = stripMarkers(current);
    const selector = computeSelector(
      stripped.text,
      stripped.toStripped(box.textFrom),
      stripped.toStripped(box.textTo),
    );
    const id = await this.createThread(
      file,
      editor,
      selector,
      box.textTo,
      author,
      text,
    );
    const pane = await this.activatePane();
    await pane.setDocument(file.path);
    pane.focusThread(id);
  }

  /** The vault's id settings, for a new comment on `passage` (null when it has none). */
  private idOptions(passage: string | null): IdOptions {
    return {
      date: this.settings.idDate,
      words: this.settings.idWords && passage ? passage : null,
    };
  }

  /** Write a new comment file and insert its reference after `to` and its definition. */
  private async createThread(
    file: TFile,
    editor: Editor,
    selector: ReturnType<typeof computeSelector>,
    to: number,
    author: string,
    firstEntry?: string,
  ): Promise<string> {
    const doc = editor.getValue();
    const now = new Date();
    const threadsDir = await this.chooseThreadsDir(file.path);
    const taken = threadIdsIn(doc);
    for (const name of this.threadFileNamesIn(threadsDir)) taken.add(name);
    const id = makeThreadId(now, taken, undefined, this.idOptions(selector.exact));
    const threadPath = joinPath(threadsDir, `${id}.md`);
    const link = encodeLinkPath(relativePath(file.path, threadPath));

    const thread: Thread = {
      id,
      doc: file.path,
      anchor: selector,
      line: lineAtOffset(doc, to),
      opened: formatDateTime(now),
      by: author,
      state: "open",
      entries: firstEntry
        ? [{ author, date: formatDateTime(now), body: firstEntry }]
        : [],
    };
    await this.ensureFolder(dirname(threadPath));
    await this.app.vault.create(threadPath, serializeThread(thread));

    // One change for the marker and its definition: as two edits, a single
    // undo removed the definition alone and the comment dropped out of the
    // pane with its marker still in the text.
    const { edits, cursor } = reattachEdits(
      doc,
      to,
      id,
      makeDefinition(id, selector.exact, link, this.markerStyle()),
      this.markerStyle(),
    );
    this.applyEditsToEditor(editor, edits);
    editor.setCursor(editor.offsetToPos(cursor));
    await this.saveEditor(editor);
    this.checkMarkerStayed(editor, id);
    return id;
  }

  /**
   * A moment after a comment is made or moved, look for its marker again. In Live
   * Preview a marker written at the end of a table cell that is being edited
   * has been seen to vanish while the definition line stays (2026-11-17); the
   * comment then lists in the pane attached to nothing. Say so at once instead
   * of leaving it to be discovered.
   */
  private checkMarkerStayed(editor: Editor, id: string): void {
    window.setTimeout(() => {
      let text: string;
      try {
        text = editor.getValue();
      } catch {
        return;
      }
      const defined = findDefinitions(text).some((d) => d.id === id);
      const marked = findReferences(text).some((r) => r.id === id);
      // Neither there: the comment was undone, which is not this fault.
      if (!defined || marked) return;
      new Notice(
        "VF Comments: the marker for this comment did not stay in the text (seen when a whole table cell is selected in Live Preview). The comment itself is saved; click “marker missing · restore” on its card to put the marker back.",
        MARKER_LOST_NOTICE_MS,
      );
    }, MARKER_CHECK_MS);
  }

  private threadFilesIn(folder: string): TFile[] {
    const f = this.app.vault.getAbstractFileByPath(normalizePath(folder));
    if (!(f instanceof TFolder)) return [];
    return f.children.filter(
      (c): c is TFile => c instanceof TFile && c.extension === "md",
    );
  }

  private threadFileNamesIn(folder: string): string[] {
    return this.threadFilesIn(folder).map((f) => f.basename);
  }

  /**
   * The folder for a new thread of `docPath`: its path mirrored under the
   * comments folder (SPEC, "Where comment files live").
   */
  private async chooseThreadsDir(docPath: string): Promise<string> {
    // A document that already has comment files keeps them together: its new
    // ones join the folder that holds most of them, wherever the settings
    // pointed when they were written. "Move comment files to match the
    // settings" brings them to the mirrored folder.
    const existing = new Map<string, number>();
    for (const { file } of await this.threadsNaming(docPath)) {
      const folder = dirname(file.path);
      existing.set(folder, (existing.get(folder) ?? 0) + 1);
    }
    if (existing.size > 0)
      return [...existing.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    return threadsDirFor(docPath, this.pathSettings());
  }

  private async ensureFolder(path: string): Promise<void> {
    if (!path) return;
    const parts = path.split("/");
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      if (this.app.vault.getAbstractFileByPath(normalizePath(current)))
        continue;
      try {
        await this.app.vault.createFolder(normalizePath(current));
      } catch (err) {
        // A sibling process may have created it between the check and the call.
        if (!this.app.vault.getAbstractFileByPath(normalizePath(current)))
          throw err;
      }
    }
  }

  /** The live editor text when the document is open, else the file on disk. */
  private async documentText(path: string): Promise<string | null> {
    // A PDF's bytes are never read as a document's text.
    if (!mayReadDocumentText(path)) return null;
    const view = this.markdownViewOf(path);
    // In Reading view the editor is not kept up with the file (a change
    // written to the file reaches it only when editing resumes); the
    // view's own text is what is shown.
    if (view) return view.getMode() === "preview" ? view.data : view.editor.getValue();
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? this.app.vault.cachedRead(file) : null;
  }

  /** Resolve a definition's link to the comment file it names. */
  private resolveThreadFile(docPath: string, link: string): TFile | null {
    const decoded = decodeLinkPath(link);
    const direct = this.app.vault.getAbstractFileByPath(
      normalizePath(resolveRelative(docPath, decoded)),
    );
    if (direct instanceof TFile) return direct;
    return this.app.metadataCache.getFirstLinkpathDest(decoded, docPath);
  }

  /**
   * The ownership rule (src/core/ownership.ts) on `file` as `docPath`'s
   * thread `id`. `text` is the file's text when the caller has it (inside a
   * `vault.process` callback, the text about to be rewritten); otherwise the
   * file is read now, not from Obsidian's cache.
   */
  private async ownershipOf(file: TFile, id: string, docPath: string, text?: string): Promise<ThreadOwnership> {
    const body = text ?? (await this.app.vault.read(file));
    return this.ownershipOfText(file.path, body, id, docPath);
  }

  private ownershipOfText(path: string, text: string, id: string, docPath: string): ThreadOwnership {
    return threadFileOwnership(
      { path, thread: parseThread(text) },
      { id, doc: docPath, threadsFolder: this.settings.threadsFolder },
    );
  }

  /**
   * True when `verdict` lets a write go ahead: the file is the document's own
   * thread, or (`allowMoved`) a thread whose `doc:` names a path that no
   * longer exists, which Repair and Move to the selection hand to it.
   */
  private writeAllowed(verdict: ThreadOwnership, allowMoved = false): boolean {
    if (verdict.kind === "owned") return true;
    return (
      allowMoved &&
      verdict.kind === "stale-doc" &&
      !(this.app.vault.getAbstractFileByPath(normalizePath(verdict.doc)) instanceof TFile)
    );
  }

  /** The notice for a write the ownership rule refused. */
  private refuseWrite(path: string, docPath: string, verdict: ThreadOwnership): void {
    const why =
      verdict.kind === "not-a-comment-file"
        ? `${path} is not a comment file (${notCommentFileText(verdict.reason, this.settings.threadsFolder)})`
        : verdict.kind === "stale-doc"
          ? `${path} names ${verdict.doc || "no document"} in its doc: line, not ${docPath}. Repair comment links (the pane's … menu) first`
          : `${path} could not be checked`;
    new Notice(`VF Comments: nothing written: ${why}.`, 12000);
  }

  /**
   * True when `card`'s file is still, as it is on disk now, a thread of the
   * document the card was listed for; says why when not.
   */
  private async stillOwned(card: ThreadCard, allowMoved = false): Promise<boolean> {
    let verdict: ThreadOwnership;
    try {
      verdict = await this.ownershipOf(card.file, card.thread.id, card.listedFor);
    } catch {
      new Notice(`VF Comments: nothing written: ${card.file.path} could not be read.`);
      return false;
    }
    if (this.writeAllowed(verdict, allowMoved)) return true;
    this.refuseWrite(card.file.path, card.listedFor, verdict);
    return false;
  }

  /**
   * Rewrite `card`'s file with `edit`, checking the ownership rule on the text
   * being rewritten, inside the same read-and-write: a file that stopped
   * being the document's thread since the card was built is left as it is.
   * False when nothing was written for that reason.
   */
  private async processOwned(
    card: ThreadCard,
    edit: (text: string) => string,
    allowMoved = false,
  ): Promise<boolean> {
    let refused: ThreadOwnership | null = null;
    await this.app.vault.process(card.file, (text) => {
      const verdict = this.ownershipOfText(card.file.path, text, card.thread.id, card.listedFor);
      if (!this.writeAllowed(verdict, allowMoved)) {
        refused = verdict;
        return text;
      }
      return edit(text);
    });
    if (refused) {
      this.refuseWrite(card.file.path, card.listedFor, refused);
      return false;
    }
    return true;
  }

  /**
   * Every comment file in the vault whose `doc:` is `docPath`. This is how a
   * drawing's comments are found: nothing in a drawing links to them, and the
   * folder they were written in keeps its name when the drawing is renamed.
   */
  private async threadsNaming(
    docPath: string,
    outsideFolders?: NotCommentFile[],
  ): Promise<Array<{ file: TFile; thread: Thread }>> {
    const out: Array<{ file: TFile; thread: Thread }> = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!isThreadId(file.basename)) continue;
      // Obsidian's index says most files are about another document without
      // their being read; a file it has not indexed yet is read to find out.
      const indexed = this.app.metadataCache.getFileCache(file)?.frontmatter;
      if (indexed && indexed.doc !== docPath) continue;
      // Only a file the ownership rule says is this document's: named for its
      // id, and inside a comments folder. One that is outside every comments
      // folder (the folder setting was renamed since it was written, say) is
      // named to the caller that asks, never acted on.
      const thread = parseThread(await this.app.vault.cachedRead(file));
      if (!thread || thread.doc !== docPath || thread.id !== file.basename) continue;
      if (isInCommentsFolder(file.path, this.settings.threadsFolder)) out.push({ file, thread });
      else
        outsideFolders?.push({
          id: thread.id,
          path: file.path,
          why: notCommentFileText("outside-comments-folder", this.settings.threadsFolder),
        });
    }
    return out;
  }

  /**
   * A drawing's comments: the comment files that name it. Each is placed (it
   * has a bubble in the drawing) or about the drawing as a whole; none is ever
   * orphaned or unanchored, because the file, not the bubble, is the comment.
   */
  private async loadDrawingThreads(docPath: string): Promise<ThreadListing> {
    const listing: ThreadListing = {
      cards: [],
      missing: [],
      notCommentFiles: [],
      orphans: [],
      headings: [],
      drawing: true,
    };
    // The open canvas knows its bubbles; a drawing that is not open as one
    // has only its saved text, where a bubble's link names the comment file.
    const live = this.drawings.placedThreadIds(docPath);
    const saved = live ? null : ((await this.documentText(docPath)) ?? "");
    const found = new Set<string>();
    for (const { file, thread } of await this.threadsNaming(docPath, listing.notCommentFiles)) {
      found.add(thread.id);
      listing.cards.push({
        thread,
        file,
        listedFor: docPath,
        anchorFound: null,
        ambiguous: false,
        range: null,
        fallbackOffset: null,
        heading: null,
        definitionMissing: false,
        markerMissing: false,
        drawing: {
          placed: live
            ? live.has(thread.id)
            : (saved ?? "").includes(thread.id),
        },
      });
    }
    for (const id of live ?? [])
      if (!found.has(id))
        listing.missing.push({ id, link: null, bubble: true });
    listing.cards.sort((x, y) => {
      if (x.thread.state !== y.thread.state)
        return x.thread.state === "open" ? -1 : 1;
      // `opened` is to the minute; the file's own creation time settles a tie.
      return (
        x.thread.opened.localeCompare(y.thread.opened) ||
        x.file.stat.ctime - y.file.stat.ctime
      );
    });
    return listing;
  }

  /** After a drawing is renamed or moved, point its comments at the new path, and move their folder with it. */
  private async followDrawingRename(
    file: TAbstractFile,
    oldPath: string,
  ): Promise<void> {
    if (!(file instanceof TFile)) return;
    // A comment file is never a document; its own moves need no following.
    if (isThreadId(file.basename)) return;
    if (!isDrawingPath(oldPath) && !this.isDrawing(file.path) && !this.isPdf(file.path) && !this.isPdf(oldPath)) {
      await this.followDocumentRename(file, oldPath);
      return;
    }
    // A passage comment on a Markdown file is repaired by its own command.
    // (A drawing's and a PDF's comments all quote nothing.)
    const threads = (await this.threadsNaming(oldPath))
      .filter(({ thread }) => isQuoteless(thread))
      .map(({ file: threadFile }) => threadFile);
    if (threads.length === 0) return;
    this.reportFollowFailures(file.path, await this.rewriteDoc(threads, oldPath, file.path), []);
    await this.moveCommentFiles(file.path, { quiet: true, threadFiles: threads });
  }

  /**
   * Rewrite `doc:` to `newPath` in each comment file, one at a time, so one
   * that cannot be written (a sync tool deleted or locked it) does not stop
   * the rest. Returns the paths that failed.
   */
  private async rewriteDoc(threadFiles: TFile[], oldPath: string, newPath: string): Promise<string[]> {
    const failed: string[] = [];
    for (const threadFile of threadFiles) {
      try {
        let refused = false;
        await this.app.vault.process(threadFile, (t) => {
          // Checked on the text being rewritten: still the old path's thread.
          if (this.ownershipOfText(threadFile.path, t, threadFile.basename, oldPath).kind !== "owned") {
            refused = true;
            return t;
          }
          return setDoc(t, newPath);
        });
        if (refused) failed.push(threadFile.path);
      } catch (err) {
        console.error(`VF Comments: rewriting doc: in ${threadFile.path} failed`, err);
        failed.push(threadFile.path);
      }
    }
    return failed;
  }

  /** One notice naming what a rename follow could not write, and the fix. */
  private reportFollowFailures(docPath: string, threads: string[], docs: string[]): void {
    if (threads.length === 0 && docs.length === 0) return;
    const parts: string[] = [];
    if (threads.length > 0)
      parts.push(`could not rewrite doc: in ${threads.join(", ")}`);
    if (docs.length > 0) parts.push(`could not update the comment links in ${docs.join(", ")}`);
    new Notice(
      `VF Comments: after moving ${docPath}, ${parts.join("; ")}. Repair comment links (the pane's … menu) retries.`,
      15000,
    );
  }

  /**
   * A Markdown document renamed or moved in Obsidian: its comments' `doc:`
   * follows at once (only the ones it still links to), and so do its
   * definition lines' links, which are relative to the document's folder and
   * go stale when it moves to another depth. Obsidian's own link updating
   * cannot be relied on for them (it is a setting, and was seen to leave them
   * stale or rewrite them to a bare file name), so once it has had its turn
   * every link is checked against the comment file's real relative path.
   */
  private async followDocumentRename(file: TFile, oldPath: string): Promise<void> {
    if (file.extension !== "md" || isThreadId(file.basename)) return;
    const text = await this.documentText(file.path);
    if (text === null) return;
    const ids = threadIdsIn(text);
    // Comments on the whole document need no line in it, so they are found
    // by the doc: they name, like a drawing's.
    const threads = (await this.threadsNaming(oldPath))
      .filter(({ thread }) => ids.has(thread.id) || isWholeDocumentThread(thread))
      .map(({ file: threadFile }) => threadFile);
    if (ids.size === 0 && threads.length === 0) return;
    const failedThreads = await this.rewriteDoc(threads, oldPath, file.path);
    // Obsidian updates links in a moved file after the rename event; let it
    // finish, then put right whatever it left (or made) wrong. With automatic
    // link updates off it first asks in a dialog, and its edits are positions
    // in the text as it was: editing the document before the click garbles
    // the line, so the follow waits for the dialog to close (link-update-wait).
    const waited = await waitForLinkUpdate({
      promptOpen: () => activeDocument.querySelector(".modal-container") !== null,
      sleep: (ms) => new Promise((done) => window.setTimeout(done, ms)),
      now: () => Date.now(),
      settleMs: RENAME_LINK_SETTLE_MS,
    });
    if (waited === "timed-out") {
      this.reportFollowFailures(file.path, failedThreads, [file.path]);
      return;
    }
    // The comment folder moves with its document (SPEC, "Where comment files
    // live"); the document's own links are put right below, in one edit.
    await this.moveCommentFiles(file.path, { quiet: true, relinkSkip: file.path, threadFiles: threads });
    // A thread whose doc: could not be rewritten still names the old path; its
    // link is put right too, so this document stays the one that links to it
    // strictly and Repair can later hand it back here.
    const failedDocs = (await this.relinkOwnThreads(file.path, oldPath)) ? [] : [file.path];
    this.reportFollowFailures(file.path, failedThreads, failedDocs);
  }

  /**
   * Point every definition line of `docPath` whose thread names this document
   * at the comment file's path relative to it (or names `oldPath`, the path it
   * was just moved from). Threads of another document (a copy's) are never
   * touched. Returns false when the document could not be written.
   */
  private async relinkOwnThreads(docPath: string, oldPath?: string): Promise<boolean> {
    const text = await this.documentText(docPath);
    if (text === null) return true;
    const relinks: Array<{ id: string; link: string }> = [];
    for (const def of findDefinitions(text)) {
      if (def.link === null) continue;
      const threadFile =
        this.resolveThreadFile(docPath, def.link) ??
        (await this.findThreadFileById(docPath, def.id));
      if (!threadFile) continue;
      const text = await this.app.vault.cachedRead(threadFile);
      const owner = [docPath, oldPath].find(
        (doc) => doc !== undefined && this.ownershipOfText(threadFile.path, text, def.id, doc).kind === "owned",
      );
      if (owner === undefined) continue;
      const link = this.linkFor(docPath, threadFile);
      if (!this.sameLink(docPath, def.link, link)) relinks.push({ id: def.id, link });
    }
    if (relinks.length === 0) return true;
    try {
      return await this.editDocument(docPath, (t) =>
        relinks.flatMap(({ id, link }) => relinkEdits(t, id, link)),
      );
    } catch (err) {
      console.error(`VF Comments: updating comment links in ${docPath} failed`, err);
      return false;
    }
  }

  /**
   * What "Move comment files to match the settings" reads: every comment file
   * (or, for one document, its own and the others beside them, which decide
   * whether an image is shared) with the links in its entries, and every
   * document's definition lines.
   */
  private async moveInput(
    docPath: string | null,
    ownFiles?: TFile[],
  ): Promise<{ threads: PlanThread[]; documents: PlanDocument[]; usedOutsideThreads: (path: string) => boolean }> {
    const exists = (p: string) => this.app.vault.getAbstractFileByPath(normalizePath(p)) !== null;
    const byName = (name: string) => this.app.metadataCache.getFirstLinkpathDest(name, "")?.path ?? null;
    let threadFiles: TFile[];
    if (docPath === null)
      threadFiles = this.app.vault.getMarkdownFiles().filter((f) => isThreadId(f.basename));
    else {
      // A caller that has just rewritten doc: hands its files over: Obsidian's
      // index, which threadsNaming trusts, may not have caught up yet.
      const own = [...(ownFiles ?? []), ...(await this.threadsNaming(docPath)).map(({ file }) => file)];
      const seen = new Set<string>();
      threadFiles = [];
      for (const file of [...own, ...own.flatMap((f) => this.threadFilesIn(dirname(f.path)))])
        if (!seen.has(file.path) && isThreadId(file.basename)) {
          seen.add(file.path);
          threadFiles.push(file);
        }
    }
    const threads: PlanThread[] = [];
    for (const file of threadFiles) {
      const text = await this.app.vault.cachedRead(file);
      const thread = parseThread(text);
      // Only comment files the ownership rule says are the document's they
      // name: inside a comments folder, named for their id. Anything else
      // that merely looks like one stays where it is.
      if (!thread || this.ownershipOfText(file.path, text, file.basename, thread.doc).kind !== "owned") continue;
      const links = findEntryLinks(text).flatMap((l) => {
        const link = classifyEntryLink(file.path, l.written, l.wiki, exists, byName);
        return link ? [link] : [];
      });
      threads.push({ path: file.path, id: thread.id, doc: thread.doc, links });
    }
    const documents: PlanDocument[] = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (isThreadId(file.basename)) continue;
      const text = await this.documentText(file.path);
      if (text === null || !text.includes("t-")) continue;
      const definitions = findDefinitions(text).map((d) => ({ id: d.id, link: d.link }));
      if (definitions.length > 0) documents.push({ path: file.path, definitions });
    }
    // An attachment a note of the vault's own links to (Obsidian's resolved
    // links, by any form of link) stays where it is.
    const threadPaths = new Set(threads.map((t) => t.path));
    const resolved = this.app.metadataCache.resolvedLinks;
    const usedOutsideThreads = (path: string) =>
      Object.entries(resolved).some(([source, links]) => !threadPaths.has(source) && links[path] !== undefined);
    return { threads, documents, usedOutsideThreads };
  }

  /**
   * Move comment files to where the settings put them: one document's
   * (`docPath`), or every document's (null, after a confirmation with the
   * counts). Files are moved one by one and never over an existing file; a
   * document whose files would land on one is skipped and named. Each
   * document that links to a moved file gets its links rewritten in one edit
   * (`relinkSkip` leaves one document's links to the caller), emptied comment
   * folders go to the trash, and a closing notice says what moved and what
   * did not (`quiet`: only when something was skipped or failed). Returns the
   * number of files moved.
   */
  async moveCommentFiles(
    docPath: string | null,
    options: { quiet?: boolean; ownFoldersOnly?: boolean; relinkSkip?: string; threadFiles?: TFile[] } = {},
  ): Promise<number> {
    const { threads, documents, usedOutsideThreads } = await this.moveInput(docPath, options.threadFiles);
    const exists = (p: string) => this.app.vault.getAbstractFileByPath(normalizePath(p)) !== null;
    const plan = planCommentMoves({
      threads,
      documents,
      exists,
      settings: this.pathSettings(),
      only: docPath === null ? undefined : new Set([docPath]),
      ownFoldersOnly: options.ownFoldersOnly,
      usedOutsideThreads,
    });
    const files = plan.documents.reduce((n, d) => n + d.moves.length, 0);
    if (files === 0) {
      if (!options.quiet || plan.skipped.length > 0) this.reportMoves(plan, 0, [], [], docPath, options.quiet);
      return 0;
    }
    if (docPath === null) {
      const confirmed = await askConfirm(this.app, {
        title: "Move comment files to match the settings?",
        body: moveConfirmBody(plan, this.pathSettings()),
        confirm: `Move ${files} file${files === 1 ? "" : "s"}`,
        warning: false,
      });
      if (!confirmed) return 0;
    }
    let moved = 0;
    const failed: string[] = [];
    const didMove = new Set<string>();
    for (const d of plan.documents) {
      // Checked again just before: a sync may have written a file there since.
      const taken = d.moves.find((m) => exists(m.to));
      if (taken) {
        plan.skipped.push({ doc: d.doc, reason: `${taken.to} already exists, so ${taken.from} was not moved there` });
        continue;
      }
      for (const m of d.moves) {
        const file = this.app.vault.getAbstractFileByPath(normalizePath(m.from));
        if (!(file instanceof TFile)) continue;
        // A comment file is checked again as it is now: still this document's.
        if (
          isThreadId(file.basename) &&
          (await this.ownershipOf(file, file.basename, d.doc)).kind !== "owned"
        ) {
          failed.push(m.from);
          continue;
        }
        try {
          await this.ensureFolder(dirname(m.to));
          await this.app.vault.rename(file, normalizePath(m.to));
          didMove.add(m.from);
          moved++;
        } catch (err) {
          console.error(`VF Comments: moving ${m.from} to ${m.to} failed`, err);
          failed.push(m.from);
        }
      }
      const byThread = new Map<string, Array<{ from: string; to: string }>>();
      for (const r of d.entryLinks) byThread.set(r.thread, [...(byThread.get(r.thread) ?? []), r]);
      for (const [path, rewrites] of byThread) {
        const file = this.app.vault.getAbstractFileByPath(normalizePath(path));
        if (!(file instanceof TFile)) continue;
        try {
          await this.app.vault.process(file, (t) =>
            this.ownershipOfText(file.path, t, file.basename, d.doc).kind === "owned"
              ? rewriteEntryLinks(t, rewrites)
              : t,
          );
        } catch (err) {
          console.error(`VF Comments: updating the links in ${path} failed`, err);
          failed.push(path);
        }
      }
    }
    for (const [doc, relinks] of plan.relinks) {
      if (doc === options.relinkSkip) continue;
      // Only links to files that did move: a skipped or failed one stays put.
      const live = relinks.filter(({ thread }) => didMove.has(thread));
      if (live.length === 0) continue;
      try {
        if (!(await this.editDocument(doc, (t) => live.flatMap(({ id, link }) => relinkEdits(t, id, link)))))
          failed.push(doc);
      } catch (err) {
        console.error(`VF Comments: updating comment links in ${doc} failed`, err);
        failed.push(doc);
      }
    }
    const trashed = await this.trashEmptiedFolders(plan.emptied);
    this.reportMoves(plan, moved, trashed, failed, docPath, options.quiet);
    this.paneView()?.requestReload();
    return moved;
  }

  /**
   * Trash each of `folders` (deepest first) that is empty now and is a
   * comments folder or inside one (`mayTrashEmptiedFolder`). A folder of
   * the vault's own is never trashed, even when a move emptied it.
   */
  private async trashEmptiedFolders(folders: string[]): Promise<string[]> {
    const out: string[] = [];
    for (const path of folders) {
      if (!mayTrashEmptiedFolder(path, this.settings.threadsFolder)) continue;
      const folder = this.app.vault.getAbstractFileByPath(normalizePath(path));
      if (!(folder instanceof TFolder) || folder.isRoot() || folder.children.length > 0) continue;
      if (!(await this.folderEmptyOnDisk(folder.path))) continue;
      try {
        await this.app.fileManager.trashFile(folder);
        out.push(path);
      } catch (err) {
        console.warn(`VF Comments: could not move the empty folder ${path} to the trash`, err);
      }
    }
    return out;
  }

  /**
   * True when the folder holds nothing on disk, hidden files included
   * (\`isEmptyOnDisk\`): Obsidian's index does not list dot-files, so a folder
   * holding only \`.git/\` or \`.env\` looks empty to it.
   */
  private async folderEmptyOnDisk(path: string): Promise<boolean> {
    try {
      return isEmptyOnDisk(await this.app.vault.adapter.list(normalizePath(path)));
    } catch {
      return false;
    }
  }

  /**
   * How many documents have comment files outside the folder the settings
   * give them, with one for an example. Read from Obsidian's index (each
   * file's `doc:`), so it is cheap enough to show in the settings.
   */
  misplacedCommentFiles(): { documents: number; example: { doc: string; folder: string } | null } {
    const settings = this.pathSettings();
    const docs = new Set<string>();
    let example: { doc: string; folder: string } | null = null;
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!isThreadId(file.basename) || !isInCommentsFolder(file.path, this.settings.threadsFolder)) continue;
      const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
      if (frontmatter?.thread !== file.basename) continue;
      const doc: unknown = frontmatter?.doc;
      if (typeof doc !== "string" || doc === "") continue;
      if (dirname(file.path) === threadsDirFor(doc, settings)) continue;
      // A comment whose document is gone cannot be moved; Repair is its fix.
      if (!(this.app.vault.getAbstractFileByPath(normalizePath(doc)) instanceof TFile)) continue;
      docs.add(doc);
      example ??= { doc, folder: dirname(file.path) };
    }
    return { documents: docs.size, example };
  }

  /** After the folder setting changed: offer to move the files that are now elsewhere. */
  offerMoveAfterSettingChange(): void {
    const { documents } = this.misplacedCommentFiles();
    if (documents === 0) return;
    const notice = new Notice(
      createFragment((f) => {
        f.appendText(
          `VF Comments: the comment files of ${documents} document${documents === 1 ? " are" : "s are"} not where the new setting puts them. (They still work where they are.) `,
        );
        const button = f.createEl("button", { text: "Move them now…" });
        button.addEventListener("click", () => {
          notice.hide();
          void this.moveCommentFiles(null);
        });
      }),
      20000,
    );
  }

  /**
   * The Excluded files entry that covers the comments folder: the folder
   * itself when it sits at the vault root, else a pattern matching a folder
   * of that name anywhere.
   */
  commentsExcludeFilter(): string {
    return excludedFilesEntry(this.pathSettings());
  }

  /** Obsidian's Excluded files, every entry kept; null when they cannot be read, and then they are never written. */
  private excludedFilters(): unknown[] | null {
    try {
      return readExcludedFilters((this.app.vault as unknown as { getConfig(key: string): unknown }).getConfig("userIgnoreFilters"));
    } catch {
      return null;
    }
  }

  /** True when this vault had no saved settings at start-up: the plugin is new here. */
  private newVault = false;
  /** The Excluded files entry for the comments folder as of the last save (followExcludedEntry). */
  private lastExcludedEntry: string | null = null;

  /**
   * Comment files are hidden from search, the quick switcher and the graph
   * by default. In a new vault the comments folder goes into Obsidian's
   * Excluded files at once, with a notice saying so; in a vault that already
   * had the plugin, a notice offers it once instead, since that would change
   * a setting of the user's. Either way it happens once per vault, and the
   * "Hide comment files from search" switch changes it later.
   */
  private async offerToHideCommentFiles(): Promise<void> {
    if (this.settings.hideFilesOffered) return;
    this.settings.hideFilesOffered = true;
    await this.saveSettings();
    if (this.commentsExcluded()) return;
    if (this.newVault) {
      if (this.setCommentsExcluded(true))
        new Notice(
          "VF Comments: comment files are hidden from search, the quick switcher and the graph. “Search comments” still finds them. (Settings → VF Comments → Hide comment files from search.)",
          10000,
        );
      return;
    }
    const notice = new Notice(
      createFragment((f) => {
        f.appendText(
          "VF Comments: hide comment files from search, the quick switcher and the graph? This adds the comments folder to Obsidian's Excluded files. “Search comments” still finds them.",
        );
        const row = f.createDiv({ cls: "vf-comments-notice-buttons" });
        row.createEl("button", { text: "Hide them", cls: "mod-cta" }).addEventListener("click", () => {
          this.setCommentsExcluded(true);
          notice.hide();
        });
        row.createEl("button", { text: "Not now" }).addEventListener("click", () => notice.hide());
      }),
      0,
    );
  }

  /**
   * When the folder settings change, an Excluded files entry the plugin wrote
   * for the old folder is swapped for the new one, so hiding follows the
   * comment files rather than going stale.
   */
  private followExcludedEntry(): void {
    const now = this.commentsExcludeFilter();
    const was = this.lastExcludedEntry;
    this.lastExcludedEntry = now;
    if (was === null || sameExcludedEntry(was, now)) return;
    const filters = this.excludedFilters();
    if (!filters?.some((f) => isExcludedEntry(f, was))) return;
    const rest = filters.filter((f) => !isExcludedEntry(f, was) && !isExcludedEntry(f, now));
    try {
      (this.app.vault as unknown as { setConfig(key: string, value: unknown): void }).setConfig("userIgnoreFilters", [...rest, now]);
    } catch (err) {
      console.error("VF Comments: could not update Obsidian's Excluded files", err);
    }
  }

  /** True when this vault's .claude/settings.local.json runs the Claude Code helper (desktop only). */
  claudeHelperOn(): Promise<boolean> {
    return claudeHelperOn(this.app);
  }

  /** Hide comment files from Claude Code's @ file picker in this vault, or stop (src/obsidian/claude-helper.ts). */
  async setClaudeHelper(on: boolean): Promise<boolean> {
    const result = await setClaudeHelper(this.app, on, this.settings.threadsFolder);
    if (result.notice) new Notice(`VF Comments: ${result.notice}`);
    return result.changed;
  }

  /** True when Obsidian's Excluded files hold the entry for the comments folder. */
  commentsExcluded(): boolean {
    const filter = this.commentsExcludeFilter();
    return this.excludedFilters()?.some((f) => isExcludedEntry(f, filter)) ?? false;
  }

  /** Add the comments folder to Obsidian's Excluded files, or take it out. False when Obsidian refused. */
  setCommentsExcluded(on: boolean): boolean {
    const filter = this.commentsExcludeFilter();
    const filters = this.excludedFilters();
    if (filters === null) {
      new Notice("VF Comments: could not read Obsidian's Excluded files, so they were left as they are; add the comments folder in Settings → Files and links instead.");
      return false;
    }
    const rest = filters.filter((f) => !isExcludedEntry(f, filter));
    try {
      (this.app.vault as unknown as { setConfig(key: string, value: unknown): void }).setConfig(
        "userIgnoreFilters",
        on ? [...rest, filter] : rest,
      );
      return true;
    } catch (err) {
      console.error("VF Comments: could not change Obsidian's Excluded files", err);
      new Notice("VF Comments: Obsidian did not accept the change to Excluded files; add the comments folder in Settings → Files and links instead.");
      return false;
    }
  }

  /** The closing notice of a move: what moved, what was skipped and why. */
  private reportMoves(
    plan: MovePlan,
    moved: number,
    trashed: string[],
    failed: string[],
    docPath: string | null,
    quiet = false,
  ): void {
    if (quiet && plan.skipped.length === 0 && failed.length === 0) return;
    const parts: string[] = [];
    if (moved > 0) {
      const docs = plan.documents.length - plan.skipped.filter((s) => plan.documents.some((d) => d.doc === s.doc)).length;
      parts.push(`Moved ${moved} comment file${moved === 1 ? "" : "s"} of ${docs} document${docs === 1 ? "" : "s"} to where the settings put them.`);
    } else if (plan.skipped.length === 0 && failed.length === 0)
      parts.push(
        docPath === null
          ? "Every comment file is already where the settings put it."
          : "This document's comment files are already where the settings put them.",
      );
    if (trashed.length > 0) parts.push(`${trashed.length} emptied folder${trashed.length === 1 ? "" : "s"} moved to the trash.`);
    if (plan.sharedAttachments.length > 0)
      parts.push(`Left where they are, as comments on several documents or other notes use them: ${plan.sharedAttachments.join(", ")}.`);
    if (plan.skipped.length > 0)
      parts.push(`Not moved: ${plan.skipped.map((s) => `${s.doc} (${s.reason})`).join("; ")}.`);
    if (failed.length > 0) parts.push(`Could not write ${failed.join(", ")}.`);
    new Notice(`VF Comments: ${parts.join(" ")}`, plan.skipped.length > 0 || failed.length > 0 ? 20000 : 8000);
  }

  /**
   * Start a comment on the drawing in view: about the drawing as a whole, or
   * (`withBubble`) with a bubble dropped on what is selected, else at
   * `fallback`. The comment file is written first, so a bubble that cannot be
   * placed still leaves the comment, listed as about the whole drawing.
   */
  async commentOnDrawing(
    withBubble: boolean,
    fallback: BubbleFallback,
  ): Promise<void> {
    const docPath = this.drawingInView();
    if (!docPath) return;
    if (withBubble && !this.canPlaceBubbles(docPath)) return;
    const author = await this.ensureAuthor();
    if (!author) return;
    const made = await this.writeQuotelessComment(docPath, author);

    if (withBubble) {
      const placed = await this.drawings.placeBubble(
        docPath,
        made.id,
        made.threadPath,
        fallback,
      );
      if (!placed)
        new Notice(
          "VF Comments: the bubble could not be placed. The comment is made, about the drawing as a whole; “Place a bubble” is in its … menu.",
        );
    }
    await this.openThreadOn(docPath, made.id);
  }

  /** The drawing in view (or last in view, when the pane has focus); a notice and null when there is none. */
  private drawingInView(): string | null {
    const docPath =
      this.activeDocumentPath() ??
      this.recentDocumentPath();
    const file = docPath ? this.app.vault.getAbstractFileByPath(docPath) : null;
    if (!docPath || !(file instanceof TFile) || !this.isDrawing(docPath)) {
      new Notice(
        "VF Comments: open a drawing first; this comments on a drawing.",
      );
      return null;
    }
    return docPath;
  }

  /** Write a new, empty comment on a drawing or a document as a whole. */
  private async writeQuotelessComment(
    docPath: string,
    author: string,
    placed: { at: PdfPoint; pdf: string | null } | null = null,
  ): Promise<{ id: string; threadPath: string }> {
    const now = new Date();
    const threadsDir = await this.chooseThreadsDir(docPath);
    const taken = new Set(this.threadFileNamesIn(threadsDir));
    for (const { thread } of await this.threadsNaming(docPath))
      taken.add(thread.id);
    if (!this.isDrawing(docPath) && mayReadDocumentText(docPath))
      for (const id of threadIdsIn((await this.documentText(docPath)) ?? "")) taken.add(id);
    const id = makeThreadId(now, taken, undefined, this.idOptions(null));
    const threadPath = joinPath(threadsDir, `${id}.md`);
    const thread: Thread = {
      id,
      doc: docPath,
      anchor: { exact: "" },
      opened: formatDateTime(now),
      by: author,
      state: "open",
      entries: [],
    };
    if (placed) {
      thread.at = placed.at;
      if (placed.pdf) thread.pdf = placed.pdf;
    }
    await this.ensureFolder(dirname(threadPath));
    await this.app.vault.create(threadPath, serializeThread(thread));
    return { id, threadPath };
  }

  /** True while `docPath` waits for the click that places a bubble. */
  isPlacingBubble(docPath: string | null): boolean {
    return docPath !== null && (this.drawings.pickingOn() === docPath || this.pdfs.pickingOn() === docPath);
  }

  /** True when `docPath` is a PDF open with a viewer that bubbles can be placed on. */
  canPlacePdfBubbles(docPath: string | null): boolean {
    return docPath !== null && this.pdfs.canPlace(docPath);
  }

  /**
   * Comment on a PDF: as a whole (`at` null), or pinned to a point on a page.
   * Only the comment's file is written; the PDF never is.
   */
  async commentOnPdf(docPath: string, at: PdfPoint | null, author: string | null = null): Promise<void> {
    const name = author ?? (await this.ensureAuthor());
    if (!name) return;
    const made = await this.writeQuotelessComment(
      docPath,
      name,
      at ? { at, pdf: this.pdfs.fingerprint(docPath) } : null,
    );
    if (at) await this.pdfs.refresh(docPath);
    await this.openThreadOn(docPath, made.id);
  }

  /** The bubbles to draw on a PDF: its comments that were placed on a page. */
  private async pdfPinsFor(docPath: string): Promise<PdfPin[]> {
    const pins: PdfPin[] = [];
    for (const { thread } of await this.threadsNaming(docPath))
      if (thread.at) pins.push({ id: thread.id, at: thread.at, resolved: thread.state === "resolved" });
    return pins;
  }

  /**
   * A PDF's comments: the comment files that name it, each placed on a page
   * (it has an \`at:\`) or about the PDF as a whole. As a drawing's, none is
   * ever orphaned or unanchored, and the PDF is never read or written.
   */
  private async loadPdfThreads(docPath: string): Promise<ThreadListing> {
    const listing: ThreadListing = {
      cards: [],
      missing: [],
      notCommentFiles: [],
      orphans: [],
      headings: [],
      pdf: true,
    };
    const current = this.pdfs.fingerprint(docPath);
    const pins: PdfPin[] = [];
    for (const { file, thread } of await this.threadsNaming(docPath, listing.notCommentFiles)) {
      if (thread.at) pins.push({ id: thread.id, at: thread.at, resolved: thread.state === "resolved" });
      listing.cards.push({
        thread,
        file,
        listedFor: docPath,
        anchorFound: null,
        ambiguous: false,
        range: null,
        fallbackOffset: null,
        heading: null,
        definitionMissing: false,
        markerMissing: false,
        pdf: {
          at: thread.at ?? null,
          changed: pdfChanged(thread.pdf, current),
          viewer: this.pdfs.canPlace(docPath),
        },
      });
    }
    this.pdfs.setPins(docPath, pins);
    listing.cards.sort((x, y) => {
      if (x.thread.state !== y.thread.state) return x.thread.state === "open" ? -1 : 1;
      const px = x.thread.at?.page ?? 0;
      const py = y.thread.at?.page ?? 0;
      if (px !== py) return px - py;
      return x.thread.opened.localeCompare(y.thread.opened) || x.file.stat.ctime - y.file.stat.ctime;
    });
    return listing;
  }

  /** Bring the PDF forward and, when the comment has a bubble, scroll to it and select it. */
  private async revealPdfBubble(docPath: string, id: string): Promise<void> {
    const leaf = this.documentLeafFor(docPath, [PDF_VIEW_TYPE]);
    if (leaf) {
      await this.revealDocumentLeaf(leaf);
    } else {
      const file = this.app.vault.getAbstractFileByPath(docPath);
      if (!(file instanceof TFile)) {
        new Notice(`VF Comments: cannot open ${docPath}`);
        return;
      }
      await this.app.workspace.getLeaf(false).openFile(file);
      this.pdfs.watch();
      await this.pdfs.refresh(docPath);
    }
    this.pdfs.showBubble(docPath, id);
  }

  /** Make the open PDF wait for the click that places a new comment's bubble; pressing again stops the wait. */
  private placePdfBubble(docPath: string): void {
    if (this.pdfs.pickingOn() === docPath) {
      this.pdfs.cancelPick();
      return;
    }
    if (!this.pdfs.canPlace(docPath)) {
      new Notice(
        "VF Comments: bubbles need the PDF open in Obsidian's PDF viewer. A comment on the PDF as a whole needs nothing.",
      );
      return;
    }
    void (async () => {
      // Asked before the wait, so the click is the last step.
      const author = await this.ensureAuthor();
      if (!author) return;
      const started = this.pdfs.startPick(docPath, {
        onPoint: (point) => {
          this.refreshPane();
          void this.commentOnPdf(docPath, point, author);
        },
        onBubble: (id) => {
          this.refreshPane();
          void this.openThreadOn(docPath, id);
        },
        onCancel: () => this.refreshPane(),
      });
      if (!started) new Notice("VF Comments: the bubble could not be placed.");
      this.refreshPane();
    })();
  }

  /**
   * Place a bubble by clicking where it goes: a new comment's (no `card`) or
   * an existing comment's. The drawing waits for one click; nothing is written
   * until it comes, so Esc or switching away leaves nothing behind. Pressing
   * it again while the drawing waits stops the wait. A click on an existing
   * bubble opens that bubble's comment instead.
   */
  async placeCommentBubble(
    card: ThreadCard | null,
    docPath: string | null,
  ): Promise<void> {
    const pdfPath = docPath ?? this.documentInFocus();
    if (!card && pdfPath && this.isPdf(pdfPath)) {
      this.placePdfBubble(pdfPath);
      return;
    }
    const path = card ? (docPath ?? card.thread.doc) : (docPath ?? this.drawingInView());
    if (!path) return;
    if (this.isPlacingBubble(path)) {
      this.drawings.cancelPick();
      return;
    }
    if (!this.canPlaceBubbles(path)) return;
    // Asked before the wait, so the click is the last step.
    const author = card ? null : await this.ensureAuthor();
    if (!card && !author) return;

    const refused = this.drawings.startPick(path, {
      onPoint: (point) => void this.bubbleAtPoint(path, card, author, point),
      onBubble: (id) => {
        this.refreshPane();
        void this.openThreadOn(path, id);
      },
      onCancel: () => this.refreshPane(),
    });
    if (refused === "view-mode") {
      new Notice(
        "VF Comments: the drawing is in view mode. Turn view mode off to place a bubble.",
      );
      return;
    }
    if (refused) {
      new Notice("VF Comments: the bubble could not be placed.");
      return;
    }
    this.refreshPane();
  }

  private async bubbleAtPoint(
    docPath: string,
    card: ThreadCard | null,
    author: string | null,
    point: Point,
  ): Promise<void> {
    this.refreshPane();
    let id: string;
    let threadPath: string;
    let resolved = false;
    if (card) {
      id = card.thread.id;
      threadPath = card.file.path;
      resolved = card.thread.state === "resolved";
    } else {
      if (!author) return;
      ({ id, threadPath } = await this.writeQuotelessComment(docPath, author));
    }
    const placed = await this.drawings.placeBubble(
      docPath,
      id,
      threadPath,
      point,
      resolved,
    );
    if (!placed)
      new Notice(
        card
          ? "VF Comments: the bubble could not be placed."
          : "VF Comments: the bubble could not be placed. The comment is made, about the drawing as a whole; “Place a bubble” is in its … menu.",
      );
    await this.openThreadOn(docPath, id);
  }

  /** Say what is in the way of a bubble on `docPath`; true when one can be placed. */
  private canPlaceBubbles(docPath: string): boolean {
    if (!this.drawings.available()) {
      new Notice(
        "VF Comments: bubbles need the Excalidraw plugin, which is not enabled in this vault. A comment on the drawing as a whole needs nothing.",
      );
      return false;
    }
    if (!this.drawings.viewFor(docPath)) {
      new Notice(
        "VF Comments: open the drawing as a drawing (not as Markdown) to work with its bubbles.",
      );
      return false;
    }
    const unpairable = this.drawings.unpairableTextIds(docPath) ?? [];
    if (unpairable.length > 0) {
      new Notice(
        `VF Comments: no bubble placed. ${unpairable.length} text(s) in this drawing have ids that are not ${PAIRABLE_ID_LENGTH} characters long (for example “${unpairable[0]}”), and adding any element with a normal id would make the drawing reopen with those texts merged into one. Rename the ids first; a comment on the drawing as a whole is safe.`,
        12000,
      );
      return false;
    }
    return true;
  }

  /** Take a comment's bubble off the drawing; the comment stays, about the drawing as a whole. */
  async removeBubble(id: string, docPath: string | null): Promise<void> {
    if (!docPath || !this.canPlaceBubbles(docPath)) return;
    await this.drawings.removeBubble(docPath, id);
  }

  /** Bring the drawing forward and, when the comment has a bubble, select it and bring it into view. */
  private async revealBubble(docPath: string, id: string): Promise<void> {
    const leaf = this.documentLeafFor(docPath, ["excalidraw", "markdown"]);
    if (leaf) {
      await this.revealDocumentLeaf(leaf);
    } else {
      const file = this.app.vault.getAbstractFileByPath(docPath);
      if (!(file instanceof TFile)) {
        new Notice(`VF Comments: cannot open ${docPath}`);
        return;
      }
      await this.app.workspace.getLeaf(false).openFile(file);
    }
    this.drawings.showBubble(docPath, id);
  }

  async loadThreadsFor(docPath: string): Promise<ThreadListing> {
    if (this.isPdf(docPath)) return this.loadPdfThreads(docPath);
    if (this.isDrawing(docPath)) return this.loadDrawingThreads(docPath);
    const text = await this.documentText(docPath);
    const listing: ThreadListing = {
      cards: [],
      missing: [],
      notCommentFiles: [],
      orphans: [],
      headings: [],
    };
    if (text === null) return listing;
    const stripped = stripMarkers(text);
    const strippedText = stripped.text;
    const headings = findHeadings(text);
    listing.headings = headings;
    // Document highlighting off: no heading is an item, so none is marked,
    // counted or walked.
    listing.items = this.settings.highlightHeadings
      ? findReviewItems(text, headings, this.reviewItemRules(), {
          now: () => performance.now(),
          ms: MATCH_BUDGET_MS,
          onOverrun: (pattern) => this.warnSlowPattern(pattern),
        })
      : [];

    const unmarked = new Set(definitionsWithoutReference(text));
    // Where each thread's marker is, read only when some passage is not found.
    let markerOffsets: Map<string, number> | null = null;
    const markers = () => (markerOffsets ??= firstMarkers(findReferences(text)));
    const makeCard = (
      thread: Thread,
      file: TFile,
      definitionMissing: boolean,
    ): ThreadCard => {
      // A comment on the document as a whole has no passage, marker or place:
      // its definition line, when there is one, has no marker by design.
      if (isWholeDocumentThread(thread))
        return {
          thread,
          file,
          listedFor: docPath,
          anchorFound: null,
          ambiguous: false,
          range: null,
          fallbackOffset: null,
          heading: null,
          definitionMissing: false,
          markerMissing: false,
          wholeDocument: true,
        };
      // The recorded line breaks a tie between identical passages, and stands
      // in for the passage when it is gone.
      const lineOffset = thread.line ? offsetOfLine(text, thread.line) : null;
      const hit = findAnchor(
        strippedText,
        thread.anchor,
        lineOffset === null ? undefined : stripped.toStripped(lineOffset),
      );
      let range = hit
        ? {
            from: stripped.toOriginal(hit.from, "start"),
            to: stripped.toOriginal(hit.to, "end"),
          }
        : null;
      // The words were edited but the marker is still there: the passage is
      // what now stands before the marker (src/core/edited-passage.ts). The
      // comment file keeps the original wording; nothing is rewritten.
      const edited =
        hit === null && thread.anchor.exact
          ? findEditedPassage(stripped, markers(), thread.id, thread.anchor)
          : null;
      if (edited) range = edited.range;
      const fallbackOffset = range ? null : (edited?.markerAt ?? lineOffset);
      const at = range?.from ?? fallbackOffset;
      const headingIndex = at === null ? -1 : headingIndexAt(headings, at);
      return {
        thread,
        file,
        listedFor: docPath,
        anchorFound: hit !== null || edited !== null,
        passageEdited: edited !== null,
        ambiguous: hit?.ambiguous ?? false,
        range,
        fallbackOffset,
        heading: headingIndex === -1 ? null : headings[headingIndex],
        definitionMissing,
        markerMissing: unmarked.has(thread.id),
      };
    };
    const addCard = (thread: Thread, file: TFile, definitionMissing: boolean) =>
      listing.cards.push(makeCard(thread, file, definitionMissing));

    // A file is listed as a comment only when the ownership rule says it is
    // one (src/core/ownership.ts): this document's, or another's by a stale
    // doc: line. Anything else a link leads to is named, never a card.
    const listable = async (file: TFile, id: string): Promise<Thread | { notComment: string } | null> => {
      const body = await this.app.vault.cachedRead(file);
      const verdict = this.ownershipOfText(file.path, body, id, docPath);
      if (verdict.kind === "not-a-comment-file")
        return { notComment: notCommentFileText(verdict.reason, this.settings.threadsFolder) };
      return parseThread(body);
    };
    for (const def of findDefinitions(text)) {
      // A link that leads nowhere (the document moved across folder depth and
      // nobody rewrote it) still finds its thread by id; the card says the
      // link needs repair rather than listing the comment as missing. So does
      // a link to a file that is not the comment's.
      const linked = def.link ? this.resolveThreadFile(docPath, def.link) : null;
      let file: TFile | null = null;
      let thread: Thread | null = null;
      let rejected: { path: string; why: string } | null = null;
      if (linked) {
        const found = await listable(linked, def.id);
        if (found && "notComment" in found) rejected = { path: linked.path, why: found.notComment };
        else if (found) [file, thread] = [linked, found];
      }
      if (!file) {
        const byId = await this.findThreadFileById(docPath, def.id);
        const found = byId ? await listable(byId, def.id) : null;
        if (byId && found && !("notComment" in found)) [file, thread] = [byId, found];
      }
      if (!file || !thread) {
        if (rejected) listing.notCommentFiles?.push({ id: def.id, ...rejected });
        else listing.missing.push({ id: def.id, link: def.link });
        continue;
      }
      const card = makeCard(thread, file, false);
      if (def.link !== null && !this.sameLink(docPath, def.link, this.linkFor(docPath, file)))
        card.linkStale = true;
      listing.cards.push(card);
    }

    // A marker whose definition line is gone (deleted, or undone on its own
    // before 0.5.0) still has its comment file: show it, flagged, so the
    // comment is never silently absent from the pane.
    for (const id of referencesWithoutDefinition(text)) {
      const file = await this.findThreadFileById(docPath, id);
      const found = file ? await listable(file, id) : null;
      const thread = found && !("notComment" in found) ? found : null;
      if (!file || !thread) {
        listing.missing.push({ id, link: null });
        continue;
      }
      addCard(thread, file, true);
    }

    // A comment whose doc: names another path: a duplicate of that document
    // (the other one still links to it), or a move Obsidian did not follow.
    // The vault is read once for all of them, and only when there are any.
    const texts: VaultTexts = new Map();
    for (const card of listing.cards) {
      if (card.thread.doc === docPath) continue;
      card.home = await this.homeOf(docPath, card);
      // A stale doc: that other documents link to as well (a duplicate, then
      // a move Obsidian did not see): Repair will not guess who owns it.
      if (card.home !== "copy") {
        const plan = await this.repairPlanFor(docPath, card, texts);
        if (plan.kind === "refuse-shared") card.sharedWith = plan.others;
      }
    }

    // Comment files of this document that nothing in it points at: left by an
    // undo, or by deleting the commented text along with its marker and line.
    // A thread folder can be shared, so only files naming this document count.
    // They are found by their doc: wherever they sit, as a drawing's are, so
    // neither a rename nor a change to the folder settings loses one. A
    // comment on the whole document is found the same way and is never an
    // orphan: a writer that may not edit the document leaves no line in it.
    const listed = new Set(listing.cards.map((c) => c.file.path));
    const ids = threadIdsIn(text);
    const outside: NotCommentFile[] = [];
    const naming = await this.threadsNaming(docPath, outside);
    const named = new Set(listing.notCommentFiles?.map((n) => n.path));
    for (const n of outside) if (!named.has(n.path)) listing.notCommentFiles?.push(n);
    for (const { file, thread } of naming) {
      if (listed.has(file.path) || ids.has(thread.id)) continue;
      if (isWholeDocumentThread(thread)) {
        listing.cards.push(makeCard(thread, file, false));
        listed.add(file.path);
      } else listing.orphans.push(makeCard(thread, file, true));
    }
    listing.orphans.sort((x, y) =>
      x.thread.opened.localeCompare(y.thread.opened),
    );

    listing.cards.sort((x, y) => {
      if (x.thread.state !== y.thread.state)
        return x.thread.state === "open" ? -1 : 1;
      return x.thread.opened.localeCompare(y.thread.opened);
    });
    return listing;
  }

  /** Whose comment `card` is, seen from `docPath` (src/core/thread-home.ts). */
  private async homeOf(
    docPath: string,
    card: ThreadCard,
  ): Promise<ThreadHome> {
    const other = card.thread.doc;
    const exists =
      this.app.vault.getAbstractFileByPath(normalizePath(other)) instanceof TFile;
    let links = false;
    if (exists) {
      const text = await this.documentText(other);
      links =
        text !== null &&
        linksToThread(
          text,
          card.thread.id,
          // A link that leads nowhere still counts: the document doc: names
          // has its definition for the thread, its link merely stale, and it
          // finds the thread by id. Only a link to another file does not.
          (link) => {
            const target = this.resolveThreadFile(other, link);
            return target === null || target.path === card.file.path;
          },
        );
    }
    return threadHome(docPath, other, { exists, linksToThread: links });
  }

  /**
   * The comment file for a thread id that the document does not link to: the
   * file named for the id whose `doc:` is this document, in the document's own
   * comment folders first, then anywhere in the vault. Ids repeat across
   * documents (two documents can each have a `t-…-answer-2`), so a file that
   * names another document is never taken.
   */
  private async findThreadFileById(
    docPath: string,
    id: string,
  ): Promise<TFile | null> {
    const nearby = this.threadFilesIn(
      threadsDirFor(docPath, this.pathSettings()),
    ).filter((f) => f.basename === id);
    const anywhere = this.app.vault
      .getMarkdownFiles()
      .filter((f) => f.basename === id);
    const seen = new Set<string>();
    const candidates = [];
    for (const file of [...nearby, ...anywhere]) {
      if (seen.has(file.path)) continue;
      seen.add(file.path);
      if (!isInCommentsFolder(file.path, this.settings.threadsFolder)) continue;
      const thread = parseThread(await this.app.vault.cachedRead(file));
      if (!thread || thread.id !== id) continue;
      candidates.push({
        file,
        doc: thread.doc,
        docExists:
          this.app.vault.getAbstractFileByPath(normalizePath(thread.doc)) instanceof TFile,
      });
    }
    return pickThreadFileById(docPath, candidates);
  }

  /** The link a definition line of `docPath` should carry to comment file `file`. */
  private linkFor(docPath: string, file: TFile): string {
    return encodeLinkPath(relativePath(docPath, file.path));
  }

  /**
   * True when two definition links of `docPath` lead to the same file, read
   * as paths relative to its folder (so `./x.md`, `x.md` and `x%20y` spellings
   * of one path are the same link).
   */
  private sameLink(docPath: string, a: string, b: string): boolean {
    const at = (link: string) =>
      normalizePath(resolveRelative(docPath, decodeLinkPath(link)));
    return at(a) === at(b);
  }

  /**
   * Every document that links to `card`'s comment file (`docPath` always
   * included), each with whether its link leads there strictly, as a path
   * relative to its own folder. Read from the files, not Obsidian's link
   * index, which also counts a link resolved by file name alone.
   */
  private async threadLinkers(
    docPath: string,
    card: ThreadCard,
    texts: VaultTexts,
  ): Promise<ThreadLinker[]> {
    const id = card.thread.id;
    const out: ThreadLinker[] = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (isThreadId(file.basename)) continue;
      let text = texts.get(file.path);
      if (text === undefined) {
        text =
          file.path === docPath
            ? await this.documentText(file.path)
            : await this.app.vault.cachedRead(file);
        texts.set(file.path, text);
      }
      if (text === null || !text.includes(id)) continue;
      const defs = findDefinitions(text).filter((d) => d.id === id);
      const strict = defs.some(
        (d) =>
          d.link !== null &&
          normalizePath(resolveRelative(file.path, decodeLinkPath(d.link))) ===
            card.file.path,
      );
      // A definition whose link leads nowhere counts for the document the
      // thread's doc: names: that document finds it by id.
      const links =
        file.path === docPath ||
        strict ||
        defs.some((d) => {
          if (d.link === null) return false;
          const target = this.resolveThreadFile(file.path, d.link);
          return target
            ? target.path === card.file.path
            : file.path === card.thread.doc;
        });
      if (links) out.push({ doc: file.path, strict });
    }
    return out;
  }

  /** What Repair would do to `card` from `docPath` (src/core/thread-home.ts). */
  private async repairPlanFor(docPath: string, card: ThreadCard, texts: VaultTexts) {
    const text = (await this.documentText(docPath)) ?? "";
    const def = findDefinitions(text).find((d) => d.id === card.thread.id);
    const home =
      card.thread.doc === docPath
        ? "own"
        : (card.home ?? (await this.homeOf(docPath, card)));
    return repairPlan({
      docPath,
      threadDoc: card.thread.doc,
      home,
      linkers:
        card.thread.doc === docPath || home === "copy"
          ? []
          : await this.threadLinkers(docPath, card, texts),
      writtenLink: def?.link ?? null,
      expectedLink: this.linkFor(docPath, card.file),
      sameLink: (a, b) => this.sameLink(docPath, a, b),
    });
  }

  /** Put back the definition line of a comment whose marker has none. */
  async restoreDefinition(
    card: ThreadCard,
    docPath: string | null,
  ): Promise<void> {
    const path = docPath ?? card.thread.doc;
    const definition = this.definitionFor(card, path, card.thread.anchor.exact);
    await this.editDocument(path, (text) => {
      const ins = definitionInsertion(text, definition);
      return [{ from: ins.offset, to: ins.offset, text: ins.text }];
    });
  }

  /**
   * Put a comment's marker (and its definition line, when that is gone too)
   * back after the passage its anchor still finds. The anchor is not changed.
   * False when the passage is not in the document: then only a selection can
   * say where the comment belongs.
   */
  async restoreMarker(
    card: ThreadCard,
    docPath: string | null,
  ): Promise<boolean> {
    const path = docPath ?? card.thread.doc;
    if (!card.range || card.ambiguous) {
      new Notice(
        card.range
          ? "VF Comments: this comment's passage appears more than once and its surroundings no longer say which. Select the one it belongs on and use Move to the selection (in the card's … menu)."
          : "VF Comments: the passage this comment was on is not in the document. Select where it belongs and use Move to the selection (in the card's … menu).",
      );
      return false;
    }
    const anchor = card.thread.anchor;
    const line = card.thread.line;
    let restored = false;
    const edited = await this.editDocument(path, (text) => {
      // Re-find in the text being edited: the card's offsets are from the last
      // pane reload and the document may have moved on.
      const stripped = stripMarkers(text);
      const hit = findAnchor(
        stripped.text,
        anchor,
        line ? stripped.toStripped(offsetOfLine(text, line)) : undefined,
      );
      if (!hit || hit.ambiguous) return [];
      restored = true;
      return reattachEdits(
        text,
        stripped.toOriginal(hit.to, "end"),
        card.thread.id,
        this.definitionFor(card, path, anchor.exact),
        this.markerStyle(),
      ).edits;
    });
    if (!edited || !restored) {
      if (edited)
        new Notice(
          "VF Comments: the passage could not be told for certain any more; nothing was changed. Select where the comment belongs and use Move to the selection (in the card's … menu).",
        );
      return false;
    }
    // A short quote can sit in more than one place: show where the marker
    // went, so a wrong landing is seen at once and is one undo away.
    await this.revealAnchor(card, path);
    return true;
  }

  /**
   * Attach an orphaned comment file to the document again: on the editor's
   * selection when there is one, else after the passage its anchor still finds.
   */
  async reattachOrphan(
    card: ThreadCard,
    docPath: string | null,
  ): Promise<void> {
    const path = docPath ?? card.thread.doc;
    const view = await this.openDocument(path);
    if (!view) {
      new Notice(`VF Comments: cannot open ${path}`);
      return;
    }
    if (view.editor.somethingSelected()) {
      await this.reanchorToSelection(card, path, view.editor);
      return;
    }
    if (card.range && !card.ambiguous) {
      await this.restoreMarker(card, path);
      return;
    }
    new Notice(
      card.range
        ? "VF Comments: this comment's passage appears more than once. Select the one it belongs on, then re-attach."
        : "VF Comments: the passage this comment was on is not in the document. Select where it belongs, then re-attach.",
    );
  }

  /**
   * Move a comment file to the trash, wherever Obsidian's "Deleted files"
   * setting sends deleted files, with the images pasted into it that sit in the `_attachments`
   * folder beside it and that no other file links to. An image anywhere else
   * (Obsidian's attachment setting) is an ordinary attachment and stays.
   * After a confirmation that named the images (`named`, their paths), only
   * those go, so nothing goes that the reader was not shown.
   */
  private async trashThreadFile(card: ThreadCard, named?: ReadonlySet<string>): Promise<boolean> {
    // Checked again as the file is now, just before it goes.
    if (!(await this.stillOwned(card))) return false;
    const images = this.imagesTrashedWith(card).filter((f) => !named || named.has(f.path));
    await this.app.fileManager.trashFile(card.file);
    for (const image of images) {
      try {
        await this.app.fileManager.trashFile(image);
      } catch (err) {
        console.warn(`VF Comments: could not move ${image.path} to the trash`, err);
      }
    }
    return true;
  }

  /**
   * The images that go to the trash with a comment's file (see
   * attachmentsToTrash): only images, and never a file some comment is
   * about, even one kept in _attachments.
   */
  private imagesTrashedWith(card: ThreadCard): TFile[] {
    const candidates = this.imagesOnlyThisThreadUses(card.file);
    const commented = new Set([card.thread.doc, card.listedFor ?? ""]);
    const going = new Set(attachmentsToTrash(candidates.map((f) => f.path), commented));
    return candidates.filter((f) => going.has(f.path));
  }

  /** The paths of the images that go with a comment's file, for a confirmation to name. */
  private imagePathsTrashedWith(card: ThreadCard): string[] {
    return this.imagesTrashedWith(card).map((f) => f.path);
  }

  /**
   * Files in the thread's own `_attachments` folder that it links to and
   * nothing else does: not in Obsidian's link index, and not named in the
   * text of any other open editor (a link typed there may not be indexed yet).
   */
  private imagesOnlyThisThreadUses(threadFile: TFile): TFile[] {
    const folder = joinPath(dirname(threadFile.path), COMMENT_ATTACHMENTS_FOLDER) + "/";
    const resolved = this.app.metadataCache.resolvedLinks;
    const openTexts: string[] = [];
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (view instanceof MarkdownView && view.file?.path !== threadFile.path) openTexts.push(view.editor.getValue());
    }
    const out: TFile[] = [];
    for (const target of Object.keys(resolved[threadFile.path] ?? {})) {
      if (!target.startsWith(folder)) continue;
      const usedElsewhere = Object.entries(resolved).some(
        ([source, links]) => source !== threadFile.path && links[target] !== undefined,
      );
      if (usedElsewhere) continue;
      const name = target.slice(target.lastIndexOf("/") + 1);
      if (openTexts.some((text) => text.includes(name) || text.includes(encodeURI(name)))) continue;
      const file = this.app.vault.getAbstractFileByPath(target);
      if (file instanceof TFile) out.push(file);
    }
    return out;
  }

  /** Move an orphaned comment file to the trash. */
  async trashOrphan(card: ThreadCard): Promise<void> {
    if (!(await this.trashThreadFile(card))) return;
    new Notice(`VF Comments: ${card.thread.id} moved to the trash.`);
  }

  /**
   * Delete a comment, after asking: its marker and its link line leave the
   * document in one edit (one undo brings both back), and then its file goes
   * to the trash, or stays to be listed as orphaned when the setting says so.
   * Removing a whole thread a person no longer wants is not editing one (SPEC
   * rule 1); entries are never rewritten on the way.
   */
  async deleteComment(card: ThreadCard, docPath: string | null): Promise<void> {
    if (this.refuseOnCopy(card)) return;
    if (!(await this.stillOwned(card))) return;
    const path = docPath ?? card.thread.doc;
    const { id, entries } = card.thread;
    const keep = this.settings.keepFileOnDelete;
    const n = entries.length;
    const size = n === 0 ? "no replies" : n === 1 ? "1 reply" : `${n} replies`;
    if (card.drawing || card.pdf) {
      await this.deleteDrawingComment(card, path, size);
      return;
    }
    if (card.wholeDocument) {
      await this.deleteWholeDocumentComment(card, path, size);
      return;
    }
    const images = keep ? [] : this.imagePathsTrashedWith(card);
    const confirmed = await askConfirm(this.app, {
      title: "Delete this comment?",
      body: [
        `“${shorten(card.thread.anchor.exact, DELETE_QUOTE_MAX_CHARS)}” (${id}, ${size}).`,
        keep
          ? "Its marker and comment footnote are taken out of the document. Its file is kept (a setting) and will be listed under Orphaned comment files."
          : "Its marker and comment footnote are taken out of the document, and its file is moved to the trash.",
        `File: ${card.file.path}`,
        ...attachmentsTrashLines(images),
      ],
      confirm: "Delete comment",
    });
    if (!confirmed) return;
    if (!(await this.stillOwned(card))) return;
    const edited = await this.editDocument(path, (text) =>
      removalEdits(text, id),
    );
    if (!edited) return;
    if (keep) {
      new Notice(
        `VF Comments: ${id} removed from the document. Its file is kept, under Orphaned comment files.`,
      );
      return;
    }
    if (!(await this.trashThreadFile(card, new Set(images)))) return;
    new Notice(`VF Comments: ${id} deleted; its file is in the trash.`);
  }

  /**
   * Delete a comment on the whole document: its definition line, if it has
   * one, comes out of the document, and its file goes to the trash. As on a
   * drawing, the keep-the-file setting cannot apply: the file is found by its
   * `doc:`, so a kept file would still be the comment.
   */
  private async deleteWholeDocumentComment(
    card: ThreadCard,
    path: string,
    size: string,
  ): Promise<void> {
    const { id } = card.thread;
    const images = this.imagePathsTrashedWith(card);
    const confirmed = await askConfirm(this.app, {
      title: "Delete this comment?",
      body: [
        `A comment on the whole document (${id}, ${size}).`,
        "Its link line, if the document has one, is taken out, and its file is moved to the trash.",
        `File: ${card.file.path}`,
        ...attachmentsTrashLines(images),
        ...(this.settings.keepFileOnDelete
          ? [
              "The keep-the-file setting does not apply here: a kept file would still be the comment.",
            ]
          : []),
      ],
      confirm: "Delete comment",
    });
    if (!confirmed) return;
    if (!(await this.stillOwned(card))) return;
    const text = await this.documentText(path);
    if (text !== null && findDefinitions(text).some((d) => d.id === id))
      if (!(await this.editDocument(path, (doc) => removalEdits(doc, id)))) return;
    if (!(await this.trashThreadFile(card, new Set(images)))) return;
    new Notice(`VF Comments: ${id} deleted; its file is in the trash.`);
  }

  /**
   * Delete a comment on a drawing: its bubble comes off the drawing, then its
   * file goes to the trash. The keep-the-file setting cannot apply here: with
   * nothing in a drawing linking to a comment, a kept file would still be the
   * comment.
   */
  private async deleteDrawingComment(
    card: ThreadCard,
    path: string,
    size: string,
  ): Promise<void> {
    const { id } = card.thread;
    const placed = card.drawing?.placed === true;
    if (placed && !this.canPlaceBubbles(path)) return;
    const what = card.pdf ? "PDF" : "drawing";
    const images = this.imagePathsTrashedWith(card);
    const confirmed = await askConfirm(this.app, {
      title: "Delete this comment?",
      body: [
        `A comment on the ${what} (${id}, ${size}).`,
        placed
          ? "Its bubble is taken off the drawing, and its file is moved to the trash."
          : card.pdf?.at
            ? "Its file is moved to the trash, and its bubble goes with it. The PDF is not changed."
            : "Its file is moved to the trash.",
        `File: ${card.file.path}`,
        ...attachmentsTrashLines(images),
        ...(this.settings.keepFileOnDelete
          ? [
              `The keep-the-file setting does not apply to a ${what}: a kept file would still be the comment.`,
            ]
          : []),
      ],
      confirm: "Delete comment",
    });
    if (!confirmed) return;
    if (!(await this.stillOwned(card))) return;
    // The file first: if it cannot go, the bubble stays where it was placed,
    // rather than leaving a comment that has lost its place on the drawing.
    if (!(await this.trashThreadFile(card, new Set(images)))) return;
    if (placed) await this.drawings.removeBubble(path, id);
    if (card.pdf) await this.pdfs.refresh(path);
    new Notice(`VF Comments: ${id} deleted; its file is in the trash.`);
  }

  /**
   * Delete every comment on a document, after one confirmation: the
   * markers and link lines of its passage and whole-document threads leave
   * the document in one edit (one undo restores them all), a drawing's
   * bubbles come off, and the files go to the trash (a passage thread's is
   * kept when the setting says so). Threads that belong to another document
   * (a copy carried them here, or other documents share them) stay; so do
   * orphaned files, which the pane lists with their own trash button. A file
   * that cannot be trashed does not stop the others.
   */
  async deleteAllComments(pathArg: string | null): Promise<void> {
    const path = pathArg ?? this.documentInFocus();
    if (!path) {
      new Notice("VF Comments: open a document first.");
      return;
    }
    const listing = await this.loadThreadsFor(path);
    // A PDF, like a drawing, has nothing in it to edit: its threads go with their files.
    const drawing = listing.drawing === true || listing.pdf === true;
    const candidates = listing.cards.map((card) => ({
      id: card.thread.id,
      kind: deleteAllKind(card),
      entries: card.thread.entries.length,
      resolved: card.thread.state === "resolved",
      // Only the document's own threads go: a copy's, a shared one, and one
      // whose doc: names another path (Repair hands it here first) stay.
      belongsElsewhere: card.thread.doc !== path ? card.thread.doc || "no document" : null,
      card,
    }));
    const plan = planDeleteAll(candidates);
    // Markers whose comment files are gone go too: nothing is lost with them.
    const missing = drawing ? [] : listing.missing.filter((m) => !m.bubble).map((m) => m.id);
    if (plan.take.length === 0 && missing.length === 0) {
      new Notice(
        plan.leave.length > 0
          ? `VF Comments: nothing to delete; the comments here belong to another document (${[...new Set(plan.leave.map((c) => c.card.thread.doc))].join(", ")}).`
          : "VF Comments: this document has no comments to delete.",
      );
      return;
    }
    if (plan.counts.drawing > 0 && !this.canPlaceBubbles(path)) return;
    const keep = this.settings.keepFileOnDelete;
    const trashedCards = plan.take.filter((c) => !(keep && c.kind === "passage"));
    const images = trashedCards.flatMap((c) => this.imagePathsTrashedWith(c.card));
    const confirmed = await askConfirm(this.app, {
      title: "Delete all comments on this document?",
      body: deleteAllConfirmBody(plan, {
        keepPassageFiles: keep,
        orphans: listing.orphans.length,
        drawing,
        pdf: listing.pdf === true,
        missing: missing.length,
        trashed: trashedCards.map((c) => c.card.file.path),
      }).concat(attachmentsTrashLines(images, "their")),
      confirm:
        plan.take.length === 0
          ? `Remove ${missing.length} marker${missing.length === 1 ? "" : "s"}`
          : `Delete ${plan.take.length} comment${plan.take.length === 1 ? "" : "s"}`,
    });
    if (!confirmed) return;

    // The document first, in one edit, computed against its text as it is
    // now (it may have changed while the dialog was open); nothing is
    // trashed if that edit cannot be made.
    if (!drawing) {
      const ids = new Set([
        ...plan.take.filter((c) => c.kind !== "drawing").map((c) => c.id),
        ...missing,
      ]);
      if (ids.size > 0 && !(await this.editDocument(path, (text) => removalEditsForThreads(text, ids))))
        return;
    }
    const failed: string[] = [];
    const folders = new Set<string>();
    const namedImages = new Set(images);
    let trashed = 0;
    for (const c of plan.take) {
      if (keep && c.kind === "passage") continue;
      const folder = dirname(c.card.file.path);
      try {
        if (!(await this.trashThreadFile(c.card, namedImages))) {
          failed.push(c.card.file.path);
          continue;
        }
        trashed++;
        folders.add(folder);
        // A drawing's bubble comes off once its file is gone, never before,
        // so a file that cannot be trashed keeps its place on the drawing.
        if (c.kind === "drawing")
          try {
            await this.drawings.removeBubble(path, c.id);
          } catch (err) {
            console.warn(`VF Comments: could not remove the bubble of ${c.id}`, err);
          }
      } catch (err) {
        console.warn(`VF Comments: could not move ${c.card.file.path} to the trash`, err);
        failed.push(c.card.file.path);
      }
    }
    const emptied = await this.trashEmptyCommentFolders(folders, path);

    const parts = [
      plan.take.length === 0
        ? `VF Comments: removed ${missing.length} marker${missing.length === 1 ? "" : "s"} whose comment file${missing.length === 1 ? " was" : "s were"} missing`
        : `VF Comments: deleted ${plan.take.length - failed.length} comment${plan.take.length - failed.length === 1 ? "" : "s"}`,
    ];
    if (plan.take.length > 0 && missing.length > 0)
      parts.push(`and ${missing.length} marker${missing.length === 1 ? "" : "s"} whose file${missing.length === 1 ? " was" : "s were"} missing`);
    if (trashed > 0) parts.push(`${trashed} file${trashed === 1 ? "" : "s"} in the trash`);
    if (keep && plan.counts.passage > 0)
      parts.push("the passage comments' files kept, under Orphaned comment files");
    if (emptied.length > 0) parts.push(`empty folder${emptied.length === 1 ? "" : "s"} ${emptied.join(", ")} trashed too`);
    let message = parts.join("; ") + ".";
    if (failed.length > 0)
      message += ` Could not move to the trash: ${failed.join(", ")}.`;
    if (plan.leave.length > 0)
      message += ` Left alone, as they belong to another document: ${plan.leave
        .map((c) => `${c.id} (${c.card.thread.doc})`)
        .join(", ")}.`;
    new Notice(message, failed.length > 0 || plan.leave.length > 0 ? 12000 : undefined);
  }

  /**
   * Take the markers and footnote lines of comments whose files are gone out
   * of the document, in one edit (one undo puts them back). Nothing else is
   * touched: the files are already gone, so nothing is lost and nothing asks.
   */
  async removeMissingMarkers(docPath: string | null, ids: string[]): Promise<void> {
    if (!docPath || ids.length === 0) return;
    const set = new Set(ids);
    let removed = 0;
    const edited = await this.editDocument(docPath, (text) => {
      const edits = removalEditsForThreads(text, set);
      removed = new Set(
        [...findReferences(text), ...findDefinitions(text)].filter((r) => set.has(r.id)).map((r) => r.id),
      ).size;
      return edits;
    });
    if (!edited) return;
    new Notice(
      `VF Comments: removed ${removed} marker${removed === 1 ? "" : "s"} whose comment file${removed === 1 ? " was" : "s were"} missing. (Undo puts ${removed === 1 ? "it" : "them"} back.)`,
    );
    this.paneView()?.requestReload();
  }

  /**
   * Cancel on a comment whose first entry was never posted: the thread goes
   * again, without asking (the pane asks first when the draft is long). Its
   * marker and link line leave the document in one edit, or its bubble comes
   * off the drawing, and its file goes to the trash whatever the keep-the-file
   * setting says: a thread with no entries holds nothing to keep. Then the
   * keyboard goes back to the document, with the selection the comment was
   * started on put back. True when the thread is gone.
   */
  async discardNewThread(card: ThreadCard, docPath: string | null): Promise<boolean> {
    if (this.refuseOnCopy(card)) return false;
    if (card.thread.entries.length > 0) return false;
    if (!(await this.stillOwned(card))) return false;
    const path = docPath ?? card.thread.doc;
    const { id } = card.thread;
    if (card.drawing || card.pdf) {
      if (card.drawing?.placed) {
        if (!this.canPlaceBubbles(path)) return false;
        await this.drawings.removeBubble(path, id);
      }
      if (!(await this.trashThreadFile(card))) return false;
      await this.trashEmptyCommentFolders(new Set([dirname(card.file.path)]), path);
      this.startedSelections.delete(id);
      if (card.pdf) await this.pdfs.refresh(path);
      const view = this.drawings.viewFor(path);
      if (view) this.app.workspace.setActiveLeaf(view.leaf, { focus: true });
      return true;
    }
    const text = await this.documentText(path);
    if (text !== null && removalEdits(text, id).length > 0)
      if (!(await this.editDocument(path, (doc) => removalEdits(doc, id)))) return false;
    if (!(await this.trashThreadFile(card))) return false;
    // A comment folder the new comment made goes again with it.
    await this.trashEmptyCommentFolders(new Set([dirname(card.file.path)]), path);
    const started = this.startedSelections.get(id) ?? null;
    this.startedSelections.delete(id);
    this.returnToDocument(path, card.wholeDocument ? null : { started, passage: card.thread.anchor });
    return true;
  }

  /**
   * Of `orphans` (a fresh listing's orphaned files of `docPath`), the ids of
   * new comments an undo in the editor took back (undoneNewComments): this
   * session's own, nothing posted, nothing typed. The pane leaves them out,
   * and each goes to the trash, as Cancel would send it, through the
   * ownership rule and with its entries checked again on the file as it is
   * now. Each id leaves the started set whatever happens, so a file that is
   * kept is listed as orphaned at the next reload. Returns at once; the
   * trashing runs after.
   */
  discardUndoneNewComments(docPath: string, orphans: readonly ThreadCard[]): Set<string> {
    const ids = new Set(
      undoneNewComments(
        orphans.map((c) => ({
          id: c.thread.id,
          entries: c.thread.entries.length,
          hasDraft: (getDraft(this.drafts, c.thread.id, "reply")?.text ?? "").trim() !== "",
        })),
        new Set(this.startedSelections.keys()),
      ),
    );
    const cards = orphans.filter((c) => ids.has(c.thread.id));
    for (const card of cards) {
      const started = this.startedSelections.get(card.thread.id);
      this.startedSelections.delete(card.thread.id);
      if (started) this.undoneNewComments.set(card.thread.id, { path: card.file.path, text: "", started });
    }
    if (cards.length > 0)
      void this.trashUndoneNewComments(docPath, cards).catch((err) =>
        console.error("VF Comments: trashing an undone new comment failed", err),
      );
    return ids;
  }

  private async trashUndoneNewComments(docPath: string, cards: readonly ThreadCard[]): Promise<void> {
    const folders = new Set<string>();
    for (const card of cards) {
      // Still taken back (no marker or line came back, by a redo, say) and still empty.
      const text = await this.documentText(docPath);
      if (text === null || threadIdsIn(text).has(card.thread.id)) continue;
      const raw = await this.app.vault.read(card.file);
      const now = parseThread(raw);
      if (!now || now.entries.length > 0) continue;
      const kept = this.undoneNewComments.get(card.thread.id);
      if (kept) kept.text = raw;
      if (await this.trashThreadFile(card)) folders.add(dirname(card.file.path));
      else this.undoneNewComments.delete(card.thread.id);
    }
    if (folders.size > 0) await this.trashEmptyCommentFolders(folders, docPath);
  }

  /**
   * New comments an undo took back and the trash took, by id: the file's
   * path and text and the selection the comment was started on, so a redo
   * that puts the marker back gets its file back too. Kept for the session.
   */
  private undoneNewComments = new Map<string, { path: string; text: string; started: StartedSelection }>();

  /**
   * After a redo: of a fresh listing's missing comment files, write back the
   * ones an undo took this session (undoneNewComments), as they were, and
   * count them as started again. True when any file was written; the pane
   * reloads on the file's creation.
   */
  async restoreRedoneNewComments(missingIds: readonly string[]): Promise<boolean> {
    let restored = false;
    for (const id of redoneNewComments(missingIds, this.undoneNewComments)) {
      const kept = this.undoneNewComments.get(id);
      this.undoneNewComments.delete(id);
      if (!kept || !kept.text || this.app.vault.getAbstractFileByPath(kept.path)) continue;
      await this.ensureFolder(dirname(kept.path));
      await this.app.vault.create(kept.path, kept.text);
      this.startedSelections.set(id, kept.started);
      restored = true;
    }
    return restored;
  }

  /**
   * Give the keyboard back to `path`'s editor when it is open as Markdown:
   * with `select`, the selection a discarded comment was started on (or its
   * passage, found afresh); without, the cursor stays where it was.
   */
  returnToDocument(
    path: string,
    select: { started: StartedSelection | null; passage: Thread["anchor"] | null } | null = null,
  ): void {
    const leaf = this.documentLeafFor(path);
    if (!leaf || !(leaf.view instanceof MarkdownView)) return;
    const editor = leaf.view.editor;
    this.app.workspace.setActiveLeaf(leaf, { focus: true });
    if (select) {
      const range = selectionToRestore(editor.getValue(), select.started, select.passage);
      if (range)
        editor.setSelection(editor.offsetToPos(range.anchor), editor.offsetToPos(range.head));
    }
    editor.focus();
  }

  /**
   * Trash each of `folders` (the folders trashed comment files sat in) that
   * holds nothing now, its emptied `_attachments` folder first. Only a
   * comments folder or one inside it (`mayTrashEmptiedFolder`), and only when
   * it is empty on disk, hidden files included; never the vault root or the
   * folder the document itself is in. Returns the paths trashed.
   */
  private async trashEmptyCommentFolders(folders: Set<string>, docPath: string): Promise<string[]> {
    const out: string[] = [];
    const docFolder = dirname(docPath);
    const trashIfEmpty = async (path: string): Promise<void> => {
      if (!path || path === "/" || path === docFolder) return;
      if (!mayTrashEmptiedFolder(path, this.settings.threadsFolder)) return;
      const folder = this.app.vault.getAbstractFileByPath(normalizePath(path));
      if (!(folder instanceof TFolder) || folder.isRoot() || folder.children.length > 0) return;
      if (!(await this.folderEmptyOnDisk(folder.path))) return;
      try {
        await this.app.fileManager.trashFile(folder);
        out.push(folder.path);
      } catch (err) {
        console.warn(`VF Comments: could not move the empty folder ${folder.path} to the trash`, err);
      }
    };
    for (const folder of folders) {
      await trashIfEmpty(joinPath(folder, COMMENT_ATTACHMENTS_FOLDER));
      await trashIfEmpty(folder);
    }
    return out;
  }

  /**
   * Say why nothing is written, when `card` is another document's comment
   * that a duplicate of that document carried here (src/core/thread-home.ts):
   * a reply, an edit, a move, a delete or a repair from here would land in, or
   * take away, the other document's thread. True when it refused.
   */
  refuseOnCopy(card: ThreadCard): boolean {
    if (card.home !== "copy") return false;
    new Notice(
      `VF Comments: this comment belongs to ${card.thread.doc}; this note is a copy that carried its marker along, so nothing is written from here. “Fork to this note” in the card's … menu gives this note a comment of its own.`,
      10000,
    );
    return true;
  }

  /**
   * Give a duplicated note its own copy of another document's comment: a new
   * comment file (new id, `doc:` this note, every entry kept byte for byte)
   * in this note's comment folder, and this note's marker and link line
   * pointed at it. The original comment and its document are not touched.
   */
  async forkToThisNote(card: ThreadCard, docPath: string | null): Promise<void> {
    if (!docPath || (card.home !== "copy" && (card.sharedWith?.length ?? 0) === 0)) {
      new Notice("VF Comments: only a comment carried over from another document can be forked.");
      return;
    }
    const text = await this.documentText(docPath);
    if (text === null) {
      new Notice(`VF Comments: cannot open ${docPath}`);
      return;
    }
    const threadsDir = await this.chooseThreadsDir(docPath);
    const taken = threadIdsIn(text);
    for (const name of this.threadFileNamesIn(threadsDir)) taken.add(name);
    const id = makeThreadId(new Date(), taken, undefined, this.idOptions(card.thread.anchor.exact));
    const threadPath = joinPath(threadsDir, `${id}.md`);
    const definition = makeDefinition(
      id,
      card.thread.anchor.exact,
      encodeLinkPath(relativePath(docPath, threadPath)),
      this.markerStyle(),
    );
    const edits = (t: string) => forkEdits(t, card.thread.id, id, definition);
    let created: TFile | null = null;
    const outcome = await runFork({
      planEdits: async () => edits((await this.documentText(docPath)) ?? "").length,
      createThread: async () => {
        const original = await this.app.vault.read(card.file);
        // Copied only from a file that is still a comment file of this id.
        if (this.ownershipOfText(card.file.path, original, card.thread.id, docPath).kind === "not-a-comment-file")
          throw new Error(`${card.file.path} is not a comment file`);
        await this.ensureFolder(dirname(threadPath));
        created = await this.app.vault.create(
          threadPath,
          setDoc(setThreadId(original, id), docPath),
        );
      },
      editNote: async () => {
        let applied = 0;
        const edited = await this.editDocument(docPath, (t) => {
          const list = edits(t);
          applied = list.length;
          return list;
        });
        return edited ? applied : 0;
      },
      removeThread: async () => {
        if (created) await this.app.fileManager.trashFile(created);
      },
    });
    if (outcome !== "forked") {
      const why: Record<Exclude<ForkOutcome, "forked">, string> = {
        "nothing-to-fork": `${docPath} no longer has this comment's marker or link line; nothing was forked.`,
        "create-failed": `could not write ${threadPath}; nothing was forked.`,
        "edit-failed": `could not point ${docPath} at the new comment, so ${threadPath} was removed again; nothing was forked.`,
        "edit-failed-file-left": `could not point ${docPath} at the new comment, and could not remove ${threadPath} either; it is listed at the foot of the pane, to re-attach or delete.`,
      };
      new Notice(`VF Comments: ${why[outcome]}`, 15000);
      await this.paneView()?.reload();
      return;
    }
    new Notice(`VF Comments: this note now has its own comment, ${id}; the original's is unchanged.`);
    const pane = this.paneView();
    if (pane?.documentPath === docPath) {
      await pane.reload();
      pane.flashCard(id);
    }
  }

  /**
   * Record that a comment waiting on the reader was read, without replying: an
   * ordinary entry, signed like any other, whose whole body is "seen", written
   * as FYI (SPEC rules 11 and 13) since nothing is asked of anyone.
   */
  async markSeen(card: ThreadCard): Promise<boolean> {
    if (this.refuseOnCopy(card)) return false;
    const author = await this.ensureAuthor();
    if (!author) return false;
    const entry = seenEntry(author, formatDateTime(new Date()));
    return this.appendToThread(card, entry.body, undefined, entry.fyi);
  }

  /** True while a reply or edit box in the comments pane has the keyboard. */
  paneTextBoxFocused(): boolean {
    const active = activeDocument.activeElement;
    return (
      !!active?.instanceOf(HTMLTextAreaElement) &&
      !!active.closest(".vf-comments-pane") &&
      (!!active.dataset.threadId || !!active.dataset.editThreadId)
    );
  }

  /**
   * Mark seen on the current comment: the one the last jump landed on while
   * the cursor is still there, else the one whose passage holds the cursor.
   * Only a comment waiting for the reader's review can be marked seen; any
   * other says why nothing happened.
   */
  async markCurrentSeen(): Promise<void> {
    const docPath =
      this.activeDocumentPath() ?? this.paneView()?.documentPath ?? null;
    if (!docPath) {
      new Notice("VF Comments: open a document with comments first.");
      return;
    }
    let pane = this.paneView();
    if (!pane) pane = await this.activatePane();
    await pane.ensureLoaded(docPath);
    const cards = pane.cardsFor(docPath);
    const ranges = cards.flatMap((c) =>
      c.range ? [{ id: c.thread.id, from: c.range.from, to: c.range.to }] : [],
    );
    const id = currentCommentId({
      cursor: this.cursorOffsetIn(docPath),
      ranges,
      lastJump: this.lastJump?.docPath === docPath ? this.lastJump : null,
    });
    const card = id ? cards.find((c) => c.thread.id === id) : undefined;
    if (!card) {
      new Notice(
        "VF Comments: no current comment. Put the cursor in a commented passage, or jump to a comment, then mark it seen.",
      );
      return;
    }
    const reader = this.settings.author.trim();
    const state = reader ? reviewState(card.thread, reader) : null;
    if (state !== "review") {
      new Notice(
        !reader
          ? "VF Comments: set your name in the plugin's settings first; without it no comment can be told apart as waiting for your review."
          : state === "resolved"
            ? "VF Comments: this comment is resolved; there is nothing to mark seen."
            : state === "fyi"
              ? "VF Comments: this comment is FYI, needing nothing from you; Resolve closes it."
              : "VF Comments: you made the last comment here, so it is not waiting for your review.",
      );
      return;
    }
    if (await this.markSeen(card)) {
      pane.flashCard(card.thread.id);
      new Notice(`VF Comments: marked seen: “${shorten(card.thread.anchor.exact || card.thread.id, 50)}”.`, 2500);
    }
  }

  /**
   * Save a pasted or dropped image and return the Markdown that embeds it.
   * By default it goes with the comment, in `_attachments/` beside the thread
   * file, under a name no file has yet; the setting can send it where
   * Obsidian's own attachment setting says instead.
   */
  async saveCommentImage(card: ThreadCard, image: File): Promise<string> {
    if (this.refuseOnCopy(card) || !(await this.stillOwned(card)))
      throw new Error("VF Comments: this comment is not this document's own");
    const extension = IMAGE_EXTENSION_BY_TYPE[image.type] ?? "png";
    const stamp = formatDateTime(new Date());
    const data = await image.arrayBuffer();
    let saved: TFile | null = null;
    if (this.settings.pastedImages === "obsidian") {
      const path = await this.app.fileManager.getAvailablePathForAttachment(
        `${commentImageStem(stamp)}.${extension}`,
        card.file.path,
      );
      saved = await this.app.vault.createBinary(path, data);
    } else {
      const exists = (p: string) =>
        this.app.vault.getAbstractFileByPath(normalizePath(p)) !== null;
      const first = commentImagePath(card.file.path, stamp, extension, exists);
      await this.ensureFolder(dirname(first));
      // Another write (a sync, a second paste) may take the name between the
      // check and the write: take the next free one, never overwrite.
      for (let attempt = 0; !saved; attempt++) {
        const path = commentImagePath(card.file.path, stamp, extension, exists);
        try {
          saved = await this.app.vault.createBinary(normalizePath(path), data);
        } catch (err) {
          if (attempt >= 5 || !exists(path)) throw err;
        }
      }
    }
    const link = this.app.fileManager.generateMarkdownLink(
      saved,
      card.file.path,
    );
    return link.startsWith("!") ? link : `!${link}`;
  }

  /** Scroll the document to `offset` (a heading row clicked in the pane), near the top, its line lit. */
  async revealOffset(docPath: string | null, offset: number): Promise<void> {
    if (!docPath) return;
    const view = await this.openDocument(docPath);
    if (!view) {
      new Notice(`VF Comments: cannot open ${docPath}`);
      return;
    }
    view.editor.setCursor(view.editor.offsetToPos(offset));
    this.landNearTop(view.editor, offset, lineEndAt(view.editor.getValue(), offset));
  }

  /**
   * Bring `from` near the top of the editor, so what was jumped to reads
   * downward, and light `from`..`to` for a moment as a passage is lit (a
   * heading jumped to gets its line lit). With no `to`, only the scroll.
   */
  private landNearTop(editor: Editor, from: number, to?: number): void {
    const cm = editorViewOf(editor);
    if (!cm) {
      const pos = editor.offsetToPos(from);
      editor.scrollIntoView({ from: pos, to: pos }, true);
      return;
    }
    // The passage as a range, head at its start, so a long line (a table row
    // in source mode) scrolls sideways to show where the passage starts.
    const target = to !== undefined && to > from ? EditorSelection.range(to, from) : EditorSelection.cursor(from);
    cm.dispatch({ effects: EditorViewClass.scrollIntoView(target, { y: "start", yMargin: ITEM_JUMP_TOP_MARGIN_PX }) });
    // In Live Preview a table is one widget, and the scroll above stops at its top.
    landOnTableCell(cm, from, ITEM_JUMP_TOP_MARGIN_PX, HIGHLIGHT_MS);
    if (to === undefined || to <= from) return;
    cm.dispatch({ effects: setAnchorHighlight.of({ from, to }) });
    window.setTimeout(() => cm.dispatch({ effects: setAnchorHighlight.of(null) }), HIGHLIGHT_MS);
  }

  /** True when resolved comments are switched off: left out of the pane, and not drawn in the text. */
  hidesResolved(): boolean {
    return this.settings.hiddenGroups.includes("resolved");
  }

  /** Show or hide one of the pane's groups; resolved comments also come and go in the text. */
  async togglePaneGroup(group: PaneGroup): Promise<void> {
    this.settings.hiddenGroups = toggleGroup(this.settings.hiddenGroups, group);
    await this.saveSettings();
    if (group === "resolved") this.refreshEditors();
    this.refreshPane();
  }

  /** The hidden groups to put back on the next Mod+Alt click of the chip shown alone; this session only. */
  private soloBefore: PaneGroup[] | null = null;

  /** Show only one of the pane's groups, or, when it already is alone, the groups shown before. */
  async soloPaneGroup(group: PaneGroup): Promise<void> {
    const was = this.settings.hiddenGroups;
    const next = soloGroup(was, group, this.soloBefore);
    this.soloBefore = next.before;
    this.settings.hiddenGroups = next.hidden;
    await this.saveSettings();
    if (was.includes("resolved") !== next.hidden.includes("resolved")) this.refreshEditors();
    this.refreshPane();
  }

  /** Step the pane to its next layout (`PANE_LAYOUT_ORDER`, named by `PANE_LAYOUT_NAME`). */
  async cyclePaneLayout(): Promise<void> {
    this.settings.paneLayout = nextPaneLayout(this.settings.paneLayout);
    await this.saveSettings();
    this.refreshPane();
  }

  /**
   * Rewrite the reader's own last entry of a comment, when no one has replied
   * since the edit was opened (re-checked against the file as it is now).
   * "replied" and "changed" leave the file alone and say so; the edit box
   * keeps its text.
   */
  async editLastEntry(
    card: ThreadCard,
    target: EditTarget,
    body: string,
  ): Promise<"saved" | "replied" | "changed" | "empty" | "unreadable" | "refused"> {
    if (this.refuseOnCopy(card)) return "refused";
    // Set inside the process callback, which TypeScript cannot follow.
    let outcome = "unreadable" as
      | "saved"
      | "replied"
      | "changed"
      | "empty"
      | "unreadable";
    const written = await this.processOwned(card, (text) => {
      const result = editLastEntry(text, target, body, formatDateTime(new Date()));
      if (!result.ok) {
        outcome = result.reason;
        return text;
      }
      outcome = "saved";
      return result.text;
    });
    if (!written) return "refused";
    if (outcome === "replied")
      new Notice(
        "VF Comments: someone replied after your comment, so it can no longer be edited. Your text is still in the box: copy it into a reply.",
      );
    else if (outcome === "changed" || outcome === "unreadable")
      new Notice(
        "VF Comments: the comment changed on disk since you opened the edit, so nothing was saved. Your text is still in the box.",
      );
    return outcome;
  }

  /**
   * Append an entry; false when nothing was written (no name given). `fyi`
   * marks it as needing nothing from the reader (` · fyi`); a resolving entry
   * never carries it.
   */
  async appendToThread(
    card: ThreadCard,
    body: string,
    verb?: ThreadEntry["verb"],
    fyi = false,
  ): Promise<boolean> {
    if (this.refuseOnCopy(card)) return false;
    const author = await this.ensureAuthor();
    if (!author) return false;
    const entry: ThreadEntry = {
      author,
      date: formatDateTime(new Date()),
      body,
    };
    if (verb) entry.verb = verb;
    if (fyi && verb !== "resolved") entry.fyi = true;
    // Read and written in one step, so an entry another writer appended
    // between the two is kept.
    if (!(await this.processOwned(card, (text) => appendEntry(text, entry)))) return false;
    // A resolved comment's bubble is drawn faint, as its marker is in a document.
    if (verb && card.pdf) await this.pdfs.refresh(card.listedFor ?? card.thread.doc);
    if (verb && card.drawing)
      await this.drawings.setBubbleResolved(
        card.thread.doc,
        card.thread.id,
        verb === "resolved",
      );
    return true;
  }

  /**
   * Scroll the document to the card's anchor and highlight it briefly. The
   * document is the one the pane listed the thread from, not the thread's
   * `doc:` field, which goes stale when the document is moved.
   */
  async revealAnchor(card: ThreadCard, docPath: string | null): Promise<void> {
    const path = docPath ?? card.thread.doc;
    if (card.drawing) {
      await this.revealBubble(path, card.thread.id);
      return;
    }
    if (card.pdf) {
      await this.revealPdfBubble(path, card.thread.id);
      return;
    }
    if (card.wholeDocument) {
      // About the whole document: bring it forward, nothing to light.
      if (!(await this.openDocument(path)))
        new Notice(`VF Comments: cannot open ${path}`);
      return;
    }
    const view = await this.openDocument(path);
    if (!view) {
      new Notice(`VF Comments: cannot open ${path}`);
      return;
    }
    const editor = view.editor;
    const text = editor.getValue();
    const stripped = stripMarkers(text);
    const line = card.thread.line;
    const lineOffset = line ? offsetOfLine(text, line) : null;
    const hit = findAnchor(
      stripped.text,
      card.thread.anchor,
      lineOffset === null ? undefined : stripped.toStripped(lineOffset),
    );
    // The words were edited but the marker is still there: the passage is the
    // text before the marker, as the pane found it (src/core/edited-passage.ts).
    const edited =
      !hit && card.thread.anchor.exact
        ? findEditedPassage(
            stripped,
            firstMarkers(findReferences(text)),
            card.thread.id,
            card.thread.anchor,
          )
        : null;
    if (edited && !edited.range) {
      editor.setCursor(editor.offsetToPos(edited.markerAt));
      this.landNearTop(editor, edited.markerAt);
      return;
    }
    if (!hit && !edited) {
      if (lineOffset === null) {
        new Notice(
          "VF Comments: anchor not found. The passage this comment was about is no longer in the document.",
        );
        return;
      }
      // The words are gone; the line they were on when the comment was made
      // is the best remaining guess at where to look.
      editor.setCursor(editor.offsetToPos(lineOffset));
      this.landNearTop(editor, lineOffset);
      new Notice(
        `VF Comments: the passage is no longer in the document. Showing line ${line}, where it was when the comment was started; the text there may have moved since.`,
      );
      return;
    }
    const { from, to } = hit
      ? { from: stripped.toOriginal(hit.from, "start"), to: stripped.toOriginal(hit.to, "end") }
      : (edited?.range as { from: number; to: number });
    this.landNearTop(editor, from, to);
  }

  private async openDocument(path: string): Promise<MarkdownView | null> {
    const open = this.documentLeafFor(path);
    if (open?.view instanceof MarkdownView) {
      await this.revealDocumentLeaf(open);
      return open.view;
    }
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) return null;
    const leaf = this.app.workspace.getLeaf(false);
    await leaf.openFile(file);
    return leaf.view instanceof MarkdownView ? leaf.view : null;
  }
}

/** Every view a document the pane follows can be open in: Markdown, a drawing, a PDF. */
const DOCUMENT_VIEW_TYPES: readonly string[] = ["markdown", EXCALIDRAW_VIEW_TYPE, PDF_VIEW_TYPE];

const DELETE_QUOTE_MAX_CHARS = 80;

/** `text` on one line, cut to `max` characters with an ellipsis. */
function shorten(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? flat.slice(0, max - 1) + "…" : flat;
}

/** Pick which of several comment files a comment link means (the same id on two documents). */
class ThreadLinkPicker extends FuzzySuggestModal<ThreadLinkCandidate> {
  constructor(
    app: VfCommentsPlugin["app"],
    private readonly candidates: ThreadLinkCandidate[],
    private readonly onPick: (candidate: ThreadLinkCandidate) => void,
  ) {
    super(app);
    this.setPlaceholder("This comment id is on more than one document: which one?");
  }

  getItems(): ThreadLinkCandidate[] {
    return this.candidates;
  }

  getItemText(candidate: ThreadLinkCandidate): string {
    const flag = !candidate.docExists ? " (document gone)" : !candidate.docPointsAt ? " (orphaned)" : "";
    return `${candidate.doc}${flag} · ${candidate.threadPath}`;
  }

  onChooseItem(candidate: ThreadLinkCandidate): void {
    this.onPick(candidate);
  }
}

/** Pick one of the document's threads by its quote and id. */
class ThreadPicker extends FuzzySuggestModal<ThreadCard> {
  constructor(
    app: VfCommentsPlugin["app"],
    private readonly cards: ThreadCard[],
    private readonly onPick: (card: ThreadCard) => void,
  ) {
    super(app);
    this.setPlaceholder("Which comment moves to the selection?");
  }

  getItems(): ThreadCard[] {
    return this.cards;
  }

  getItemText(card: ThreadCard): string {
    const flag =
      card.anchorFound === false
        ? " (anchor not found)"
        : card.passageEdited
          ? " (passage edited)"
          : "";
    const label = card.wholeDocument
      ? "(on the whole document)"
      : card.thread.anchor.exact.replace(/\s+/g, " ").slice(0, 60);
    return `${label} · ${card.thread.id}${flag}`;
  }

  onChooseItem(card: ThreadCard): void {
    this.onPick(card);
  }
}

/** The "Search comments" box: every word typed must appear in the comment. */
class CommentSearchModal extends SuggestModal<CommentSearchHit> {
  private threads: Thread[] | null = null;

  constructor(
    app: VfCommentsPlugin["app"],
    private readonly load: () => Promise<Thread[]>,
    private readonly onPick: (hit: CommentSearchHit) => void,
  ) {
    super(app);
    this.setPlaceholder("Search comments: words in a passage, a reply or an author's name");
    this.emptyStateText = "No comment has all of these words.";
  }

  async getSuggestions(query: string): Promise<CommentSearchHit[]> {
    this.threads ??= await this.load();
    return searchComments(this.threads, query);
  }

  renderSuggestion(hit: CommentSearchHit, el: HTMLElement): void {
    el.addClass("vf-comments-search-hit");
    el.createDiv({
      cls: "vf-comments-search-hit-title",
      text: `${hit.passage ? `“${hit.passage.slice(0, 60)}${hit.passage.length > 60 ? "…" : ""}”` : "On the whole document"}${hit.resolved ? " · resolved" : ""}`,
    });
    el.createDiv({ cls: "vf-comments-search-hit-snippet", text: hit.snippet });
    el.createDiv({ cls: "vf-comments-search-hit-doc", text: `${hit.doc} · ${hit.last}` });
  }

  onChooseSuggestion(hit: CommentSearchHit): void {
    this.onPick(hit);
  }
}
