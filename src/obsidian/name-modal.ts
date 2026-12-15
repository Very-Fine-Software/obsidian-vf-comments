import { type App, Modal, Setting } from "obsidian";
import { authorNameProblem } from "../core/thread-file";

/**
 * Asked once, the first time an entry is about to be written with no name set.
 * Resolves with the trimmed name, or null when the person cancels, in which case
 * nothing is written: an entry signed by nobody is worse than no entry.
 */
export class AuthorNameModal extends Modal {
  private value = "";
  private settled = false;
  private problemEl: HTMLElement | null = null;

  constructor(
    app: App,
    private readonly resolve: (name: string | null) => void,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: "Your name on comments" });
    contentEl.createEl("p", {
      text: "Every comment and reply you add is signed with this name, in this vault. You can change it later in the plugin settings.",
    });
    const inputs: HTMLInputElement[] = [];
    new Setting(contentEl).setName("Name").addText((text) => {
      inputs.push(text.inputEl);
      text.setPlaceholder("e.g. alice").onChange((v) => {
        this.value = v;
      });
      text.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          this.submit();
        }
      });
    });
    this.problemEl = contentEl.createEl("p", { cls: "mod-warning" });
    new Setting(contentEl)
      .addButton((b) =>
        b
          .setButtonText("Save")
          .setCta()
          .onClick(() => this.submit()),
      )
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()));
    inputs[0]?.focus();
  }

  private submit(): void {
    const name = this.value.trim();
    const problem = authorNameProblem(name);
    if (problem) {
      this.problemEl?.setText(name ? problem : "");
      return;
    }
    this.settled = true;
    this.resolve(name);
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

export function askAuthorName(app: App): Promise<string | null> {
  return new Promise((resolve) => new AuthorNameModal(app, resolve).open());
}
