/**
 * The comments pane: a right-leaf view listing the comments (threads, in the
 * file format) of the active document as cards (state, anchor quote, entries,
 * a compose box). Under the title, one count chip per group (to review, open,
 * for your information, resolved) shows or hides that group; a comment with a
 * problem carries a badge, whatever its group. Clicking a card's head
 * scrolls the editor to the anchor and highlights it. Cards collapse to their
 * title line; resolved ones start collapsed when the setting says so.
 */

import {
  ItemView,
  Keymap,
  Component,
  MarkdownRenderer,
  Menu,
  Notice,
  Platform,
  Scope,
  type TFile,
  type WorkspaceLeaf,
  debounce,
  setIcon,
} from "obsidian";

import { literalAngleBrackets } from "../core/literal-angles";
import {
  CARD_CLICK_OWN_JOB_SELECTOR,
  CARD_CLICK_DOUBLE_MS,
  cardClickReveals,
} from "../core/card-click";
import { PANE_MENU_COPY_WITHOUT_COMMENTS, PANE_MENU_OPEN_SETTINGS, firstCommentHint } from "../core/command-names";
import { type Heading, groupUnderHeadings } from "../core/headings";
import { threadLink } from "../core/thread-link";
import { OPEN_IMAGE_HINT, imageMenuItems, isImageExtension } from "../core/image-menu";
import { REPLY_BAR_TEXT, replyBarDirection, replyTarget } from "../core/reply-bar";
import { collapseToggle, paneLayoutButtonLabel } from "../core/view-settings";
import {
  activeHeadingFrom,
  foldSummary,
  headingKeys,
  outlineRows,
  sectionEnd,
} from "../core/outline";
import {
  type PaneGroup,
  PANE_GROUP_ORDER,
  type ReviewState,
  chipSentence,
  chipText,
  countGroups,
  hasProblem,
  isSeenEntry,
  isShown,
  reviewState,
  collapsedByDefault,
} from "../core/review-state";
import { type Thread, parseAuthor } from "../core/thread-file";
import type { PdfPoint } from "../core/pdf";
import { type EditTarget, editableLastEntry } from "../core/entry-edit";
import { clearDraft, getDraft, hasDraft, putDraft } from "../core/draft-store";
import {
  type ItemComment,
  type ItemState,
  type ReviewItem,
  countItemStates,
  itemCountParts,
  itemsWaitingOnOthers,
  needsReader,
  ITEM_MARK,
} from "../core/review-items";
import { type JumpWalk, currentCommentId, walkHasStops } from "../core/jump";
import {
  REPLY_BOX_NEXT_LABEL,
  type ReplyBoxSize,
  postKeyName,
  isPostKey,
  isRestingReplyBox,
  cancelNeedsConfirm,
  nextReplyBoxSize,
  replyBoxHeight,
  replyLeftSlot,
  replyVerb,
} from "../core/reply-box";
import { askConfirm } from "./confirm-modal";
import { REVEAL_MARGIN, bottomOverlap, revealDelta } from "../core/keep-visible";
import { scrollTopToTop } from "../core/scroll-to-top";
import { isThreadId } from "../core/ids";
import { partitionWholeDocument } from "../core/whole-document";
import type { ThreadHome } from "../core/thread-home";
import { basename, threadsDirFor } from "../core/paths";
import type VfCommentsPlugin from "../../main";
import { TEST_PASSED_TEXT } from "../core/agent-test";
import { modClickName, shiftClickName } from "../core/hotkeys";
import { chipClickAction, chipHelpLines } from "../core/chip-click";
import { TRACKED_HEADINGS_PANE_LABEL, TRACKED_HEADINGS_PANE_TOOLTIP } from "../core/settings-text";
import { BUILD_SEPARATOR, buildIdentityParts } from "../core/build-identity";
import { currentBuildInfo } from "./settings";
import { nodeOf } from "./dom";

export const VIEW_TYPE_THREADS = "vf-comments-pane";

export interface ThreadCard {
  thread: Thread;
  file: TFile;
  /**
   * The document whose listing the card came from: the one the ownership
   * rule (src/core/ownership.ts) checks `doc:` against before any write.
   */
  listedFor: string;
  /** null when the document text could not be read. */
  anchorFound: boolean | null;
  /**
   * True when the passage's words were edited and it was found from its
   * marker instead (src/core/edited-passage.ts): not a problem, a quiet note.
   */
  passageEdited?: boolean;
  ambiguous: boolean;
  /** Offsets of the anchor in the document's source text, when found. */
  range: { from: number; to: number } | null;
  /** The heading the anchor sits under; null above the first heading or when the anchor is not found. */
  heading: Heading | null;
  /**
   * Where the comment's recorded line starts, when the anchor is not found and
   * the comment file has a line; the rough place to show instead.
   */
  fallbackOffset: number | null;
  /** True when the document has this comment's marker but no definition line for it. */
  definitionMissing: boolean;
  /** True when the document has this comment's definition line but no marker for it. */
  markerMissing: boolean;
  /**
   * Set for a comment on a drawing, which has no passage: whether it has a
   * bubble in the drawing, or is a comment on the drawing as a whole.
   */
  drawing?: { placed: boolean };
  /**
   * Set for a comment on a PDF: where on a page it was placed (null: on the
   * PDF as a whole), whether the PDF has been replaced since (its fingerprint
   * differs), and whether the open viewer can show its bubble.
   */
  pdf?: { at: PdfPoint | null; changed: boolean; viewer: boolean };
  /**
   * True for a comment on a Markdown document as a whole: it quotes no
   * passage and is listed first, under "This document".
   */
  wholeDocument?: boolean;
  /**
   * Set when the thread's `doc:` names another path (src/core/thread-home.ts):
   * `copy` when this document is a duplicate of the one that owns it, `moved`
   * when that path is gone, `elsewhere` when it exists but no longer links.
   * Absent for the document's own comments.
   */
  home?: ThreadHome;
  /**
   * True when the definition line's link is not the comment file's path
   * relative to this document (it was found by file name or by id): Repair
   * rewrites it.
   */
  linkStale?: boolean;
  /**
   * Set when `doc:` is stale and other documents link to the same thread
   * file too, so Repair will not guess which one owns it: those documents.
   */
  sharedWith?: string[];
}

export interface MissingThread {
  id: string;
  link: string | null;
  /** True when this is a bubble in a drawing whose comment file is gone. */
  bubble?: boolean;
}

/**
 * A definition line or marker whose link leads to a file that is not a
 * comment file of this document (src/core/ownership.ts): shown, never
 * written to, moved or trashed.
 */
export interface NotCommentFile {
  id: string;
  path: string;
  /** Why, in words (`notCommentFileText`). */
  why: string;
}

export interface ThreadListing {
  cards: ThreadCard[];
  missing: MissingThread[];
  /** Links that lead to files that are not this document's comment files. */
  notCommentFiles?: NotCommentFile[];
  /** Comment files naming this document that nothing in it points at. */
  orphans: ThreadCard[];
  /** The document's outline, for laying cards out under it. */
  headings: Heading[];
  /** Headings that are items (open, review, FYI or closed), by the item settings. */
  items?: ReviewItem[];
  /** True when the document is a drawing: no passages, no outline, no orphans. */
  drawing?: boolean;
  /** True when the document is a PDF: as a drawing, its comments are found by `doc:`, and it is never written. */
  pdf?: boolean;
}

const QUOTE_MAX_CHARS = 90;
/** The quiet note on a comment whose passage was edited but whose marker is still in place. */
const PASSAGE_EDITED_LABEL = "passage edited since this comment began";
const JUMP_BUTTON_LABEL: Record<JumpWalk, string> = {
  all: "Next thing that needs you",
  comments: "Next comment to review",
  items: "Next open or review heading",
};
/** How long "2 of 5" stays beside the jump button after a jump from it. */
const JUMP_PLACE_MS = 2500;
/** The jump button's tooltip when its walk has nowhere to go. */
const JUMP_BUTTON_IDLE_LABEL: Record<JumpWalk, string> = {
  all: "Nothing here needs you",
  comments: "No comment to review here",
  items: "No open or review headings here",
};
/** Comments-only order: what waits on the reader first, what is settled last. */
const STATE_RANK: Record<ReviewState, number> = {
  review: 0,
  open: 1,
  fyi: 2,
  resolved: 3,
};
const STATE_PILL_TITLE: Record<ReviewState, string> = {
  review: "Waiting on you (click to mark seen)",
  open: "Waiting on someone else",
  fyi: "For your information, nothing needed",
  resolved: "Resolved",
};
/** Tooltip of the one-click resolve on an FYI card. */
const FYI_RESOLVE_LABEL = "Resolve";
/** Tooltip of the card's resolve button on any other open card. */
const RESOLVE_LABEL = "Resolve";
/** Tooltip of the card's reopen button on a resolved card. */
const REOPEN_LABEL = "Reopen";
/** Tooltip of the reply box's post-as-FYI button. */
const POST_FYI_TITLE = "Post as FYI (no answer needed)";
/** Tooltip of the reply box's Seen button. */
const SEEN_TITLE = "Mark seen";
/** What a heading row says when its open or review item waits on someone else. */
const WAITING_ON_THEM = "waiting on them";
const ITEM_NAME: Record<ItemState, string> = {
  open: "Open heading",
  review: "Review heading",
  fyi: "FYI heading",
  closed: "Closed heading",
};
/** What each state asks of the reader, for tooltips. */
const ITEM_MEANING: Record<ItemState, string> = {
  open: "it needs your decision",
  review: "the writer did this and wants you to know; nothing waits on you",
  fyi: "the writer did this; nothing is needed",
  closed: "settled or seen",
};
const SEEN_BOX_TITLE = "Mark seen";

/**
 * Each comment as the open-item rule needs it: the heading the outline puts
 * it under (where its passage, or its recorded line, falls) and its entries.
 */
export function commentsByHeading(cards: readonly ThreadCard[]): ItemComment[] {
  return cards.map((card) => ({
    headingFrom: card.heading?.from ?? null,
    entries: card.thread.entries,
  }));
}
const PREAMBLE_LABEL = "typed into the file, unattributed";
/** Tooltip of the pencil on the reader's own last entry. */
const EDIT_LABEL = "Edit your reply (only until someone replies)";
/** The edit box grows to this share of the pane's height, then scrolls. */
const EDIT_BOX_MAX_SHARE = 0.4;
/** The custom property the stylesheet reads for a reply or edit box's height. */
const BOX_HEIGHT = "--vf-comments-box-height";
/** What stands where the quote would be, for a comment on a drawing. */
const DRAWING_PLACED = "placed on the drawing";
/**
 * How much of the pane's bottom Obsidian's floating status bar covers, set on
 * the pane in px; the stylesheet pads the pane's bottom by at least that much.
 */
const STATUS_BAR_OVERLAP_VAR = "--vf-comments-status-bar-overlap";
/** Keys that move the caret without typing, so fire no input event. */
const CARET_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);
const DRAWING_WHOLE = "on the whole drawing";
/** What stands where the quote would be, for a comment on a PDF. */
const PDF_WHOLE = "on the whole PDF";
const pdfPlaced = (page: number) => `on page ${page}`;
/** The card's flag when the file at the PDF's path is no longer the PDF the comment was placed on. */
const PDF_CHANGED = "the PDF has changed since this comment";
/** A whole-document comment's card, where a passage comment shows its quote. */
const WHOLE_DOCUMENT_QUOTE = "on the whole document";
/** The pane's group of comments on the document as a whole, listed first. */
const WHOLE_DOCUMENT_HEADING = "This document";
/** How long a card stays lit after its bubble is selected in the drawing. */
const FLASH_MS = 1600;

/** The flash key of a heading row; a thread id never starts with "heading:". */
function headingFlashKey(from: number): string {
  return `heading:${from}`;
}
const HEADING_MAX_CHARS = 60;
const EMPTY_LISTING: ThreadListing = {
  cards: [],
  missing: [],
  orphans: [],
  headings: [],
};
/** One icon per layout, so the button shows which of the three is on. */
const LAYOUT_ICON = {
  flat: "list",
  outline: "list-tree",
  "full-outline": "list-ordered",
} as const;
const LAYOUT_ICON_FALLBACK = "list-tree";

export class ThreadPaneView extends ItemView {
  private docPath: string | null = null;
  /**
   * Owns what one render's Markdown bodies register (their child components,
   * listeners and embeds). Replaced and unloaded at the next render, so the
   * DOM a render throws away is released instead of staying attached to the
   * view as a child for the life of the pane.
   */
  private renderOwner: Component = this.addChild(new Component());
  /** The document the pane last drew, so a redraw of the same one keeps its scroll position. */
  private renderedDocPath: string | null = null;
  private listing: ThreadListing = EMPTY_LISTING;
  private pendingFocus: string | null = null;
  /**
   * Unsent reply text by thread id, backed by the plugin's per-device draft
   * store (src/core/draft-store.ts), so it survives a reload as well as the
   * pane re-rendering under it.
   */
  private readonly drafts = {
    get: (id: string): string | undefined => getDraft(this.plugin.drafts, id, "reply")?.text,
    set: (id: string, text: string): void => {
      if (putDraft(this.plugin.drafts, id, "reply", text, Date.now())) this.plugin.scheduleDraftSave();
    },
    delete: (id: string): void => {
      if (clearDraft(this.plugin.drafts, id, "reply")) this.plugin.flushDrafts();
    },
  };
  /**
   * Entries being edited, by thread id: which entry, and the text so far, so
   * an edit survives the pane re-rendering under it.
   */
  private edits = new Map<string, { target: EditTarget; draft: string }>();
  /** Saving functions for the open edit boxes, by thread id (Mod-Enter). */
  private editSavers = new Map<string, () => Promise<void>>();
  /** The edit box to give the keyboard at the next render (caret at the end when null). */
  private pendingEditFocus: {
    id: string;
    start: number | null;
    end: number | null;
  } | null = null;
  /** Explicit collapse choices by thread id; absent means the default for its state. */
  private collapsed = new Map<string, boolean>();
  /** The card the last jump opened from collapsed, to fold again on the next jump. */
  private openedByJump: string | null = null;
  /** The comment whose box had the keyboard when the current render began. */
  private focusedInRender: string | null = null;
  /** Each listed comment's state for this reader, by thread id; rebuilt on every render. */
  private states = new Map<string, ReviewState>();
  /**
   * The card (by thread id) or heading row (by headingFlashKey) lit by a jump
   * or a bubble selected in the drawing, and until when.
   */
  private flash: { key: string; until: number } | null = null;
  /**
   * Folded headings, by document path, as heading keys (see headingKeys).
   * The plugin keeps them in local storage, so they survive a restart and
   * follow a renamed document.
   */
  private get folded(): Map<string, Set<string>> {
    return this.plugin.folds;
  }
  /** Reply boxes made bigger, by thread id; absent means normal (grows with its text). */
  private replySizes = new Map<string, "bigger">();
  /** The comment whose reply box has the whole panel, if any. */
  private wholePanel: string | null = null;
  private resizeObserver: ResizeObserver | null = null;
  /** The reader's place in a document (cursor, else top of the view), for the highlighted heading. */
  private place: { docPath: string; offset: number; head: number | null } | null =
    null;
  /** Whether the orphaned-files section is open; closed until asked for. */
  private orphansOpen = false;
  /** Where the last jump from the pane's button landed ("2 of 5"), shown beside it for a moment. */
  private jumpPlace: { text: string; until: number } | null = null;

