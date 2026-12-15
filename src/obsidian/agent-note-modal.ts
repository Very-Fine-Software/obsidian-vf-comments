import { type App, Modal, Notice, Setting, TFile, normalizePath } from "obsidian";

import type VfCommentsPlugin from "../../main";
import { claudeButtonText, claudeWarningText, hasAgentNote } from "../core/agent-note";

/**
 * Shows the agent instructions for this vault, with two safe actions: copy the
 * text (for any other agent setup) or write it into one file at the vault root
 * between markers, replacing only what sits between them. Nothing else in that
 * file is read or changed, and nothing is written without a click.
 */
export class AgentNoteModal extends Modal {
  constructor(
    app: App,
    private readonly plugin: VfCommentsPlugin,
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    const note = this.plugin.agentNoteBlock();
    const fileName = this.plugin.settings.agentNoteFile;
    contentEl.addClass("vf-comments-agent-note");
    contentEl.createEl("h3", { text: "Agent instructions for this vault" });
    contentEl.createEl("p", {
      text: `How comments are read and written, generated from your current settings. Copy it into any agent's rules, or write it into ${fileName} at the vault root: only the block between the two marker comments is ever replaced.`,
    });
    const ta = contentEl.createEl("textarea", {
      attr: { readonly: "readonly", rows: "18", spellcheck: "false" },
    });
    ta.value = note;

    const file = this.app.vault.getAbstractFileByPath(normalizePath(fileName));
    const status = contentEl.createEl("p", { cls: "vf-comments-agent-note-status" });
    void (async () => {
      if (!(file instanceof TFile)) {
        status.setText(`${fileName} does not exist yet; writing creates it.`);
        return;
      }
      const current = await this.app.vault.cachedRead(file);
      status.setText(
        hasAgentNote(current)
          ? `${fileName} already carries the block; writing replaces it in place.`
          : `${fileName} exists; writing appends the block at the end.`,
      );
    })();

    // Filled once the files are read; created now so it sits above the buttons.
    void this.offerClaudeImport(contentEl.createDiv(), fileName);

    new Setting(contentEl)
      .addButton((b) =>
        b.setButtonText("Copy").onClick(async () => {
          await navigator.clipboard.writeText(note);
          new Notice("VF Comments: agent instructions copied.");
        }),
      )
      .addButton((b) =>
        b
          .setButtonText(`Write to ${fileName}`)
          .setCta()
          .onClick(async () => {
            await this.plugin.writeAgentNote();
            this.close();
          }),
      )
      .addButton((b) => b.setButtonText("Close").onClick(() => this.close()));
  }

  /**
   * The same check as the settings row's status line: a CLAUDE.md (or
   * CLAUDE.local.md) at the vault root that does not import the file keeps
   * Claude Code from reading it. Say so, and offer the one-line import.
   */
  private async offerClaudeImport(contentEl: HTMLElement, fileName: string): Promise<void> {
    const { claude } = await this.plugin.agentNoteStatus();
    if (!claude) return;
    const note = contentEl.createEl("p", { cls: "vf-comments-agent-note-status" });
    note.setText(claudeWarningText(claude.name, fileName));
    new Setting(contentEl).addButton((b) =>
      b.setButtonText(claudeButtonText(claude.name)).onClick(async () => {
        await this.plugin.addClaudeImport(claude.name);
        note.setText(`${claude.name} now reads ${fileName}.`);
        b.setDisabled(true);
      }),
    );
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
