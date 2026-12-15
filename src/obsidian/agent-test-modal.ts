import { type App, Modal, Notice, Setting } from "obsidian";

import type VfCommentsPlugin from "../../main";

/**
 * The prompt to hand an agent for "Test with your agent", with Copy, and
 * Clean up for a test that is no longer wanted. The results show in the
 * comments pane while the test document is open.
 */
export class AgentTestModal extends Modal {
  constructor(
    app: App,
    private readonly plugin: VfCommentsPlugin,
    private readonly prompt: string,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.addClass("vf-comments-agent-note");
    contentEl.createEl("h3", { text: "Test with your agent" });
    contentEl.createEl("p", {
      text: "Hand your agent this prompt. The comments pane shows what it got right and wrong while the test document is open, and updates as the agent writes.",
    });
    const ta = contentEl.createEl("textarea", {
      cls: "vf-comments-agent-test-prompt",
      attr: { readonly: "readonly", rows: "3", spellcheck: "false" },
    });
    ta.value = this.prompt;
    new Setting(contentEl)
      .addButton((b) =>
        b
          .setButtonText("Copy")
          .setCta()
          .onClick(async () => {
            await navigator.clipboard.writeText(this.prompt);
            new Notice("VF Comments: prompt copied.");
          }),
      )
      .addButton((b) =>
        b.setButtonText("Clean up the test").onClick(async () => {
          this.close();
          await this.plugin.cleanUpAgentTest();
        }),
      )
      .addButton((b) => b.setButtonText("Close").onClick(() => this.close()));
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