  /** Show where a jump from the pane's button landed, beside the button, for a moment. */
  showJumpPlace(text: string): void {
    const until = Date.now() + JUMP_PLACE_MS;
    this.jumpPlace = { text, until };
    const bar = this.contentEl.querySelector<HTMLElement>(".vf-comments-bar");
    const btn = bar?.querySelector(".vf-comments-jump-btn");
    if (bar && btn) {
      bar.querySelector(".vf-comments-jump-place")?.remove();
      // At the bar's far right, so the chips never shift when it comes and goes.
      bar.createSpan({ cls: "vf-comments-jump-place", text });
    }
    window.setTimeout(() => {
      if (this.jumpPlace?.until !== until) return;
      this.jumpPlace = null;
      this.contentEl.querySelector(".vf-comments-jump-place")?.remove();
    }, JUMP_PLACE_MS);
  }

  /** The comment whose reply or edit box last had the keyboard. */
  private replyingIn: string | null = null;
  /** The "Back to your reply" bar, pinned to the pane's top or bottom edge. */
  private replyBar: HTMLElement | null = null;
  /** Posting functions by thread id, for the "post reply" command. */
  private submitters = new Map<
    string,
    (verb?: "resolved" | "reopened") => Promise<void>
  >();
  private readonly scheduleReload = debounce(
    () => void this.reload(),
    300,
    true,
  );

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: VfCommentsPlugin,
  ) {
    super(leaf);
    // Edits left open when the app last closed: back in their boxes. One whose
    // entry has since had a reply is turned into the reply draft at render.
    for (const d of plugin.drafts.values())
      if (d.box === "edit" && d.target) this.edits.set(d.thread, { target: d.target, draft: d.text });
    // Mod-Enter in a compose box posts. A view scope runs ahead of global
    // hotkeys while the pane is the active leaf, so a core command bound to the
    // same key (Obsidian's "Toggle checkbox status") never fires on the editor
    // behind the pane; returning false marks the event handled.
    this.scope = new Scope(this.app.scope);
    this.scope.register(["Mod"], "Enter", (evt) => {
      // An input method choosing a candidate, or a Shift the key rule refuses.
      if (!isPostKey(evt, this.plugin.settings.postKey)) return true;
      const save = this.focusedEditSaver();
      if (save) {
        void save();
        return false;
      }
      if (!this.focusedSubmitter()) return true;
      void this.postFocusedDraft();
      return false;
    });
  }

  getViewType(): string {
    return VIEW_TYPE_THREADS;
  }

  getDisplayText(): string {
    return "Comments";
  }

  getIcon(): string {
    return "message-square";
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("vf-comments-pane");
    // Box heights are shares of the pane: refit them when it changes size.
    // The status bar floats over the pane's bottom: re-measure it when either
    // changes size (the bar grows and shrinks with what plugins put in it).
    this.resizeObserver = new ResizeObserver(() => {
      this.measureStatusBar();
      this.fitReplyBoxes();
      this.updateReplyBar();
    });
    // "Back to your reply": a bar pinned to the pane's top or bottom edge,
    // outside the content that every render empties.
    this.containerEl.addClass("vf-comments-pane-container");
    this.replyBar = this.containerEl.createDiv({ cls: "vf-comments-reply-bar" });
    this.replyBar.hide();
    this.replyBar.setAttribute("role", "button");
    this.replyBar.addEventListener("click", () => void this.backToReply());
    this.register(() => this.replyBar?.remove());
    this.registerDomEvent(this.contentEl, "scroll", () => this.updateReplyBar(), {
      passive: true,
    });
    this.resizeObserver.observe(this.contentEl);
    const statusBar = this.statusBarEl();
    // Border box: the bar's height is mostly padding, which content-box
    // observing misses.
    if (statusBar)
      this.resizeObserver.observe(statusBar, { box: "border-box" });
    this.register(() => this.resizeObserver?.disconnect());
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () =>
        this.followActiveDocument(),
      ),
    );
    this.registerEvent(
      this.app.workspace.on("file-open", () => this.followActiveDocument()),
    );
    // The document as typed, not as last saved: an undo, a deleted marker or
    // a restored one shows in the pane at once instead of at the next save.
    this.registerEvent(
      this.app.workspace.on("editor-change", (_editor, info) => {
        if (info.file?.path === this.docPath) this.scheduleReload();
      }),
    );
    this.registerEvent(
      this.app.vault.on("modify", (file) => this.onVaultChange(file.path)),
    );
    this.registerEvent(
      this.app.vault.on("create", (file) => this.onVaultChange(file.path)),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => this.onVaultChange(file.path)),
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        // The document itself was renamed: stay on it under its new name.
        if (oldPath === this.docPath) this.docPath = file.path;
        this.onVaultChange(file.path, oldPath);
      }),
    );
    // A drawing's comments are told from their frontmatter as Obsidian has
    // indexed it, which lands a moment after the file itself changes.
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (this.listing.drawing || this.listing.pdf) this.onVaultChange(file.path);
      }),
    );
    this.followActiveDocument();
  }

  /** Track the active document (Markdown or a drawing); keep the current one when the pane itself gains focus. */
  followActiveDocument(): void {
    // When the pane itself is the active leaf (it was just opened, or
    // clicked), the document is the one last used in the main area.
    const path =
      this.plugin.activeDocumentPath() ??
      this.plugin.recentDocumentPath();
    if (path && path !== this.docPath) void this.setDocument(path);
    else if (path && path === this.docPath) this.scheduleReload();
    // The document was closed and no other is open: show none, not the
    // comments of a document that is no longer on screen.
    else if (!path && this.docPath && !this.plugin.isOpenInMainArea(this.docPath))
      void this.setDocument(null);
  }

  async setDocument(path: string | null): Promise<void> {
    this.docPath = path;
    await this.reload();
  }

  /** The document whose listing is loaded; lags docPath while a load runs. */
  private loadedPath: string | null = null;

  get documentPath(): string | null {
    return this.docPath;
  }

  /** True when the pane's comments for `path` are loaded (not still loading). */
  isLoaded(path: string): boolean {
    return this.docPath === path && this.loadedPath === path;
  }

  /** Send the loaded document's comment count to its strip and the status bar. */
  pushSummary(): void {
    if (this.loadedPath) this.plugin.showSummary(this.loadedPath, this.listing);
  }

  /** The loaded cards when the pane is on `docPath`, else none. */
  cardsFor(docPath: string | null): ThreadCard[] {
    return docPath && docPath === this.docPath ? this.listing.cards : [];
  }

  /** The shown document's items (headings that are, open or closed); empty for another document. */
  itemsFor(docPath: string | null): ReviewItem[] {
    return docPath && docPath === this.docPath ? (this.listing.items ?? []) : [];
  }

  /** Unfold down to a heading, scroll its row to the top of the pane and light it for a moment. */
  revealHeading(from: number): void {
    if (this.unfoldAt(from)) this.render();
    this.lightUp(
      headingFlashKey(from),
      () =>
        this.contentEl.querySelector<HTMLElement>(
          `.vf-comments-heading[data-from="${from}"]`,
        ),
      "top",
    );
  }

  /**
   * Scroll the pane so `el` sits at its top, a small margin below the edge, or
   * as high as the end of the content allows.
   */
  private scrollToTop(el: HTMLElement): void {
    const pane = this.contentEl;
    pane.scrollTop = scrollTopToTop({
      scrollTop: pane.scrollTop,
      maxScrollTop: pane.scrollHeight - pane.clientHeight,
      // Below the pinned title and bar, which cover the pane's top edge.
      viewTop:
        pane.getBoundingClientRect().top +
        (pane.querySelector<HTMLElement>(".vf-comments-top")?.offsetHeight ?? 0),
      targetTop: el.getBoundingClientRect().top,
    });
  }

  /**
   * Bring an element into view and light it for a moment. The light is kept
   * as state, not only as a class: the pane re-renders when the document's
   * leaf is revealed or the drawing saves itself, and it should outlast that.
   */
  private lightUp(
    key: string,
    find: () => HTMLElement | null,
    scroll: "top" | "nearest",
  ): void {
    const until = Date.now() + FLASH_MS;
    this.flash = { key, until };
    const el = find();
    if (!el) return;
    if (scroll === "top") this.scrollToTop(el);
    else el.scrollIntoView({ block: "nearest" });
    el.addClass("is-flash");
    window.setTimeout(() => {
      if (this.flash?.until !== until) return;
      this.flash = null;
      find()?.removeClass("is-flash");
    }, FLASH_MS);
  }

  /**
   * Reload when the document, one of its loaded comment files, or anything in
   * its threads folder changes. The loaded files matter on their own: a thread
   * linked from the document may live outside the configured folder.
   */
  private onVaultChange(path: string, oldPath?: string): void {
    if (!this.docPath) return;
    const dir = threadsDirFor(this.docPath, this.plugin.pathSettings());
    // A drawing's comments are found by their `doc:`, wherever they sit (the
    // drawing may have been renamed since they were written).
    const anyThread = this.listing.drawing === true || this.listing.pdf === true;
    const files = new Set(this.listing.cards.map((c) => c.file.path));
    const concerns = (p: string) =>
      p === this.docPath ||
      files.has(p) ||
      p.startsWith(dir + "/") ||
      (anyThread && isThreadId(basename(p).replace(/\.md$/i, "")));
    if (concerns(path) || (oldPath !== undefined && concerns(oldPath)))
      this.scheduleReload();
  }

  /** Reload soon; several requests close together become one reload. */
  requestReload(): void {
    this.scheduleReload();
  }

  async reload(): Promise<void> {
    const path = this.docPath;
    if (!path) {
      this.listing = EMPTY_LISTING;
      this.loadedPath = null;
    } else {
      const listing = await this.plugin.loadThreadsFor(path);
      // A slower load for a document the pane has since left is dropped.
      if (this.docPath !== path) return;
      // A redo put back the marker of a new comment an undo took: its file
      // is written back, and the reload that follows lists it.
      if (listing.missing.length > 0 && (await this.plugin.restoreRedoneNewComments(listing.missing.map((m) => m.id)))) {
        this.scheduleReload();
        return;
      }
      // A new comment an undo took back is a discarded draft, not an orphan.
      if (listing.orphans.length > 0) {
        const undone = this.plugin.discardUndoneNewComments(path, listing.orphans);
        if (undone.size > 0) listing.orphans = listing.orphans.filter((c) => !undone.has(c.thread.id));
      }
      this.listing = listing;
      this.loadedPath = path;
      this.plugin.pushEditorState(path, listing);
    }
    this.render();
  }

  /**
   * Be on `path` with its comments and items loaded. A pane that has just
   * opened has its document set but may still be loading it; a caller that
   * reads cards or items at once (a jump) waits here instead of finding none.
   */
  async ensureLoaded(path: string): Promise<void> {
    if (this.docPath !== path || this.loadedPath !== path)
      await this.setDocument(path);
  }

  /** Scroll to a thread's card, expand it, and focus its compose box after the next render. */
  focusThread(id: string): void {
    // Ask before marking it pending: a pending comment counts as in use, and
    // one in use never reads as collapsed, so a folded resolved card would
    // stay folded with no box to focus.
    const collapsed = this.isCollapsed(id);
    this.pendingFocus = id;
    const unfolded = this.unfoldTo(id);
    if (collapsed || unfolded) {
      this.collapsed.set(id, false);
      this.render();
    }
    this.applyPendingFocus();
  }

  /**
   * Bring a comment's card into view and light it for a moment, without
   * taking the keyboard: at the top of the pane for a jump, or scrolled only
   * as far as needed (a bubble selected in the drawing).
   */
  flashCard(id: string, scroll: "top" | "nearest" = "nearest"): void {
    const unfolded = this.unfoldTo(id);
    // A card a jump opened folds back when the walk moves on, so walking the
    // resolved comments does not leave every one of them open behind it.
    const before = this.openedByJump;
    this.openedByJump = null;
    let refold = false;
    if (before && before !== id && this.collapsed.get(before) === false && !this.inUse(before)) {
      this.collapsed.delete(before);
      refold = true;
    }
    const wasCollapsed = this.isCollapsed(id);
    if (wasCollapsed) this.openedByJump = id;
    if (wasCollapsed || unfolded || refold) {
      this.collapsed.set(id, false);
      this.render();
    }
    this.lightUp(
      id,
      () => this.contentEl.querySelector<HTMLElement>(`[data-thread-id="${id}"]`),
      scroll,
    );
  }

  /**
   * Open the orphaned-files section and bring one orphaned comment file's row
   * into view, lit for a moment (a comment link to an orphan).
   */
  revealOrphan(id: string): void {
    if (!this.orphansOpen) {
      this.orphansOpen = true;
      this.render();
    }
    this.lightUp(
      `orphan:${id}`,
      () => this.contentEl.querySelector<HTMLElement>(`.vf-comments-orphan[data-orphan-id="${id}"]`),
      "nearest",
    );
  }

  /** Open every folded heading above a comment's place; true when one was folded. */
  private unfoldTo(id: string): boolean {
    const card = this.listing.cards.find((c) => c.thread.id === id);
    const at = card ? (card.range?.from ?? card.fallbackOffset) : null;
    return at === null || at === undefined ? false : this.unfoldAt(at);
  }

  /** Open every folded heading whose section holds `at`; true when one was folded. */
  private unfoldAt(at: number): boolean {
    if (!this.docPath) return false;
    const keys = this.folded.get(this.docPath);
    if (!keys || keys.size === 0) return false;
    const headings = this.listing.headings;
    const all = headingKeys(headings);
    let changed = false;
    headings.forEach((h, i) => {
      if (h.from <= at && sectionEnd(headings, i) > at && keys.delete(all[i]))
        changed = true;
    });
    if (changed) this.plugin.saveFolds();
    return changed;
  }

  /** Fold or unfold one heading of the shown document. */
  private toggleFold(key: string): void {
    if (!this.docPath) return;
    let keys = this.folded.get(this.docPath);
    if (!keys) {
      keys = new Set();
      this.folded.set(this.docPath, keys);
    }
    if (!keys.delete(key)) keys.add(key);
    this.plugin.saveFolds();
    this.render();
  }

  /**
   * The reader moved in a document (cursor or scroll): light the heading of
   * the section they are in. Cheap: toggles a class, never re-renders.
   */
  setPlace(docPath: string, offset: number, head: number | null = null): void {
    this.place = { docPath, offset, head };
    this.markCurrentHeading();
  }

  private markCurrentHeading(): void {
    const rows = Array.from(
      this.contentEl.querySelectorAll<HTMLElement>(".vf-comments-heading[data-from]"),
    );
    let current: number | null = null;
    if (this.place && this.place.docPath === this.docPath) {
      const shown = new Set(rows.map((r) => Number(r.dataset.from)));
      current = activeHeadingFrom(this.listing.headings, shown, this.place.offset);
    }
    for (const row of rows)
      row.classList.toggle("is-current", Number(row.dataset.from) === current);
    // The card whose passage holds the cursor: what "Mark the current comment
    // seen" acts on once the cursor has moved (a mark, not a re-render).
    const head =
      this.place && this.place.docPath === this.docPath ? this.place.head : null;
    const atCursor =
      head === null
        ? null
        : currentCommentId({
            cursor: head,
            ranges: this.listing.cards.flatMap((c) =>
              c.range ? [{ id: c.thread.id, from: c.range.from, to: c.range.to }] : [],
            ),
            lastJump: null,
          });
    this.contentEl
      .querySelectorAll<HTMLElement>(".vf-comments-card[data-thread-id]")
      .forEach((el) => el.classList.toggle("is-at-cursor", el.dataset.threadId === atCursor));
  }

  private applyPendingFocus(): void {
    if (!this.pendingFocus) return;
    const card = this.contentEl.querySelector<HTMLElement>(
      `[data-thread-id="${this.pendingFocus}"]`,
    );
    if (!card) return;
    card.scrollIntoView({ block: "center" });
    // Make the pane the active leaf first, so its scope (Mod-Enter) is live
    // and the editor behind it stops receiving editor commands.
    this.app.workspace.setActiveLeaf(this.leaf, { focus: false });
    card.querySelector<HTMLTextAreaElement>("textarea")?.focus();
    this.pendingFocus = null;
  }

  /**
   * `MarkdownRenderer` leaves an embedded vault file as an empty
   * `span.internal-embed` outside a Markdown view, and a relative `<img>` with
   * a path the app cannot load. Turn both into images that show. A `<` outside
   * code is shown as typed, not read as an HTML tag (`literalAngleBrackets`).
   */
  private async renderEntryBody(
    markdown: string,
    body: HTMLElement,
    sourcePath: string,
  ): Promise<void> {
    await MarkdownRenderer.render(
      this.app,
      literalAngleBrackets(markdown),
      body,
      sourcePath,
      this.renderOwner,
    );
    const imageFor = (link: string): TFile | null => {
      let path = link;
      try {
        path = decodeURIComponent(link);
      } catch {
        // A stray % in a name: use the link as written.
      }
      const file = this.app.metadataCache.getFirstLinkpathDest(
        path.split("|")[0].split("#")[0],
        sourcePath,
      );
      return file && isImageExtension(file.extension) ? file : null;
    };
    // Which vault file each image shows, kept by the plugin itself: never
    // read back from the DOM, which an entry's own HTML could have written.
    const shown = new WeakMap<HTMLImageElement, TFile>();
    body
      .querySelectorAll<HTMLElement>("span.internal-embed")
      .forEach((span) => {
        const link = span.getAttribute("src");
        const file = link ? imageFor(link) : null;
        if (!file) return;
        const src = this.app.vault.getResourcePath(file);
        span.empty();
        shown.set(
          span.createEl("img", { attr: { src, alt: span.getAttribute("alt") ?? "" } }),
          file,
        );
      });
    body.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
      if (shown.has(img)) return;
      const raw = img.getAttribute("src") ?? "";
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return;
      const file = imageFor(raw);
      if (!file) return;
      img.src = this.app.vault.getResourcePath(file);
      shown.set(img, file);
    });
    body.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
      if (!shown.has(img)) return;
      img.addClass("vf-comments-openable-image");
      img.title = OPEN_IMAGE_HINT;
    });
    // A link to a vault note: Obsidian wires its clicks only inside a
    // Markdown view, so open it here (Mod-click: in a new tab), resolved
    // against the comment file as the renderer resolved it. A web link keeps
    // the app's own handling.
    const internalLink = (e: Event): HTMLAnchorElement | null => {
      const a = nodeOf(e.target, Element)?.closest<HTMLAnchorElement>("a.internal-link") ?? null;
      return a && body.contains(a) ? a : null;
    };
    body.addEventListener("click", (e) => {
      const a = internalLink(e);
      const href = a?.getAttribute("data-href") ?? a?.getAttribute("href");
      if (!href || e.button !== 0) return;
      e.preventDefault();
      void this.app.workspace.openLinkText(href, sourcePath, Keymap.isModEvent(e));
    });
    body.addEventListener("mouseover", (e) => {
      const a = internalLink(e);
      const linktext = a?.getAttribute("data-href") ?? a?.getAttribute("href");
      if (!a || !linktext) return;
      this.app.workspace.trigger("hover-link", {
        event: e,
        source: VIEW_TYPE_THREADS,
        hoverParent: this,
        targetEl: a,
        linktext,
        sourcePath,
      });
    });
    // The vault image a pointer event landed on, or null. Obsidian may load an
    // embed's image itself after the render above, replacing the one mapped
    // there: resolve the embed's own link again, through the vault and to
    // image files only, never from a data attribute.
    const imageFileAt = (e: Event): TFile | null => {
      const img = nodeOf(e.target, HTMLImageElement);
      const embed = img?.closest<HTMLElement>("span.internal-embed");
      const link = embed && body.contains(embed) ? embed.getAttribute("src") : null;
      const file = img ? (shown.get(img) ?? (link ? imageFor(link) : null)) : null;
      return file && isImageExtension(file.extension) ? file : null;
    };
    // A card's images are small: a double-click opens one in a new tab. A
    // click on one is the image's, so it never also lights or jumps the card.
    // Capture, for the same reason as the menu below.
    body.addEventListener(
      "click",
      (e) => {
        if (imageFileAt(e)) e.stopPropagation();
      },
      true,
    );
    body.addEventListener(
      "dblclick",
      (e) => {
        const file = imageFileAt(e);
        if (!file) return;
        e.preventDefault();
        e.stopPropagation();
        void this.app.workspace.getLeaf("tab").openFile(file);
      },
      true,
    );
    // Right-click an image of the vault: open it, or find it on disk.
    // Capture: Obsidian's own handler on an image embed stops the event
    // before it would bubble up to here.
    body.addEventListener(
      "contextmenu",
      (e) => {
        const file = imageFileAt(e);
        if (!file) return;
        const menu = this.imageMenu(file);
        if (!menu) return;
        e.preventDefault();
        e.stopPropagation();
        menu.showAtMouseEvent(e);
      },
      true,
    );
  }

  /** True when a comment's reply box holds text, or its edit box differs from the entry. */
  private hasUnsentText(id: string): boolean {
    const edit = this.edits.get(id);
    if (edit) {
      const card = this.listing.cards.find((c) => c.thread.id === id);
      const original = card?.thread.entries[edit.target.index]?.body ?? "";
      if (edit.draft.trim() !== original.trim()) return true;
    }
    const box = this.composeBoxFor(id);
    return (box ? box.value : (this.drafts.get(id) ?? "")).trim() !== "";
  }

  /** The comment "back to your reply" goes to (src/core/reply-bar.ts). */
  private replyTargetId(): string | null {
    const listed = this.listing.cards.map((c) => c.thread.id);
    return replyTarget({
      lastFocused: this.replyingIn,
      listed,
      withUnsentText: listed.filter((id) => this.hasUnsentText(id)),
    });
  }

  /** The box a reply is being written in: the edit box when one is open, else the reply box. */
  private replyBoxOf(id: string): HTMLTextAreaElement | null {
    return (
      this.contentEl.querySelector<HTMLTextAreaElement>(
        `textarea[data-edit-thread-id="${id}"]`,
      ) ?? this.composeBoxFor(id)
    );
  }

  /** Show, place or hide the "Back to your reply" bar. Cheap: reads a few rects. */
  private updateReplyBar(): void {
    const bar = this.replyBar;
    if (!bar) return;
    const id = this.replyTargetId();
    const el = id
      ? (this.replyBoxOf(id) ??
        this.contentEl.querySelector<HTMLElement>(`.vf-comments-card[data-thread-id="${id}"]`))
      : null;
    const pane = this.contentEl.getBoundingClientRect();
    const overlap = this.measureStatusBar();
    const view = { top: pane.top, bottom: pane.bottom - overlap };
    const rect = el?.getBoundingClientRect() ?? null;
    const dir = replyBarDirection({
      box: rect && (rect.height > 0 || rect.width > 0) ? rect : null,
      view,
      unsent: id !== null && this.hasUnsentText(id),
    });
    if (!dir) {
      bar.hide();
      return;
    }
    const outer = this.containerEl.getBoundingClientRect();
    bar.setText(REPLY_BAR_TEXT[dir]);
    bar.setAttribute("aria-label", "Back to your reply");
    bar.toggleClass("is-top", dir === "up");
    bar.toggleClass("is-bottom", dir === "down");
    // The stylesheet places the bar from these (top for is-top, bottom for is-bottom).
    bar.setCssProps({
      "--vf-comments-reply-bar-left": `${pane.left - outer.left}px`,
      "--vf-comments-reply-bar-width": `${pane.width}px`,
      "--vf-comments-reply-bar-offset":
        dir === "up" ? `${pane.top - outer.top}px` : `${outer.bottom - view.bottom}px`,
    });
    bar.show();
  }

  /**
   * Scroll back to the comment being replied in and give its box the
   * keyboard: the one whose box last had it, else one with unsent text. Shows
   * its group, opens its card and unfolds its heading as needed. False when
   * there is no such comment.
   */
  async backToReply(): Promise<boolean> {
    const id = this.replyTargetId();
    if (!id) return false;
    this.replyingIn = id;
    const state = this.states.get(id);
    const hidden = this.plugin.settings.hiddenGroups;
    if (state && !isShown(state, hidden)) {
      this.plugin.settings.hiddenGroups = hidden.filter((g) => g !== state);
      await this.plugin.saveSettings();
    }
    this.rememberDrafts();
    this.collapsed.set(id, false);
    this.unfoldTo(id);
    this.render();
    const box = this.replyBoxOf(id);
    if (!box) return false;
    box.scrollIntoView({ block: "center" });
    this.app.workspace.setActiveLeaf(this.leaf, { focus: false });
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
    this.keepComposeInView(box);
    this.updateReplyBar();
    return true;
  }

  /** The right-click menu on an image in a card (src/core/image-menu.ts). */
  private imageMenu(file: TFile): Menu | null {
    // Opening with the default app and showing in the file manager are calls
    // of the desktop app's App object that obsidian.d.ts does not declare:
    // used only when present, and the entries are left out otherwise.
    const app = this.app as unknown as {
      openWithDefaultApp?: (path: string) => unknown;
      showInFolder?: (path: string) => unknown;
    };
    const menu = new Menu();
    const items = imageMenuItems({
      extension: file.extension,
      desktop: Platform.isDesktopApp,
      mac: Platform.isMacOS,
      canOpenWithDefaultApp: typeof app.openWithDefaultApp === "function",
      canShowInFolder: typeof app.showInFolder === "function",
    });
    for (const entry of items)
      menu.addItem((item) =>
        item
          .setTitle(entry.title)
          .setIcon(entry.icon)
          .onClick(() => {
            if (entry.action === "open-tab")
              void this.app.workspace.getLeaf("tab").openFile(file);
            else if (entry.action === "open-default") void app.openWithDefaultApp?.(file.path);
            else void app.showInFolder?.(file.path);
          }),
      );
    return items.length > 0 ? menu : null;
  }

  private composeBoxFor(id: string): HTMLTextAreaElement | null {
    return this.contentEl.querySelector<HTMLTextAreaElement>(
      `textarea[data-thread-id="${id}"]`,
    );
  }

  /** The compose box that has keyboard focus, when it is one of this pane's. */
  private focusedCompose(): HTMLTextAreaElement | null {
    const active = this.contentEl.doc.activeElement;
    return active?.instanceOf(HTMLTextAreaElement) &&
      !!active.dataset.threadId &&
      this.contentEl.contains(active)
      ? active
      : null;
  }

  /** The save function of the edit box that has the keyboard, if one does. */
  private focusedEditSaver(): (() => Promise<void>) | undefined {
    const active = this.contentEl.doc.activeElement;
    const id =
      active?.instanceOf(HTMLTextAreaElement) && this.contentEl.contains(active)
        ? active.dataset.editThreadId
        : undefined;
    return id ? this.editSavers.get(id) : undefined;
  }

  /** Open the edit box on a thread's last entry, when the reader may edit it. */
  startEdit(card: ThreadCard): void {
    const target = editableLastEntry(card.thread, this.plugin.settings.author);
    if (!target) return;
    const entry = card.thread.entries[target.index];
    this.edits.set(card.thread.id, { target, draft: entry.body });
    this.collapsed.set(card.thread.id, false);
    this.pendingEditFocus = { id: card.thread.id, start: null, end: null };
    this.render();
  }

  private endEdit(id: string): void {
    this.edits.delete(id);
    if (clearDraft(this.plugin.drafts, id, "edit")) this.plugin.flushDrafts();
    this.editSavers.delete(id);
    this.render();
  }

  /** Grow an edit box with its text, up to the reply box's normal cap. */
  private fitEditBox(ta: HTMLTextAreaElement): void {
    // The momentary "auto" height can shrink the content and clamp the
    // pane's scroll position; put it back once the box has its height.
    const scrollTop = this.contentEl.scrollTop;
    ta.setCssProps({ [BOX_HEIGHT]: "auto" });
    const cap = this.contentEl.clientHeight * EDIT_BOX_MAX_SHARE;
    ta.setCssProps({ [BOX_HEIGHT]: `${Math.min(ta.scrollHeight + 2, Math.max(cap, 80))}px` });
    this.contentEl.scrollTop = scrollTop;
  }

  /** Obsidian's status bar in the pane's own window, if it has one. */
  private statusBarEl(): HTMLElement | null {
    return this.contentEl.ownerDocument.querySelector<HTMLElement>(".status-bar");
  }

  /**
   * How many px of the pane's bottom the status bar covers; also sets it on
   * the pane, so the stylesheet can pad the last card clear of the bar.
   */
  private measureStatusBar(): number {
    const bar = this.statusBarEl();
    const overlap = bottomOverlap(
      this.contentEl.getBoundingClientRect(),
      bar ? bar.getBoundingClientRect() : null,
    );
    const value = `${Math.ceil(overlap)}px`;
    if (this.contentEl.style.getPropertyValue(STATUS_BAR_OVERLAP_VAR) !== value)
      this.contentEl.style.setProperty(STATUS_BAR_OVERLAP_VAR, value);
    return overlap;
  }

  /**
   * Keep the focused compose box's caret line, and its bottom edge with its
   * buttons where they fit, in view above the status bar. Scrolls the pane
   * only when something is hidden.
   */
  private keepComposeInView(ta: HTMLTextAreaElement): void {
    if (ta.ownerDocument.activeElement !== ta) return;
    const pane = this.contentEl.getBoundingClientRect();
    const view = { top: pane.top, bottom: pane.bottom - this.measureStatusBar() };
    const box = ta.getBoundingClientRect();
    const actions = ta.parentElement
      ?.querySelector(":scope > .vf-comments-compose-actions")
      ?.getBoundingClientRect();
    const boxBottom = Math.max(box.bottom, actions?.bottom ?? box.bottom);
    // The caret is always inside the box, so a box wholly in view needs no
    // caret measuring and no scroll.
    if (
      box.top >= view.top + REVEAL_MARGIN &&
      boxBottom <= view.bottom - REVEAL_MARGIN
    )
      return;
    const delta = revealDelta(view, caretLine(ta), boxBottom);
    if (delta !== 0) this.contentEl.scrollTop += delta;
  }

  private focusedSubmitter():
    | ((verb?: "resolved" | "reopened") => Promise<void>)
    | undefined {
    const id = this.focusedCompose()?.dataset.threadId;
    return id ? this.submitters.get(id) : undefined;
  }

  /** True while the card or heading row under `key` is still lit. */
  private isLit(key: string): boolean {
    return this.flash?.key === key && Date.now() < this.flash.until;
  }

  private isCollapsed(id: string): boolean {
    const explicit = this.collapsed.get(id);
    if (explicit !== undefined) return explicit;
    const card = this.listing.cards.find((c) => c.thread.id === id);
    return (
      !!card &&
      collapsedByDefault(
        card.thread.state,
        this.plugin.settings.collapseResolved,
        this.inUse(id),
      )
    );
  }

  /**
   * A comment the reader is working in: unsent reply text, an edit, a
   * focused box, or one just opened for its first words (pendingFocus). It
   * stays listed while its group is hidden and stays open when resolved.
   */
  private inUse(id: string): boolean {
    return (
      (this.drafts.get(id) ?? "").trim() !== "" ||
      this.edits.has(id) ||
      id === this.pendingFocus ||
      id === this.focusedInRender
    );
  }

  /** Post the draft in the focused compose box; false when none is focused. */
  async postFocusedDraft(): Promise<boolean> {
    const submit = this.focusedSubmitter();
    if (!submit) return false;
    await submit();
    return true;
  }

  /**
   * Collapse or expand every comment card. Expanding also unfolds every
   * heading, so "expand all" shows everything; collapsing leaves headings as
   * they are (folding them all would leave only the title).
   */
  setAllCollapsed(value: boolean): void {
    for (const card of this.listing.cards)
      this.collapsed.set(card.thread.id, value);
    if (!value && this.docPath && this.folded.delete(this.docPath))
      this.plugin.saveFolds();
    this.render();
  }

  private replySizeOf(id: string): ReplyBoxSize {
    return this.wholePanel === id ? "panel" : (this.replySizes.get(id) ?? "normal");
  }

  /** Set one reply box's size; the draft and the caret survive the re-render. */
  setReplySize(id: string, size: ReplyBoxSize): void {
    this.rememberDrafts();
    if (size === "panel") {
      this.wholePanel = id;
      this.replySizes.delete(id);
    } else {
      if (this.wholePanel === id) this.wholePanel = null;
      if (size === "bigger") this.replySizes.set(id, "bigger");
      else this.replySizes.delete(id);
    }
    this.pendingFocus = id;
    this.render();
  }

  /**
   * Step the focused reply box (or the one with the whole panel) to its next
   * size. False when there is no such box.
   */
  cycleReplySize(): boolean {
    const id = this.focusedCompose()?.dataset.threadId ?? this.wholePanel;
    if (!id) return false;
    this.setReplySize(id, nextReplyBoxSize(this.replySizeOf(id)));
    return true;
  }

  /** Size every reply box on screen to its setting and its text. */
  private fitReplyBoxes(): void {
    this.contentEl
      .querySelectorAll<HTMLTextAreaElement>("textarea[data-thread-id]")
      .forEach((ta) => this.fitReplyBox(ta));
  }

  private fitReplyBox(ta: HTMLTextAreaElement): void {
    const id = ta.dataset.threadId;
    if (!id) return;
    const size = this.replySizeOf(id);
    const compose = ta.parentElement;
    const resting = isRestingReplyBox(
      size,
      ta.value,
      !!compose && compose.contains(ta.ownerDocument.activeElement),
    );
    compose?.toggleClass("is-resting", resting);
    // The whole panel is laid out by the stylesheet (the box fills it).
    if (size === "panel") {
      ta.setCssProps({ [BOX_HEIGHT]: "" });
      return;
    }
    const style = getComputedStyle(ta);
    const line =
      Number.parseFloat(style.lineHeight) ||
      Number.parseFloat(style.fontSize) * 1.4;
    const frame =
      Number.parseFloat(style.paddingTop) +
      Number.parseFloat(style.paddingBottom) +
      Number.parseFloat(style.borderTopWidth) +
      Number.parseFloat(style.borderBottomWidth);
    const scrollTop = this.contentEl.scrollTop;
    ta.setCssProps({ [BOX_HEIGHT]: "auto" });
    const height = replyBoxHeight(size, {
      // scrollHeight counts the padding but not the border.
      content:
        ta.scrollHeight +
        Number.parseFloat(style.borderTopWidth) +
        Number.parseFloat(style.borderBottomWidth),
      min: line * (resting ? 1 : 2) + frame,
      pane: this.contentEl.clientHeight,
      room: 0,
    });
    // Resting means empty, so one line is the whole height (an empty box's
    // scrollHeight is its two rows).
    ta.setCssProps({ [BOX_HEIGHT]: `${resting ? Math.round(line + frame) : height}px` });
    this.contentEl.scrollTop = scrollTop;
  }

  private rememberDrafts(): void {
    this.contentEl
      .querySelectorAll<HTMLTextAreaElement>("textarea[data-thread-id]")
      .forEach((ta) => {
        const id = ta.dataset.threadId;
        if (!id) return;
        if (ta.value) this.drafts.set(id, ta.value);
        else this.drafts.delete(id);
      });
  }

  render(): void {
    this.rememberDrafts();
    // A reload re-renders while the user may be typing: the comment file just
    // created, the document saved a moment later. Keep the caret where it was.
    const focused = this.focusedCompose();
    const keepFocus = focused
      ? {
          id: focused.dataset.threadId as string,
          start: focused.selectionStart,
          end: focused.selectionEnd,
        }
      : null;
    // The same for an edit box: the one that has the keyboard, or the one
    // just opened, gets it back in the new render.
    const active = this.contentEl.doc.activeElement;
    const editFocus =
      active?.instanceOf(HTMLTextAreaElement) &&
      active.dataset.editThreadId &&
      this.contentEl.contains(active)
        ? {
            id: active.dataset.editThreadId,
            start: active.selectionStart,
            end: active.selectionEnd,
          }
        : this.pendingEditFocus;
    this.pendingEditFocus = null;
    this.submitters.clear();
    this.editSavers.clear();
    const root = this.contentEl;
    // Re-rendering the same document keeps the reader's place: emptying the
    // pane would otherwise put it back at the top on every reload (a reply
    // posted, the file saved by a sync). A different document starts at the top.
    const keepScroll = this.renderedDocPath === this.docPath ? root.scrollTop : 0;
    this.renderedDocPath = this.docPath;
    this.removeChild(this.renderOwner);
    this.renderOwner = this.addChild(new Component());
    root.empty();
    window.requestAnimationFrame(() => this.updateReplyBar());

    if (!this.docPath) {
      root.createDiv({
        cls: "vf-comments-empty",
        text: "Open a Markdown document or a drawing to see its comments.",
      });
      return;
    }

    const { missing, orphans } = this.listing;
    const notCommentFiles = this.listing.notCommentFiles ?? [];
    const all = this.listing.cards;
    const reader = this.plugin.settings.author;
    const hidden = this.plugin.settings.hiddenGroups;
    const judged = all.map((card) => ({
      card,
      state: reviewState(card.thread, reader),
    }));
    this.states = new Map(judged.map((j) => [j.card.thread.id, j.state]));
    const counts = countGroups(judged);
    // A comment being written in stays listed while its group is hidden.
    this.focusedInRender = keepFocus?.id ?? null;
    const cards = judged
      .filter((j) => isShown(j.state, hidden, this.inUse(j.card.thread.id)))
      .map((j) => j.card);
    // A comment file that is missing has no state to hide it by: always listed.
    const shownMissing = missing;

    // The title and the bar stay at the top of the pane while the cards
    // scroll under them, so the jump arrow can be clicked again and again.
    const top = root.createDiv({ cls: "vf-comments-top" });
    const head = top.createDiv({ cls: "vf-comments-header" });
    const title = head.createDiv({
      cls: "vf-comments-doc",
      text: this.docPath.split("/").pop() ?? this.docPath,
    });
    title.title = this.docPath;
    // Development aid, off by default: which build is loaded, to check a reload took.
    if (this.plugin.settings.showBuildInPane) {
      const parts = buildIdentityParts({ ...currentBuildInfo(), version: this.plugin.manifest.version });
      if (parts.length > 0) {
        const lozenge = head.createSpan({
          cls: "vf-comments-build-lozenge",
          text: parts[0],
          title: `Installed build: ${parts.join(BUILD_SEPARATOR)}. Click for the settings.`,
        });
        lozenge.addEventListener("click", () => this.plugin.openSettings());
      }
    }

    const bar = top.createDiv({ cls: "vf-comments-bar" });
    // The jump button leads the bar, left of the counts: lit (filled with the
    // accent) when its walk has somewhere to go, greyed when nothing does. It
    // stays clickable either way; greyed, a click says nothing needs you.
    const walk = this.plugin.settings.jumpButton;
    const lit = walkHasStops(
      this.plugin.walkStopsOf(walk, all, this.listing.items ?? []),
    );
    const jumpBtn = this.iconButton(
      bar,
      "arrow-down",
      lit
        ? `${JUMP_BUTTON_LABEL[walk]} (${shiftClickName(Platform.isMacOS)}: previous)`
        : JUMP_BUTTON_IDLE_LABEL[walk],
      (e) => void this.plugin.jump(walk, e.shiftKey ? "previous" : "next", "button"),
    );
    jumpBtn.addClass("vf-comments-jump-btn");
    jumpBtn.addClass(lit ? "is-lit" : "is-idle");
    const chips = bar.createDiv({ cls: "vf-comments-chips" });
    if (all.length === 0 && missing.length === 0)
      chips.createSpan({ cls: "vf-comments-count", text: "no comments" });
    for (const group of PANE_GROUP_ORDER)
      if (counts[group] > 0)
        this.renderChip(chips, group, counts[group], hidden.includes(group));
    if (this.jumpPlace && Date.now() < this.jumpPlace.until)
      bar.createSpan({ cls: "vf-comments-jump-place", text: this.jumpPlace.text });

    const tools = bar.createDiv({ cls: "vf-comments-pane-tools" });
    const onPdf = this.listing.pdf === true;
    const onDrawing = this.listing.drawing === true || onPdf;
    this.renderAgentTest(root);
    // Items get a line of their own: each comment count above walks and hides
    // a group of cards, and an item is not a card.
    const itemParts = itemCountParts(countItemStates(this.listing.items ?? []));
    if (itemParts.length > 0) {
      const line = root.createDiv({ cls: "vf-comments-item-counts" });
      line.title = TRACKED_HEADINGS_PANE_TOOLTIP;
      line.createSpan({ cls: "vf-comments-item-counts-label", text: TRACKED_HEADINGS_PANE_LABEL });
      for (const part of itemParts) {
        const el = line.createSpan({ cls: `vf-comments-item-count is-${part.state}` });
        el.createSpan({ cls: `vf-comments-item-dot is-${part.state}`, text: ITEM_MARK[part.state].solid });
        el.appendText(part.text);
      }
    }
    // A drawing has no passages to highlight and no outline to lay cards
    // under; it has two ways to start a comment instead.
    const layout = onDrawing ? "flat" : this.plugin.settings.paneLayout;
    if (onPdf) {
      const docPath = this.docPath;
      this.iconButton(
        tools,
        "message-square-plus",
        "Comment on the PDF as a whole",
        () => void this.plugin.commentOnDocument(docPath),
      );
      // Without the viewer's internals (an Obsidian that changed them, a
      // phone) a PDF's comments are listed as comments on the whole file.
      if (this.plugin.canPlacePdfBubbles(docPath)) {
        const placing = this.plugin.isPlacingBubble(docPath);
        const pinBtn = this.iconButton(
          tools,
          "map-pin",
          placing ? "Click a page (Esc cancels)" : "Place a comment bubble",
          () => void this.plugin.placeCommentBubble(null, docPath),
        );
        pinBtn.classList.toggle("is-active", placing);
      }
    } else if (onDrawing) {
      this.iconButton(
        tools,
        "message-square-plus",
        "Comment on the drawing as a whole",
        () => void this.plugin.commentOnDrawing(false, "centre"),
      );
      const placing = this.plugin.isPlacingBubble(this.docPath);
      const pinBtn = this.iconButton(
        tools,
        "map-pin",
        placing
          ? "Click the drawing (Esc cancels)"
          : "Place a comment bubble",
        () => void this.plugin.placeCommentBubble(null, this.docPath),
      );
      pinBtn.classList.toggle("is-active", placing);
    } else {
      const docPath = this.docPath;
      this.iconButton(
        tools,
        "message-square-plus",
        "Comment on this document as a whole",
        () => void this.plugin.commentOnDocument(docPath),
      );
      const highlightBtn = this.iconButton(
        tools,
        "highlighter",
        this.plugin.settings.highlightAnchors
          ? "Turn off highlighting"
          : "Highlight commented passages",
        () => void this.plugin.toggleAnchorHighlights(),
      );
      highlightBtn.classList.toggle(
        "is-active",
        this.plugin.settings.highlightAnchors,
      );
      const layoutBtn = this.iconButton(
        tools,
        LAYOUT_ICON[layout],
        paneLayoutButtonLabel(layout),
        () => void this.plugin.cyclePaneLayout(),
      );
      // An icon id this Obsidian's icon set lacks renders an empty button.
      if (!layoutBtn.querySelector("svg"))
        setIcon(layoutBtn, LAYOUT_ICON_FALLBACK);
      // The first two layouts differ by the icon's shape alone; the third
      // takes the accent colour, because two tinted icons read as one state
      // at this size.
      layoutBtn.classList.toggle("is-active", layout === "full-outline");
    }
    // One button: collapse everything while any shown card is open, else
    // expand everything (and unfold the headings). Both commands remain.
    const toggle = collapseToggle(cards.some((c) => !this.isCollapsed(c.thread.id)));
    this.iconButton(tools, toggle.icon, toggle.label, () =>
      this.setAllCollapsed(toggle.collapse),
    ).addClass("vf-comments-collapse-toggle");
    this.iconButton(tools, "search", "Search comments in the vault", () =>
      this.plugin.searchComments(),
    );
    this.iconButton(tools, "more-horizontal", "More", (e) =>
      this.paneMenu().showAtMouseEvent(e),
    );

    // A document moved or renamed where Obsidian could not follow it: its
    // comments still name the old path. One line, with the fix beside it.
    const shared = all.filter((c) => (c.sharedWith?.length ?? 0) > 0);
    if (shared.length > 0) {
      const others = [...new Set(shared.flatMap((c) => c.sharedWith ?? []))];
      root.createDiv({
        cls: "vf-comments-moved",
        text: `${shared.length === 1 ? "A comment here is" : `${shared.length} comments here are`} also linked from ${others.join(", ")}, and ${shared.length === 1 ? "its" : "their"} doc: names neither, so Repair will not guess which document owns ${shared.length === 1 ? "it" : "them"}. If this note is the copy, use Fork to this note in the card's … menu.`,
      });
    }
    const movedOnly = all.some(
      (c) => c.home === "moved" && (c.sharedWith?.length ?? 0) === 0,
    );
    const linksOnly =
      !movedOnly &&
      all.some(
        (c) => c.linkStale && c.home !== "copy" && (c.sharedWith?.length ?? 0) === 0,
      );
    if (movedOnly || linksOnly) {
      const line = root.createDiv({ cls: "vf-comments-moved" });
      line.createSpan({
        text: movedOnly
          ? "These comments still point at the document's old location · "
          : "Some comment links no longer lead to their files from here · ",
      });
      const repair = line.createEl("button", { text: "Repair", cls: "vf-comments-moved-repair" });
      repair.setAttribute(
        "aria-label",
        "Repair comment links",
      );
      const path = this.docPath;
      repair.addEventListener("click", () => void this.plugin.repairThreadLinks(path));
    }

    // The outline says enough on its own; a document with nothing to show
    // gets one quiet line on how to start.
    const showsOutline =
      layout === "full-outline" && this.listing.headings.length > 0;
    if (cards.length === 0 && shownMissing.length === 0 && notCommentFiles.length === 0) {
      if (all.length > 0 || missing.length > 0)
        root.createDiv({
          cls: "vf-comments-empty",
          text: `Every comment here is in a group that is switched off. Click a count above to show its comments (${modClickName(Platform.isMacOS)} shows a group without jumping).`,
        });
      else if (onPdf)
        root.createDiv({
          cls: "vf-comments-empty",
          text: this.plugin.canPlacePdfBubbles(this.docPath)
            ? "No comments on this PDF yet. Use the two buttons above: one comments on the PDF as a whole, the other places a bubble where you click on a page."
            : "No comments on this PDF yet. Use the button above to comment on it as a whole.",
        });
      else if (onDrawing)
        root.createDiv({
          cls: "vf-comments-empty",
          text: "No comments on this drawing yet. Use the two buttons above: one comments on the drawing as a whole, the other places a bubble where you click next.",
        });
      else if (!showsOutline) {
        const hint = firstCommentHint(this.plugin.newCommentKeyName());
        const empty = root.createDiv({ cls: "vf-comments-empty is-quiet", text: hint.text });
        if (hint.offerHotkeys) {
          empty.appendText(" ");
          const link = empty.createEl("a", { text: "Set up hotkeys", href: "#" });
          link.addEventListener("click", (e) => {
            e.preventDefault();
            this.plugin.openHotkeys();
          });
        }
      }
    }

    // The whole panel belongs to one card's reply box; when that card is no
    // longer listed (resolved and hidden, deleted), the pane comes back.
    if (this.wholePanel && !cards.some((c) => c.thread.id === this.wholePanel))
      this.wholePanel = null;
    root.toggleClass("vf-comments-whole-panel", this.wholePanel !== null);
    const list = root.createDiv({ cls: "vf-comments-list" });
    // Comments on the document as a whole come first, under their own
    // heading; they have no passage to sort or lay out by.
    const { whole, rest: passageCards } = partitionWholeDocument(
      cards,
      (c) => c.wholeDocument === true,
    );
    if (whole.length > 0) {
      list.createDiv({
        cls: "vf-comments-heading is-whole-document",
        text: WHOLE_DOCUMENT_HEADING,
      });
      const byState = [...whole].sort(
        (x, y) => STATE_RANK[this.stateOf(x)] - STATE_RANK[this.stateOf(y)],
      );
      for (const card of byState) this.renderCard(list, card, true);
    }
    if (layout === "flat") {
      // The listing is oldest first; a stable sort keeps that within a state.
      const byState = [...passageCards].sort(
        (x, y) => STATE_RANK[this.stateOf(x)] - STATE_RANK[this.stateOf(y)],
      );
      for (const card of byState) this.renderCard(list, card, true);
    } else {
      const items = this.listing.items ?? [];
      const itemAt = new Map(items.map((i) => [i.heading.from, i]));
      const standing = (h: Heading) => {
        const state = itemAt.get(h.from)?.state;
        return state !== undefined && state !== "closed";
      };
      // From every comment, shown or not: hiding a group does not change
      // whose move an item is.
      const waitingOnThem = itemsWaitingOnOthers(items, commentsByHeading(all), reader);
      const { sections, unplaced } = groupUnderHeadings(
        this.listing.headings,
        passageCards,
        (c) => c.range?.from ?? c.fallbackOffset,
        layout === "full-outline",
        // Items that still stand (open, review, FYI) stay in the outline that
        // shows only commented headings, so it lists everything that still
        // needs someone and every item that can be marked seen.
        (h) => standing(h),
      );
      const headings = this.listing.headings;
      const keys = headingKeys(headings);
      const keyOf = (h: Heading) => keys[headings.indexOf(h)];
      const folded = this.folded.get(this.docPath) ?? new Set<string>();
      const topLevel = Math.min(...headings.map((h) => h.level));
      const titled =
        headings.filter((h) => h.level === 1).length === 1 &&
        headings[0]?.level === 1;
      for (const row of outlineRows(sections, keyOf, (k) => folded.has(k))) {
        if (!row.visible) continue;
        const heading = row.section.heading;
        if (heading)
          this.renderHeading(list, heading, {
            depth: heading.level - topLevel,
            title: titled && heading === headings[0],
            foldable: row.foldable,
            folded: row.folded,
            hidden: row.hidden,
            hiddenOpenItems: row.hiddenHeadings.filter(
              (h) => itemAt.get(h.from)?.state === "open",
            ).length,
            hiddenReviewItems: row.hiddenHeadings.filter(
              (h) => itemAt.get(h.from)?.state === "review",
            ).length,
            item: itemAt.get(heading.from) ?? null,
            waitingOnThem: waitingOnThem.has(heading.from),
            key: row.key as string,
          });
        if (!row.folded)
          for (const card of row.section.items) this.renderCard(list, card, false);
      }
      if (unplaced.length > 0) {
        list.createDiv({
          cls: "vf-comments-heading is-unplaced",
          text: "Not found in the document",
        });
        for (const card of unplaced) this.renderCard(list, card, false);
      }
    }
    if (shownMissing.length > 0) {
      list.createDiv({
        cls: "vf-comments-heading is-unplaced",
        text: `Comment files missing (${shownMissing.length})`,
      });
      const drawing = this.listing.drawing === true;
      const intro = list.createDiv({ cls: "vf-comments-missing-intro" });
      intro.createDiv({
        text: drawing
          ? "These bubbles' comment files were deleted or moved outside Obsidian. If you have the files, put them back or use Repair comment links. Otherwise, remove each bubble."
          : "These comments' files were deleted or moved outside Obsidian. If you have the files, put them back or use Repair comment links. Otherwise:",
      });
      const markers = shownMissing.filter((m) => !m.bubble).map((m) => m.id);
      if (!drawing && markers.length > 0) {
        const n = markers.length;
        const all = intro.createEl("button", {
          text: n === 1 ? "Remove this marker" : `Remove these ${n} markers`,
        });
        all.title = "Remove the markers and their lines (undoable)";
        all.addEventListener("click", () => void this.plugin.removeMissingMarkers(this.docPath, markers));
      }
    }
    for (const m of shownMissing) {
      const el = list.createDiv({ cls: "vf-comments-card is-missing-file" });
      el.createSpan({
        cls: "vf-comments-pill is-missing",
        text: "comment file missing",
      });
      el.createSpan({
        cls: "vf-comments-quote",
        text: ` ${m.id}${m.link ? ` → ${m.link}` : ""}`,
      });
      if (m.bubble) {
        const remove = el.createSpan({
          cls: "vf-comments-pill is-warn is-clickable",
          text: "remove bubble",
        });
        remove.title =
          "A bubble in the drawing points at a comment whose file is gone. Click to take the bubble off the drawing.";
        remove.addEventListener(
          "click",
          () => void this.plugin.removeBubble(m.id, this.docPath),
        );
      } else {
        const remove = el.createSpan({
          cls: "vf-comments-pill is-warn is-clickable",
          text: "remove marker",
        });
        remove.title =
          "Take this comment's marker and comment footnote out of the document (one undo puts them back).";
        remove.addEventListener(
          "click",
          () => void this.plugin.removeMissingMarkers(this.docPath, [m.id]),
        );
      }
    }

    if (notCommentFiles.length > 0) {
      list.createDiv({
        cls: "vf-comments-heading is-unplaced",
        text: `Not comment files (${notCommentFiles.length})`,
      });
      list.createDiv({
        cls: "vf-comments-missing-intro",
        text: "These comments' links lead to files that are not comment files of this document, so nothing is written to, moved or trashed in them from here. If a link is wrong, correct it in the document.",
      });
      for (const n of notCommentFiles) {
        const el = list.createDiv({ cls: "vf-comments-card is-missing-file" });
        el.createSpan({ cls: "vf-comments-pill is-missing", text: "not a comment file" });
        el.createSpan({ cls: "vf-comments-quote", text: ` ${n.id} → ${n.path}: ${n.why}` });
      }
    }

    if (orphans.length > 0) this.renderOrphans(root, orphans);

    // The pinned top reaches over the pane's padding, so nothing scrolls
    // past above or beside it.
    const pad = getComputedStyle(root);
    top.style.top = `-${pad.paddingTop}`;
    top.style.margin = `-${pad.paddingTop} -${pad.paddingRight} 0 -${pad.paddingLeft}`;
    top.style.padding = `${pad.paddingTop} ${pad.paddingRight} 0 ${pad.paddingLeft}`;
    // Scrolling a card into view leaves it below the pinned top, not under it.
    root.style.scrollPaddingTop = `${top.offsetHeight}px`;
    root.scrollTop = keepScroll;
    this.markCurrentHeading();
    if (this.pendingFocus) this.applyPendingFocus();
    else if (keepFocus) this.restoreFocus(keepFocus);
    else if (editFocus) {
      const box = this.contentEl.querySelector<HTMLTextAreaElement>(
        `textarea[data-edit-thread-id="${editFocus.id}"]`,
      );
      if (box) {
        box.focus();
        const end = box.value.length;
        box.setSelectionRange(editFocus.start ?? end, editFocus.end ?? end);
      }
    }
  }

  private stateOf(card: ThreadCard): ReviewState {
    return (
      this.states.get(card.thread.id) ??
      reviewState(card.thread, this.plugin.settings.author)
    );
  }

  /**
   * One group's count, coloured for the group. A click shows or hides the
   * group's comments; a hidden group keeps its chip, hollow, so it can be
   * brought back.
   */
  /**
   * On the test document of "Test with your agent": a box with each check's
   * ✓ or ✗ and one plain line, the verdict when all pass, and the prompt and
   * Clean up at hand.
   */
  private renderAgentTest(root: HTMLElement): void {
    const result = this.plugin.agentTestFor(this.docPath);
    if (!result) return;
    const box = root.createDiv({
      cls: `vf-comments-agent-test ${result.passed ? "is-passed" : result.nothingYet ? "is-waiting" : "is-failed"}`,
    });
    box.createDiv({ cls: "vf-comments-agent-test-title", text: "Test of the agent instructions" });
    if (result.passed)
      box.createDiv({ cls: "vf-comments-agent-test-verdict", text: TEST_PASSED_TEXT });
    const list = box.createEl("ul", { cls: "vf-comments-agent-test-checks" });
    for (const check of result.checks) {
      const li = list.createEl("li", { cls: check.ok ? "is-ok" : "is-bad" });
      li.createSpan({ cls: "vf-comments-agent-test-mark", text: check.ok ? "✓" : "✗" });
      li.createSpan({ text: check.text });
    }
    const buttons = box.createDiv({ cls: "vf-comments-agent-test-buttons" });
    buttons
      .createEl("button", { text: "Show the prompt" })
      .addEventListener("click", () => void this.plugin.showAgentTestPrompt());
    buttons
      .createEl("button", { text: "Clean up the test" })
      .addEventListener("click", () => void this.plugin.cleanUpAgentTest());
  }

  private renderChip(
    parent: HTMLElement,
    group: PaneGroup,
    count: number,
    hidden: boolean,
  ): void {
    const label = [
      chipSentence(group, count, hidden, this.plugin.settings.author.trim() !== ""),
      ...chipHelpLines(group, this.plugin.settings.hiddenGroups, Platform.isMacOS),
    ].join("\n");
    const chip = parent.createEl("button", {
      cls: `vf-comments-chip is-${group}${hidden ? " is-off" : ""}`,
      text: chipText(group, count),
      attr: { "aria-label": label, "aria-pressed": String(!hidden) },
    });
    chip.dataset.group = group;
    chip.addEventListener("click", (e) => {
      e.stopPropagation();
      const action = chipClickAction({
        mod: Platform.isMacOS ? e.metaKey : e.ctrlKey,
        alt: e.altKey,
        shift: e.shiftKey,
      });
      if (action === "toggle") void this.plugin.togglePaneGroup(group);
      else if (action === "solo") void this.plugin.soloPaneGroup(group);
      else void this.plugin.jump("all", action, "button", group);
    });
  }

  /**
   * Comment files of this document that nothing in it points at, in a section
   * that stays closed until opened: each can be read, attached again, or sent
   * to the trash.
   */
  private renderOrphans(parent: HTMLElement, orphans: ThreadCard[]): void {
    const details = parent.createEl("details", { cls: "vf-comments-orphans" });
    details.open = this.orphansOpen;
    details.addEventListener("toggle", () => {
      this.orphansOpen = details.open;
    });
    details.createEl("summary", {
      text: `Orphaned comment files (${orphans.length})`,
    });
    details.createDiv({
      cls: "vf-comments-orphans-hint",
      text: "Comments of this document with no marker and no comment footnote in it: left behind by an undo, or by deleting the text they were on.",
    });
    for (const card of orphans) {
      const { thread } = card;
      const row = details.createDiv({ cls: "vf-comments-orphan" });
      row.dataset.orphanId = thread.id;
      if (this.isLit(`orphan:${thread.id}`)) row.addClass("is-flash");
      const quote = thread.anchor.exact.replace(/\s+/g, " ");
      row.createDiv({
        cls: "vf-comments-quote",
        text: `“${quote.length > QUOTE_MAX_CHARS ? quote.slice(0, QUOTE_MAX_CHARS - 1) + "…" : quote}”`,
      });
      const n = thread.entries.length;
      const where =
        card.range && !card.ambiguous
          ? "passage still in the document"
          : card.range
            ? "passage appears more than once"
            : "passage not in the document";
      row.createDiv({
        cls: "vf-comments-card-meta",
        text: `${thread.id} · ${n === 0 ? "no replies" : n === 1 ? "1 reply" : `${n} replies`} · ${where}`,
      });
      const tools = row.createDiv({ cls: "vf-comments-orphan-tools" });
      this.iconButton(tools, "file-text", "Open comment file", () => {
        void this.openThreadFile(card.file);
      });
      this.iconButton(
        tools,
        "link",
        "Re-attach to the document",
        () => void this.plugin.reattachOrphan(card, this.docPath),
      );
      const trashLabel = "Move this comment file to the trash";
      // A file with entries in it takes a second click.
      let armed = n === 0;
      const trash = this.iconButton(tools, "trash-2", trashLabel, () => {
        if (!armed) {
          armed = true;
          trash.addClass("is-armed");
          trash.setAttribute("aria-label", "Click again to trash");
          return;
        }
        void this.plugin.trashOrphan(card);
      });
    }
  }

  private restoreFocus(at: { id: string; start: number; end: number }): void {
    const ta = this.contentEl.querySelector<HTMLTextAreaElement>(
      `textarea[data-thread-id="${at.id}"]`,
    );
    if (!ta) return;
    ta.focus();
    const max = ta.value.length;
    ta.setSelectionRange(Math.min(at.start, max), Math.min(at.end, max));
  }

  private iconButton(
    parent: HTMLElement,
    icon: string,
    label: string,
    onClick: (event: MouseEvent) => void,
  ): HTMLButtonElement {
    const btn = parent.createEl("button", {
      cls: "clickable-icon vf-comments-icon-btn",
      // Obsidian draws its own tooltip from aria-label; a title as well would
      // stack the browser's tooltip on top of it.
      attr: { "aria-label": label },
    });
    setIcon(btn, icon);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick(e);
    });
    return btn;
  }

  /**
   * One outline row: a fold chevron when something sits under the heading,
   * its words (clicking them scrolls the document there), and, when folded, a
   * count of what the fold hides that still needs someone.
   */
  private renderHeading(
    parent: HTMLElement,
    heading: Heading,
    row: {
      depth: number;
      title: boolean;
      foldable: boolean;
      folded: boolean;
      hidden: ThreadCard[];
      /** Open items among the headings the fold hides. */
      hiddenOpenItems: number;
      /** Review items among the headings the fold hides. */
      hiddenReviewItems: number;
      /** Set when the heading is an item, in any state. */
      item: ReviewItem | null;
      /** True when the item is open or review but its newest comment is the reader's. */
      waitingOnThem: boolean;
      key: string;
    },
  ): void {
    const state = row.item?.state ?? null;
    const waiting = state !== null && needsReader(state) && row.waitingOnThem;
    const itemCls = state
      ? ` is-item is-${state}-item${waiting ? " is-waiting-on-them" : ""}`
      : "";
    const el = parent.createDiv({
      cls: `vf-comments-heading is-level-${heading.level}${row.title ? " is-title" : ""}${row.folded ? " is-folded" : ""}${itemCls}`,
    });
    el.dataset.from = String(heading.from);
    if (this.isLit(headingFlashKey(heading.from))) el.addClass("is-flash");
    el.style.setProperty("--vf-comments-heading-depth", String(row.depth));
    const fold = el.createSpan({ cls: "vf-comments-heading-fold" });
    if (row.foldable) {
      fold.addClass("is-clickable");
      setIcon(fold, row.folded ? "chevron-right" : "chevron-down");
      const label = row.folded ? "Unfold this heading" : "Fold this heading";
      fold.setAttribute("aria-label", label);
      fold.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggleFold(row.key);
      });
    }
    // The seen box: on a review or FYI item, which a ticked box closes.
    if ((state === "review" || state === "fyi") && this.plugin.settings.tickedBoxCloses) {
      const seen = el.createEl("input", { cls: "vf-comments-item-seen", type: "checkbox" });
      seen.title = SEEN_BOX_TITLE;
      seen.setAttribute("aria-label", `Mark seen: ${heading.text}`);
      seen.addEventListener("click", (e) => {
        e.stopPropagation();
        const docPath = this.docPath;
        if (!docPath) return;
        // The box shows the tick at once; the reload redraws the row as closed.
        seen.disabled = true;
        void this.plugin.markItemSeen(docPath, row.key);
      });
    }
    const text = el.createSpan({ cls: "vf-comments-heading-text" });
    if (state) {
      // A shape as well as a colour, so the mark does not rest on hue alone;
      // hollow when the item waits on someone else.
      const dot = text.createSpan({
        cls: `vf-comments-item-dot is-${state}`,
        text: waiting ? ITEM_MARK[state].hollow : ITEM_MARK[state].solid,
      });
      dot.setAttribute(
        "aria-label",
        waiting ? `${ITEM_NAME[state]}, ${WAITING_ON_THEM}` : ITEM_NAME[state],
      );
    }
    text.appendText(heading.text || "(untitled heading)");
    text.title = !row.item || !state
      ? "Show in the document"
      : state === "closed"
        ? `Closed item (${row.item.closedBy === "ticked-box" ? "box ticked" : "by its heading"})`
        : waiting
          ? `${ITEM_NAME[state]}, ${WAITING_ON_THEM}`
          : `${ITEM_NAME[state]}: ${ITEM_MEANING[state]}`;
    text.addEventListener(
      "click",
      () => void this.plugin.revealOffset(this.docPath, heading.from),
    );
    if (waiting)
      el.createSpan({ cls: "vf-comments-heading-waiting", text: WAITING_ON_THEM });
    if (row.folded) {
      const summary = foldSummary(
        row.hidden.map((c) => this.stateOf(c)),
        row.hiddenOpenItems,
        row.hiddenReviewItems,
      );
      if (summary)
        el.createSpan({ cls: "vf-comments-heading-count", text: ` · ${summary}` });
    }
  }

  private renderCard(
    parent: HTMLElement,
    card: ThreadCard,
    showHeading: boolean,
  ): void {
    const { thread } = card;
    const state = this.stateOf(card);
    const collapsed = this.isCollapsed(thread.id);
    // Another document's comment, carried here by a duplicate of it: shown,
    // read-only, until forked (src/core/thread-home.ts).
    const copy = card.home === "copy";
    const problem = hasProblem(card);
    const el = parent.createDiv({
      cls: `vf-comments-card is-${state}${collapsed ? " is-collapsed" : ""}${problem ? " has-problem" : ""}${this.wholePanel === thread.id ? " is-whole-panel-card" : ""}`,
    });
    el.dataset.threadId = thread.id;
    el.dataset.state = state;
    // Right-click on a card opens its "…" menu, except in a text box (whose
    // own menu has paste and spelling) or over selected text (to copy it).
    el.addEventListener("contextmenu", (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("textarea, input, [contenteditable='true']")) return;
      const sel = this.contentEl.win.getSelection();
      if (sel && !sel.isCollapsed && el.contains(sel.anchorNode)) return;
      e.preventDefault();
      // Obsidian's own handler further up would close the menu again.
      e.stopPropagation();
      this.cardMenu(card).showAtMouseEvent(e);
    });
    // A click anywhere in the card shows its spot, not only the head's.
    // A single click waits out the double-click time first: a double-click
    // selects a word to copy, and its first click must not jump.
    let pendingReveal: number | null = null;
    const selectionInCard = () => {
      const sel = this.contentEl.win.getSelection();
      if (!sel || sel.isCollapsed) return "";
      const node = sel.anchorNode;
      return node && el.contains(node) ? sel.toString() : "";
    };
    el.addEventListener("click", (e) => {
      if (pendingReveal !== null) {
        window.clearTimeout(pendingReveal);
        pendingReveal = null;
      }
      const target = nodeOf(e.target, Element);
      const click = {
        onOwnJob: !!target?.closest(CARD_CLICK_OWN_JOB_SELECTOR),
        selectedText: selectionInCard(),
        button: e.button,
        handled: e.defaultPrevented,
        wholePanel: this.wholePanel === thread.id,
        detail: e.detail,
      };
      if (!cardClickReveals(click)) return;
      pendingReveal = window.setTimeout(() => {
        pendingReveal = null;
        if (cardClickReveals({ ...click, selectedText: selectionInCard() }))
          void this.plugin.revealAnchor(card, this.docPath);
      }, CARD_CLICK_DOUBLE_MS);
    });
    if (this.isLit(thread.id)) el.addClass("is-flash");
    if (copy) el.addClass("is-copy");

    // One line: the state, then the passage, muted and cut to fit. The words
    // people came for are the entries below, so the quote only says where.
    const head = el.createDiv({ cls: "vf-comments-card-head" });
    const pill = head.createSpan({
      cls: `vf-comments-pill is-${state}${state === "review" && !copy ? " is-clickable" : ""}`,
      text: state,
    });
    pill.title = STATE_PILL_TITLE[state];
    if (state === "review" && !copy)
      pill.addEventListener("click", (e) => {
        e.stopPropagation();
        void this.plugin.markSeen(card);
      });
    if (problem) {
      // A problem is not a state: a badge beside the state, whatever it is,
      // with a glyph so it does not rest on colour alone. The details and
      // their fixes are in the flags below.
      const badge = head.createSpan({
        cls: "vf-comments-pill is-problems vf-comments-problem-badge",
        text: "⚠ problem",
      });
      badge.title =
        "This comment has a problem: its passage is not found or appears twice, or its marker or comment footnote is missing. The details and their fixes are below.";
    }
    if (hasDraft(this.plugin.drafts, thread.id) && !copy) {
      const mark = head.createSpan({ cls: "vf-comments-draft-mark", text: "draft" });
      mark.title = "Unsent draft, kept on this device";
    }
    if (card.pdf) {
      const at = card.pdf.at;
      const quoteEl = head.createSpan({
        cls: "vf-comments-quote is-drawing",
        text: at ? pdfPlaced(at.page) : PDF_WHOLE,
      });
      quoteEl.title = at
        ? card.pdf.viewer
          ? "Show its bubble on the page"
          : "Placed on this page; open the PDF in Obsidian's viewer to see its bubble"
        : "On the PDF as a whole (no bubble)";
    } else if (card.drawing) {
      const quoteEl = head.createSpan({
        cls: "vf-comments-quote is-drawing",
        text: card.drawing.placed ? DRAWING_PLACED : DRAWING_WHOLE,
      });
      quoteEl.title = card.drawing.placed
        ? "Show its bubble in the drawing"
        : "On the drawing as a whole (no bubble)";
    } else if (card.wholeDocument) {
      const quoteEl = head.createSpan({
        cls: "vf-comments-quote is-whole-document",
        text: WHOLE_DOCUMENT_QUOTE,
      });
      quoteEl.title =
        "On the whole document, not a passage";
    } else {
      const quote = thread.anchor.exact.replace(/\s+/g, " ");
      const quoteEl = head.createSpan({
        cls: "vf-comments-quote",
        text: `“${quote}”`,
      });
      quoteEl.title = `“${quote}”\nClick to show it in the document.`;
    }
    head.addEventListener(
      "click",
      () => void this.plugin.revealAnchor(card, this.docPath),
    );

    const flags = el.createDiv({ cls: "vf-comments-card-flags" });
    if (copy) {
      const badge = flags.createSpan({
        cls: "vf-comments-pill is-warn vf-comments-copy-badge",
        text: `belongs to another document · ${basename(thread.doc).replace(/\.md$/i, "")}`,
      });
      badge.title = `Read-only here: ${thread.doc}'s comment (… menu: Fork to this note)`;
    }
    if (card.anchorFound === false)
      flags.createSpan({
        cls: "vf-comments-pill is-missing",
        text:
          card.fallbackOffset !== null && thread.line
            ? `anchor not found · was on line ${thread.line}`
            : "anchor not found",
      });
    else if (card.ambiguous)
      flags.createSpan({
        cls: "vf-comments-pill is-warn",
        text: "anchor ambiguous",
      });
    else if (card.pdf?.changed) {
      const note = flags.createSpan({ cls: "vf-comments-pill is-edited", text: PDF_CHANGED });
      note.title =
        "The file at this path is not the PDF this comment was placed on. Its bubble stays where it was put, which may no longer be the same spot.";
    } else if (card.passageEdited) {
      const note = flags.createSpan({
        cls: "vf-comments-pill is-edited",
        text: PASSAGE_EDITED_LABEL,
      });
      note.title = `Originally: “${thread.anchor.exact.replace(/\s+/g, " ")}”`;
    }
    if (card.definitionMissing) {
      const pill = flags.createSpan({
        cls: "vf-comments-pill is-warn is-clickable",
        text: "comment footnote missing · restore",
      });
      pill.title = "Put the comment footnote back";
      pill.addEventListener("click", (e) => {
        e.stopPropagation();
        void this.plugin.restoreDefinition(card, this.docPath);
      });
    }
    if (card.markerMissing) {
      const restorable = card.range !== null && !card.ambiguous;
      const pill = flags.createSpan({
        cls: "vf-comments-pill is-warn is-clickable",
        text: restorable ? "marker missing · restore" : "marker missing",
      });
      pill.title = restorable
        ? "Put the marker back after its passage"
        : "Select its passage, then … menu: Move to the selection";
      pill.addEventListener("click", (e) => {
        e.stopPropagation();
        void this.plugin.restoreMarker(card, this.docPath);
      });
    }
    if (!flags.hasChildNodes()) flags.remove();

    const tools = el.createDiv({ cls: "vf-comments-card-tools" });
    if (!copy) {
      // Resolve (or Reopen) sits on the card, as in a shared document's
      // comments; it takes the reply box's text with it when there is any.
      const open = thread.state === "open";
      const stateBtn = this.iconButton(
        tools,
        open ? "check" : "rotate-ccw",
        open ? (state === "fyi" ? FYI_RESOLVE_LABEL : RESOLVE_LABEL) : REOPEN_LABEL,
        () => void this.changeState(card),
      );
      stateBtn.addClass("vf-comments-state-btn");
      if (state === "fyi") stateBtn.addClass("vf-comments-fyi-resolve");
    }
    this.iconButton(
      tools,
      collapsed ? "chevron-right" : "chevron-down",
      collapsed ? "Expand comment" : "Collapse comment",
      () => {
        this.collapsed.set(thread.id, !collapsed);
        this.render();
      },
    );
    this.iconButton(tools, "more-horizontal", "More", (e) =>
      this.cardMenu(card).showAtMouseEvent(e),
    );

    const meta = el.createDiv({ cls: "vf-comments-card-meta" });
    meta.title = thread.id;
    if (collapsed) {
      const last = thread.entries[thread.entries.length - 1];
      const n = thread.entries.length;
      meta.setText(
        `${n} ${n === 1 ? "reply" : "replies"}${last ? ` · last ${this.authorLabel(last.author)} ${last.date}` : ""}`,
      );
      return;
    }
    // The line is cut to fit, so what matters most comes first; the id and
    // the full line are in the tooltip.
    const heading = showHeading && card.heading ? card.heading.text : "";
    const under = heading
      ? `under ${heading.length > HEADING_MAX_CHARS ? heading.slice(0, HEADING_MAX_CHARS - 1) + "…" : heading} · `
      : "";
    const opened = `${under}opened ${thread.opened}${thread.by ? ` by ${this.authorLabel(thread.by)}` : ""}`;
    meta.setText(opened);
    meta.title = `${thread.id}\n${opened}`;

    if (thread.preamble) {
      const pre = el.createDiv({ cls: "vf-comments-entry is-preamble" });
      pre.createDiv({ cls: "vf-comments-entry-meta", text: PREAMBLE_LABEL });
      const body = pre.createDiv({
        cls: "vf-comments-entry-body markdown-rendered",
      });
      void this.renderEntryBody(thread.preamble, body, card.file.path);
    }

    const editable = editableLastEntry(thread, this.plugin.settings.author);
    const editing = this.edits.get(thread.id);
    // An edit opened on an entry that is no longer the reader's last (a reply
    // came in) is dropped here, its text kept as the reply draft.
    if (
      editing &&
      (!editable ||
        editable.index !== editing.target.index ||
        editable.date !== editing.target.date)
    ) {
      if (!this.drafts.get(thread.id)) this.drafts.set(thread.id, editing.draft);
      this.edits.delete(thread.id);
      if (clearDraft(this.plugin.drafts, thread.id, "edit")) this.plugin.flushDrafts();
      new Notice(
        "VF Comments: someone replied after yours, so it can no longer be edited. Your edit is in the reply box.",
      );
    }
    const editingNow = this.edits.get(thread.id);
    thread.entries.forEach((entry, index) => {
      const agent = this.plugin.isAgent(entry.author);
      if (isSeenEntry(entry)) {
        // Read and not answered: worth a line, not an entry's worth of room.
        el.createDiv({
          cls: `vf-comments-entry is-seen${agent ? " is-agent" : ""}`,
          text: `${this.authorLabel(entry.author)} · ${entry.date} · seen`,
        });
        return;
      }
      const entryEl = el.createDiv({
        cls: `vf-comments-entry${agent ? " is-agent" : ""}`,
      });
      const parts = [this.authorLabel(entry.author), entry.date];
      if (entry.verb) parts.push(entry.verb);
      if (entry.fyi && entry.verb !== "resolved") parts.push("fyi");
      if (entry.edited) parts.push(`edited ${entry.edited.slice(11)}`);
      const metaEl = entryEl.createDiv({
        cls: "vf-comments-entry-meta",
        text: parts.join(" · "),
      });
      if (entry.edited) metaEl.title = `Edited ${entry.edited}`;
      const isEditing = editingNow && editingNow.target.index === index;
      if (editable && !copy && editable.index === index && !isEditing) {
        const pencil = metaEl.createEl("button", {
          cls: "clickable-icon vf-comments-entry-edit",
          attr: { "aria-label": EDIT_LABEL },
        });
        setIcon(pencil, "pencil");
        pencil.addEventListener("click", (e) => {
          e.stopPropagation();
          this.startEdit(card);
        });
      }
      if (isEditing && editingNow) {
        this.renderEditBox(entryEl, card, editingNow);
        return;
      }
      const body = entryEl.createDiv({
        cls: "vf-comments-entry-body markdown-rendered",
      });
      if (entry.body)
        void this.renderEntryBody(entry.body, body, card.file.path);
    });

    if (copy) {
      // No reply box: a reply would land in the other document's comment.
      el.createDiv({
        cls: "vf-comments-copy-note",
        text: "Read-only here: this comment belongs to another document. Fork to this note (… menu) to give this note its own.",
      });
      return;
    }
    const size = this.replySizeOf(thread.id);
    const compose = el.createDiv({ cls: `vf-comments-compose is-${size}` });
    if (size === "panel") {
      // What is being replied to, and the way back, stay in sight.
      const panelHead = compose.createDiv({ cls: "vf-comments-panel-head" });
      panelHead.createSpan({
        cls: "vf-comments-panel-title",
        text: card.pdf
          ? "Replying on the PDF"
          : card.drawing
          ? "Replying on the drawing"
          : card.wholeDocument
            ? "Replying on the whole document"
            : `Replying on “${thread.anchor.exact.replace(/\s+/g, " ").slice(0, QUOTE_MAX_CHARS)}”`,
      });
      const back = panelHead.createEl("button", {
        text: "Back (Esc)",
        cls: "vf-comments-panel-back",
      });
      back.title = "Normal reply box (Esc)";
      back.addEventListener("click", () => this.setReplySize(thread.id, "normal"));
    }
    const textarea = compose.createEl("textarea", {
      attr: {
        placeholder:
          thread.entries.length === 0 ? "Write the comment…" : "Reply…",
        rows: "2",
      },
    });
    textarea.dataset.threadId = thread.id;
    const draft = this.drafts.get(thread.id);
    if (draft) textarea.value = draft;
    textarea.addEventListener("input", () => {
      this.drafts.set(thread.id, textarea.value);
      if (this.replySizeOf(thread.id) === "normal") this.fitReplyBox(textarea);
      this.keepComposeInView(textarea);
      this.updateReplyBar();
    });
    textarea.addEventListener("focus", () => {
      this.replyingIn = thread.id;
    });
    textarea.addEventListener("blur", () => this.plugin.flushDrafts());
    // A resting box (empty, keyboard elsewhere) is one line, its buttons
    // still shown; focus anywhere in the compose area opens it, and leaving
    // it closes it again once focus has settled (a click on a button keeps it).
    compose.addEventListener("focusin", () => this.fitReplyBox(textarea));
    compose.addEventListener("focusout", () =>
      window.setTimeout(() => this.fitReplyBox(textarea), 0),
    );
    textarea.addEventListener("keyup", (e) => {
      if (CARET_KEYS.has(e.key)) this.keepComposeInView(textarea);
    });
    // After a render (a size change, a reload while typing) the box gets
    // its height here, so this is where the focused one is brought into view.
    window.requestAnimationFrame(() => {
      this.fitReplyBox(textarea);
      this.keepComposeInView(textarea);
    });

    const actions = compose.createDiv({ cls: "vf-comments-compose-actions" });
    // Pressing a button leaves the keyboard in the box, so the box does not
    // close under the pointer (WebKit gives a clicked button no focus).
    actions.addEventListener("mousedown", (e) => {
      if (nodeOf(e.target, Element)?.closest("button")) e.preventDefault();
    });
    const sizeBtn = actions.createEl("button", {
      cls: "clickable-icon vf-comments-size-btn",
      attr: { "aria-label": REPLY_BOX_NEXT_LABEL[size] },
    });
    setIcon(sizeBtn, size === "panel" ? "minimize-2" : "maximize-2");
    sizeBtn.addEventListener("click", () =>
      this.setReplySize(thread.id, nextReplyBoxSize(size)),
    );
    const submit = async (verb?: "resolved" | "reopened", fyi = false) => {
      const body = textarea.value.trim();
      if (!body && !verb) return;
      textarea.disabled = true;
      try {
        const written = await this.plugin.appendToThread(
          card,
          body,
          replyVerb(card.thread.state, verb, fyi),
          fyi,
        );
        if (written) {
          this.drafts.delete(thread.id);
          textarea.value = "";
          // Posted from the whole panel: back to the thread, to see it there.
          if (this.wholePanel === thread.id) this.setReplySize(thread.id, "normal");
        }
      } finally {
        textarea.disabled = false;
      }
    };
    this.submitters.set(thread.id, submit);
    // One line at any width: [size] [Seen | Cancel] … [FYI] [Reply].
    const seen = actions.createEl("button", {
      text: "Seen",
      cls: "vf-comments-seen-btn",
      attr: { "aria-label": SEEN_TITLE },
    });
    seen.addEventListener("click", () => void this.plugin.markSeen(card));
    const cancel = actions.createEl("button", {
      text: "Cancel",
      cls: "vf-comments-cancel-btn",
      attr: {
        "aria-label":
          thread.entries.length === 0
            ? "Delete this new comment"
            : "Throw away this draft",
      },
    });
    cancel.addEventListener("click", () => void this.cancelDraft(card, textarea));
    actions.createDiv({ cls: "vf-comments-actions-gap" });
    let asFyi: HTMLButtonElement | null = null;
    if (thread.state === "open") {
      asFyi = actions.createEl("button", {
        text: "FYI",
        cls: "vf-comments-fyi-btn",
        attr: { "aria-label": POST_FYI_TITLE },
      });
      asFyi.addEventListener("click", () => void submit(undefined, true));
    }
    const reply = actions.createEl("button", {
      text: thread.entries.length === 0 ? "Post" : "Reply",
      cls: "mod-cta vf-comments-reply-btn",
      attr: {
        "aria-label": `${thread.state === "resolved" ? "Post and reopen" : "Post"} (${postKeyName(this.plugin.settings.postKey, Platform.isMacOS)})`,
      },
    });
    reply.addEventListener("click", () => void submit());
    // Which buttons apply follows the text: Seen or Cancel in one slot, and
    // nothing to post while the box is empty.
    const syncActions = () => {
      const slot = replyLeftSlot(state === "review", textarea.value, thread.entries.length === 0);
      seen.toggle(slot === "seen");
      cancel.toggle(slot === "cancel");
      const empty = textarea.value.trim() === "";
      reply.disabled = empty;
      if (asFyi) asFyi.disabled = empty;
    };
    syncActions();
    textarea.addEventListener("input", syncActions);
    // A pasted or dropped image is saved as an attachment of the comment file
    // and its embed goes in at the caret; text pastes are left alone.
    const insertImages = async (files: FileList | undefined | null) => {
      const images = Array.from(files ?? []).filter((f) =>
        f.type.startsWith("image/"),
      );
      if (images.length === 0) return false;
      for (const image of images) {
        const embed = await this.plugin.saveCommentImage(card, image);
        // Saving the file reloads the pane, which replaces this card's box:
        // write into whichever box is on screen now.
        const box = this.composeBoxFor(thread.id) ?? textarea;
        const at = box.selectionStart;
        const before = box.value.slice(0, at);
        const lead = before && !before.endsWith("\n") ? "\n" : "";
        box.setRangeText(`${lead}${embed}\n`, at, box.selectionEnd, "end");
        this.drafts.set(thread.id, box.value);
      }
      return true;
    };
    textarea.addEventListener("paste", (e) => {
      const files = e.clipboardData?.files;
      if (!Array.from(files ?? []).some((f) => f.type.startsWith("image/")))
        return;
      e.preventDefault();
      void insertImages(files);
    });
    textarea.addEventListener("dragover", (e) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    });
    textarea.addEventListener("drop", (e) => {
      const files = e.dataTransfer?.files;
      if (!Array.from(files ?? []).some((f) => f.type.startsWith("image/")))
        return;
      e.preventDefault();
      void insertImages(files);
    });
    // The posting key (Mod-Enter, or Enter by the setting) is the box's own.
    // The view scope handles Mod-Enter when the pane
    // is the active leaf (and has then already prevented the default); this
    // covers a box focused without the leaf being active, and stops the event
    // reaching any global hotkey bound to the same combination.
    textarea.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.wholePanel === thread.id) {
        e.preventDefault();
        e.stopPropagation();
        this.setReplySize(thread.id, "normal");
        return;
      }
      if (e.key === "Escape") {
        // Leaves the box and keeps the draft; Cancel is what throws it away.
        e.preventDefault();
        e.stopPropagation();
        textarea.blur();
        return;
      }
      // Never Mod-Shift-Enter (or Alt, or an IME's Enter): it goes on to
      // whatever command holds it, unstopped (src/core/reply-box.ts).
      if (!isPostKey(e, this.plugin.settings.postKey)) return;
      e.stopPropagation();
      if (e.defaultPrevented) return;
      e.preventDefault();
      void submit();
    });
  }

  /**
   * The edit box that stands in for an entry's body: Save writes it back
   * (Mod-Enter), Cancel or Esc leaves the entry as it was.
   */
  private renderEditBox(
    entryEl: HTMLElement,
    card: ThreadCard,
    editing: { target: EditTarget; draft: string },
  ): void {
    const id = card.thread.id;
    const wrap = entryEl.createDiv({ cls: "vf-comments-edit" });
    const box = wrap.createEl("textarea", { attr: { rows: "2" } });
    box.dataset.editThreadId = id;
    box.value = editing.draft;
    const original = card.thread.entries[editing.target.index]?.body ?? "";
    box.addEventListener("input", () => {
      editing.draft = box.value;
      const changed =
        box.value.trim() !== original.trim()
          ? putDraft(this.plugin.drafts, id, "edit", box.value, Date.now(), editing.target)
          : clearDraft(this.plugin.drafts, id, "edit");
      if (changed) this.plugin.scheduleDraftSave();
      this.fitEditBox(box);
      this.keepComposeInView(box);
      this.updateReplyBar();
    });
    box.addEventListener("focus", () => {
      this.replyingIn = id;
    });
    box.addEventListener("blur", () => this.plugin.flushDrafts());
    box.addEventListener("keyup", (e) => {
      if (CARET_KEYS.has(e.key)) this.keepComposeInView(box);
    });
    window.requestAnimationFrame(() => {
      this.fitEditBox(box);
      this.keepComposeInView(box);
    });
    const save = async () => {
      if (!box.value.trim()) {
        new Notice("VF Comments: a reply cannot be empty. Delete the comment from its … menu instead.");
        return;
      }
      box.disabled = true;
      try {
        const result = await this.plugin.editLastEntry(card, editing.target, box.value);
        if (result === "saved") this.endEdit(id);
      } finally {
        box.disabled = false;
      }
    };
    this.editSavers.set(id, save);
    const actions = wrap.createDiv({ cls: "vf-comments-compose-actions" });
    const cancel = actions.createEl("button", { text: "Cancel" });
    cancel.title = "Leave the comment as it was (Esc)";
    cancel.addEventListener("click", () => this.endEdit(id));
    const saveBtn = actions.createEl("button", { text: "Save", cls: "mod-cta" });
    saveBtn.title = `Save the edit (${postKeyName(this.plugin.settings.postKey, Platform.isMacOS)})`;
    saveBtn.addEventListener("click", () => void save());
    box.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.endEdit(id);
        return;
      }
      if (!isPostKey(e, this.plugin.settings.postKey)) return;
      e.stopPropagation();
      if (e.defaultPrevented) return;
      e.preventDefault();
      void save();
    });
  }

  /** The pane's rarer actions, behind the header's "…" button. */
  private paneMenu(): Menu {
    const menu = new Menu();
    const path = this.docPath;
    if (path && !this.listing.drawing && !this.listing.pdf) {
      menu.addItem((item) =>
        item
          .setTitle(PANE_MENU_COPY_WITHOUT_COMMENTS)
          .setIcon("clipboard-copy")
          .onClick(() => void this.plugin.copyWithoutComments(null, path)),
      );
      menu.addSeparator();
    }
    if (path && !this.listing.drawing && !this.listing.pdf)
      menu.addItem((item) =>
        item
          .setTitle("Repair comment links for this document")
          .setIcon("link")
          .onClick(() => void this.plugin.repairThreadLinks(path)),
      );
    menu.addItem((item) =>
      item
        .setTitle("Repair comment links in the whole vault")
        .setIcon("wrench")
        .onClick(() => void this.plugin.repairAllThreadLinks()),
    );
    menu.addSeparator();
    if (path)
      menu.addItem((item) =>
        item
          .setTitle("Move this document's comment files to match the settings")
          .setIcon("folder-input")
          .onClick(() => void this.plugin.moveCommentFiles(path)),
      );
    menu.addItem((item) =>
      item
        .setTitle("Move all comment files to match the settings…")
        .setIcon("folder-tree")
        .onClick(() => void this.plugin.moveCommentFiles(null)),
    );
    menu.addSeparator();
    menu.addItem((item) =>
      item
        .setTitle("Agent instructions")
        .setIcon("bot")
        .onClick(() => this.plugin.showAgentNote()),
    );
    menu.addItem((item) =>
      item
        .setTitle(PANE_MENU_OPEN_SETTINGS)
        .setIcon("settings")
        .onClick(() => this.plugin.openSettings()),
    );
    if (path) {
      menu.addSeparator();
      menu.addItem((item) =>
        item
          .setTitle("Delete all comments on this document…")
          .setIcon("trash-2")
          .setWarning(true)
          .onClick(() => void this.plugin.deleteAllComments(path)),
      );
    }
    return menu;
  }

  /**
   * A comment's file in a new tab, in Reading view: it is there to be
   * read, and its entries are edited through the pane (SPEC rule 1).
   */
  private async openThreadFile(file: TFile): Promise<void> {
    await this.app.workspace.getLeaf("tab").openFile(file, { state: { mode: "preview" } });
  }

  /** The rarer things a card can do, behind its "…" button, or a right-click on the card. */
  /**
   * Resolve an open comment or reopen a resolved one, taking the reply box's
   * text with it when there is any (the box posts it), else an empty entry.
   */
  private async changeState(card: ThreadCard): Promise<void> {
    const verb = card.thread.state === "open" ? "resolved" : "reopened";
    const submit = this.submitters.get(card.thread.id);
    const box = this.composeBoxFor(card.thread.id);
    if (submit && box) await submit(verb);
    else await this.plugin.appendToThread(card, "", verb);
  }

  /**
   * Cancel in the reply box: throw the draft away, asking first if it is
   * long, and give the keyboard back to the document. On a thread whose first
   * entry was never posted, Cancel takes the whole thread away again (marker,
   * link line or bubble, and file) and puts back the selection it was started
   * on. Esc is different: it leaves the box and keeps everything.
   */
  private async cancelDraft(card: ThreadCard, textarea: HTMLTextAreaElement): Promise<void> {
    const id = card.thread.id;
    const unposted = card.thread.entries.length === 0;
    if (cancelNeedsConfirm(textarea.value)) {
      const ok = await askConfirm(this.app, unposted
        ? {
            title: "Delete this new comment?",
            body: [
              "Nothing has been posted in it yet: the comment you were writing is deleted, and the new comment is taken out of the document. Esc leaves the box and keeps it.",
              `To the trash: ${card.file.path}`,
            ],
            confirm: "Delete comment",
          }
        : {
            title: "Throw away this draft?",
            body: ["The reply you were writing is deleted. Esc leaves the box and keeps it."],
            confirm: "Throw away",
          });
      if (!ok) return;
    }
    textarea.value = "";
    textarea.dispatchEvent(new Event("input"));
    this.drafts.delete(id);
    textarea.blur();
    this.fitReplyBox(textarea);
    const path = this.docPath ?? card.thread.doc;
    if (unposted) await this.plugin.discardNewThread(card, path);
    else this.plugin.returnToDocument(path);
  }

  private cardMenu(card: ThreadCard): Menu {
    const menu = new Menu();
    if (card.home !== "copy" && (card.sharedWith?.length ?? 0) > 0)
      menu.addItem((item) =>
        item
          .setTitle("Fork to this note")
          .setIcon("git-fork")
          .onClick(() => void this.plugin.forkToThisNote(card, this.docPath)),
      );
    if (card.home === "copy") {
      menu.addItem((item) =>
        item
          .setTitle("Fork to this note")
          .setIcon("git-fork")
          .onClick(() => void this.plugin.forkToThisNote(card, this.docPath)),
      );
      menu.addItem((item) =>
        item
          .setTitle("Open the document it belongs to")
          .setIcon("file-symlink")
          .onClick(() => void this.app.workspace.openLinkText(card.thread.doc, "", "tab")),
      );
      menu.addItem((item) =>
        item
          .setTitle("Open comment file")
          .setIcon("file-text")
          .onClick(() => void this.openThreadFile(card.file)),
      );
      return menu;
    }
    if (card.pdf) {
      // A PDF comment's place is set when it is made; nothing here moves it.
    } else if (card.drawing?.placed)
      menu.addItem((item) =>
        item
          .setTitle("Remove its bubble (the comment stays)")
          .setIcon("map-pin-off")
          .onClick(
            () => void this.plugin.removeBubble(card.thread.id, this.docPath),
          ),
      );
    else if (card.drawing)
      menu.addItem((item) =>
        item
          .setTitle("Place a bubble: click where it goes")
          .setIcon("map-pin")
          .onClick(
            () => void this.plugin.placeCommentBubble(card, this.docPath),
          ),
      );
    else
      menu.addItem((item) =>
        item
          .setTitle("Move to the selection (re-anchor)")
          .setIcon("move")
          .onClick(
            () => void this.plugin.reanchorToSelection(card, this.docPath),
          ),
      );
    menu.addItem((item) =>
      item
        .setTitle(card.thread.state === "open" ? "Resolve" : "Reopen")
        .setIcon(card.thread.state === "open" ? "check" : "rotate-ccw")
        .onClick(() => void this.changeState(card)),
    );
    if (editableLastEntry(card.thread, this.plugin.settings.author))
      menu.addItem((item) =>
        item
          .setTitle("Edit your last reply")
          .setIcon("pencil")
          .onClick(() => this.startEdit(card)),
      );
    menu.addItem((item) =>
      item
        .setTitle("Open comment file")
        .setIcon("file-text")
        .onClick(() => void this.openThreadFile(card.file)),
    );
    menu.addItem((item) =>
      item
        .setTitle("Copy comment ID")
        .setIcon("copy")
        .onClick(() => void navigator.clipboard.writeText(card.thread.id)),
    );
    menu.addItem((item) =>
      item
        .setTitle("Copy link to comment")
        .setIcon("link")
        .onClick(() => {
          void navigator.clipboard.writeText(threadLink(this.app.vault.getName(), card.thread.id));
          new Notice("Comment link copied: it opens this comment in this vault.");
        }),
    );
    menu.addSeparator();
    menu.addItem((item) =>
      item
        .setTitle("Delete comment…")
        .setIcon("trash-2")
        .setWarning(true)
        .onClick(() => void this.plugin.deleteComment(card, this.docPath)),
    );
    return menu;
  }

  /**
   * An author as shown: the handle, a robot mark for agents, and the family
   * and model after it when the setting says so (`reviewer-bot · acme/model-x`).
   */
  private authorLabel(name: string): string {
    const parts = parseAuthor(name);
    const agent = this.plugin.isAgent(name);
    let label = agent ? `🤖 ${parts.handle}` : parts.handle;
    if (this.plugin.settings.showProvenance && parts.family)
      label += ` (${[parts.family, parts.model].filter(Boolean).join("/")})`;
    return label;
  }
}

