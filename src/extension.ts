import * as vscode from "vscode";
import { isActionsFile } from "./parser";
import { clearCache, deleteToken, initializeGitHub, setToken } from "./github";
import { initializeChecker, checkActionsFile } from "./checker";
import { UpdateActionVersionProvider } from "./codeActions";

export function activate(context: vscode.ExtensionContext): void {
  initializeGitHub(context);
  initializeChecker(context);
  registerCommands(context);
  registerCodeActions(context);
  registerEventHandlers(context);
  checkOpenActionsFiles();
}

function maybeCheck(doc: vscode.TextDocument): void {
  const folder = vscode.workspace.getWorkspaceFolder(doc.uri);
  if (isActionsFile(doc, folder?.uri.fsPath)) {
    checkActionsFile(doc);
  }
}

function registerCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand("gha-version-checker.checkVersions", () => {
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        maybeCheck(editor.document);
      }
    }),
    vscode.commands.registerCommand(
      "gha-version-checker.setToken",
      async () => {
        const token = await vscode.window.showInputBox({
          title: "GitHub Personal Access Token",
          prompt:
            "Increases the GitHub API rate limit from 60 to 5,000 requests/hour. No scopes required.",
          password: true,
          ignoreFocusOut: true,
          placeHolder: "ghp_...",
        });
        if (token === undefined) {
          return;
        }
        if (token.length === 0) {
          await deleteToken();
          clearCache();
          vscode.window.showInformationMessage("GitHub token cleared.");
          return;
        }
        await setToken(token);
        clearCache();
        vscode.window.showInformationMessage("GitHub token saved.");
      },
    ),
    vscode.commands.registerCommand(
      "gha-version-checker.clearToken",
      async () => {
        await deleteToken();
        clearCache();
        vscode.window.showInformationMessage("GitHub token cleared.");
      },
    ),
  );
}

function registerCodeActions(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.languages.registerCodeActionsProvider(
      [
        { scheme: "file", pattern: "**/.github/workflows/*.{yml,yaml}" },
        {
          scheme: "file",
          pattern: "**/.github/actions/**/action.{yml,yaml}",
        },
        { scheme: "file", pattern: "**/action.{yml,yaml}" },
      ],
      new UpdateActionVersionProvider(),
      {
        providedCodeActionKinds:
          UpdateActionVersionProvider.providedCodeActionKinds,
      },
    ),
  );
}

function registerEventHandlers(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument(maybeCheck),
  );

  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument(maybeCheck),
  );

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor) {
        maybeCheck(editor.document);
      }
    }),
  );
}

function checkOpenActionsFiles(): void {
  for (const editor of vscode.window.visibleTextEditors) {
    maybeCheck(editor.document);
  }
}

export function deactivate(): void {
  clearCache();
}
