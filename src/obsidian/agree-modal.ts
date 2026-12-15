import { type App, Modal, Setting } from "obsidian";

/**
 * Shown after "Comment: agree with recommendation" has ticked the box. Anything typed
 * becomes the first entry of a new comment on the box; an empty box, Escape or
 * Skip resolves null and no comment is opened.
 */
export class AgreeNoteModal extends Modal {
  private value = "";
  private settled = false;

  constructor(
    app: App,
    private readonly heading: string,
    private readonly resolve: (text: string | null) => void,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "Agreed" });
    contentEl.createEl("p", {
      text: `Ticked "do as recommended" under ${this.heading}. Add a comment only if there is something to say; leave it empty to skip.`,
    });
    const area = contentEl.createEl("textarea", {
      cls: "vf-comments-agree-text",
      attr: { rows: "4", placeholder: "Optional comment" },
    });
    area.addEventListener("input", () => {
      this.value = area.value;
    });
    area.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        this.submit();
      }
    });
    new Setting(contentEl)
      .addButton((b) =>
        b
          .setButtonText("Comment")
          .setCta()
          .onClick(() => this.submit()),
      )
      .addButton((b) => b.setButtonText("Skip").onClick(() => this.close()));
    area.focus();
  }

  private submit(): void {
    const text = this.value.trim();
    this.settled = true;
    this.resolve(text || null);
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
    if (!this.settled) {
      this.settled = true;
      this.resolve(null);
    }
  }
}

export function askAgreeNote(app: App, heading: string): Promise<string | null> {
  return new Promise((resolve) => new AgreeNoteModal(app, heading, resolve).open());
}