/**
 * The caret's line in viewport coordinates, measured on a hidden copy of the
 * box laid out the same way (a textarea has no caret rect of its own).
 */
function caretLine(ta: HTMLTextAreaElement): { top: number; bottom: number } {
  const doc = ta.ownerDocument;
  const style = getComputedStyle(ta);
  // In the box's own document, so a popout window measures with its own fonts.
  const mirror = doc.body.createDiv({ cls: "vf-comments-measure-mirror" });
  for (const prop of [
    "fontFamily",
    "fontSize",
    "fontWeight",
    "fontStyle",
    "lineHeight",
    "letterSpacing",
    "wordSpacing",
    "textIndent",
    "textTransform",
    "tabSize",
    "wordBreak",
    "overflowWrap",
    "paddingLeft",
    "paddingRight",
    "paddingTop",
  ] as const)
    mirror.style[prop] = style[prop];
  // clientWidth leaves out the border and any scrollbar, as the text does.
  mirror.style.width = `${
    ta.clientWidth -
    Number.parseFloat(style.paddingLeft) -
    Number.parseFloat(style.paddingRight)
  }px`;
  mirror.textContent = ta.value.slice(0, ta.selectionEnd);
  const mark = mirror.createSpan({ text: "\u200b" });
  const top =
    ta.getBoundingClientRect().top +
    Number.parseFloat(style.borderTopWidth) +
    mark.offsetTop -
    ta.scrollTop;
  const bottom = top + mark.offsetHeight;
  mirror.remove();
  return { top, bottom };
}
