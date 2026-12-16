import { type App, type ButtonComponent, Modal, Setting } from "obsidian";

export interface ConfirmOptions {
  title: string;
  /** What will happen, one paragraph per string. */
  body: string[];
  /** The label of the button that goes ahead. */
  confirm: string;
  /** Draw the button that goes ahead as a warning (the default); false for one that loses nothing. */
  warning?: boolean;
}

/**
 * Asks before something that takes a comment away. Resolves true only on the
 * confirm button; Cancel, Escape and closing the dialog all resolve false.
 */
class ConfirmModal extends Modal {
  private settled = false;

  constructor(
    app: App,
    private readonly options: ConfirmOptions,
    private readonly resolve: (confirmed: boolean) => void,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.createEl("h3", { text: this.options.title });
    for (const paragraph of this.options.body)
      contentEl.createEl("p", { text: paragraph });
    new Setting(contentEl)
      .addButton((b) =>
        {
          b.setButtonText(this.options.confirm).onClick(() => this.settle(true));
          if (this.options.warning === false) b.setCta();
          else markDestructive(b);
        },
      )
      .addButton((b) =>
        b.setButtonText("Cancel").onClick(() => this.settle(false)),
      );
  }

  private settle(confirmed: boolean): void {
    this.settled = true;
    this.resolve(confirmed);
    this.close();
  }

  onClose(): void {
    this.contentEl.empty();
    if (!this.settled) {
      this.settled = true;
      this.resolve(false);
    }
  }
}

export function askConfirm(
  app: App,
  options: ConfirmOptions,
): Promise<boolean> {
  return new Promise((resolve) =>
    new ConfirmModal(app, options, resolve).open(),
  );
}

/**
 * Mark a button as one that destroys something, with the class setWarning
 * added. setWarning is deprecated and its replacement, setDestructive, needs
 * Obsidian 1.13.0; the class is styled red in every version the plugin supports.
 */
export function markDestructive(button: ButtonComponent): ButtonComponent {
  button.buttonEl.addClass("mod-warning");
  return button;
}
