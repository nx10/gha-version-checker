import * as vscode from "vscode";
import { isWorkflowFile } from "./parser";
import { clearCache, deleteToken, initializeGitHub, setToken } from "./github";
import { initializeChecker, checkWorkflowFile } from "./checker";
import { UpdateActionVersionProvider } from "./codeActions";

export function activate(context: vscode.ExtensionContext): void {
  initializeGitHub(context);
  initializeChecker(context);
  registerCommands(context);
  registerCodeActions(context);
  registerEventHandlers(context);
  checkOpenWorkflows();
}

function registerCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand("gha-version-checker.checkVersions", () => {
      const editor = vscode.window.activeTextEditor;
      if (editor && isWorkflowFile(editor.document)) {
        checkWorkflowFile(editor.document);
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
      { pattern: "**/.github/workflows/*.{yml,yaml}" },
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
    vscode.workspace.onDidOpenTextDocument((doc) => {
      if (isWorkflowFile(doc)) {
        checkWorkflowFile(doc);
      }
    }),
  );

  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (isWorkflowFile(doc)) {
        checkWorkflowFile(doc);
      }
    }),
  );

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor && isWorkflowFile(editor.document)) {
        checkWorkflowFile(editor.document);
      }
    }),
  );
}

function checkOpenWorkflows(): void {
  for (const editor of vscode.window.visibleTextEditors) {
    if (isWorkflowFile(editor.document)) {
      checkWorkflowFile(editor.document);
    }
  }
}

export function deactivate(): void {
  clearCache();
}
