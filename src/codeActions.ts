import * as vscode from "vscode";
import { extractMajorVersion } from "./version";

const VERSION_PATTERN = /@([^\s'"#]+)/;

export class UpdateActionVersionProvider implements vscode.CodeActionProvider {
  static readonly providedCodeActionKinds = [vscode.CodeActionKind.QuickFix];

  provideCodeActions(
    document: vscode.TextDocument,
    _range: vscode.Range | vscode.Selection,
    context: vscode.CodeActionContext,
  ): vscode.CodeAction[] {
    const actions: vscode.CodeAction[] = [];

    for (const diagnostic of context.diagnostics) {
      if (diagnostic.source !== "gha-versions") {
        continue;
      }

      const newVersion = this.extractNewVersion(diagnostic.message);
      if (!newVersion) {
        continue;
      }

      const versionRange = this.findVersionRange(document, diagnostic.range);
      if (!versionRange) {
        continue;
      }

      const majorVersion = extractMajorVersion(newVersion);
      if (majorVersion) {
        actions.push(
          this.createUpdateAction(
            document,
            versionRange,
            majorVersion,
            diagnostic,
            true,
          ),
        );
      }

      actions.push(
        this.createUpdateAction(
          document,
          versionRange,
          newVersion,
          diagnostic,
          false,
        ),
      );
    }

    return actions;
  }

  private extractNewVersion(message: string): string | null {
    const match = /→ ([\w./-]+) available/.exec(message);
    return match ? match[1] : null;
  }

  private findVersionRange(
    document: vscode.TextDocument,
    diagnosticRange: vscode.Range,
  ): vscode.Range | null {
    const line = document.lineAt(diagnosticRange.start.line);
    const versionMatch = VERSION_PATTERN.exec(line.text);

    if (!versionMatch) {
      return null;
    }

    const versionStart = line.text.indexOf("@" + versionMatch[1]) + 1;
    const versionEnd = versionStart + versionMatch[1].length;

    return new vscode.Range(
      diagnosticRange.start.line,
      versionStart,
      diagnosticRange.start.line,
      versionEnd,
    );
  }

  private createUpdateAction(
    document: vscode.TextDocument,
    range: vscode.Range,
    version: string,
    diagnostic: vscode.Diagnostic,
    isPreferred: boolean,
  ): vscode.CodeAction {
    const action = new vscode.CodeAction(
      `Update to ${version}`,
      vscode.CodeActionKind.QuickFix,
    );
    action.edit = new vscode.WorkspaceEdit();
    action.edit.replace(document.uri, range, version);
    action.isPreferred = isPreferred;
    action.diagnostics = [diagnostic];
    return action;
  }
}
