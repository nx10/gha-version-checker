import * as vscode from "vscode";
import type { ActionReference } from "./types";
import { parseActions } from "./parser";
import { getLatestVersion, getVersionTags } from "./github";
import { compareVersions } from "./version";

let diagnosticCollection: vscode.DiagnosticCollection;
let outdatedDecorationType: vscode.TextEditorDecorationType;
let upToDateDecorationType: vscode.TextEditorDecorationType;

export function initializeChecker(context: vscode.ExtensionContext): void {
  diagnosticCollection =
    vscode.languages.createDiagnosticCollection("gha-versions");
  context.subscriptions.push(diagnosticCollection);

  outdatedDecorationType = vscode.window.createTextEditorDecorationType({
    after: {
      margin: "0 0 0 1em",
      color: new vscode.ThemeColor("editorWarning.foreground"),
    },
  });

  upToDateDecorationType = vscode.window.createTextEditorDecorationType({
    after: {
      margin: "0 0 0 1em",
      color: new vscode.ThemeColor("editorInfo.foreground"),
    },
  });

  context.subscriptions.push(outdatedDecorationType);
  context.subscriptions.push(upToDateDecorationType);
}

interface CheckResult {
  action: ActionReference;
  currentVersion: string | null;
  latest: string | null;
}

// Resolve the comparable current version and latest version for an action.
// For a SHA pin, the current version is reverse-looked-up from the repo's tag
// inventory (token-gated); currentVersion is null when it cannot be resolved
// (no token, or pinned to an untagged commit), signalling the action is skipped.
async function resolveAction(action: ActionReference): Promise<CheckResult> {
  const latest = await getLatestVersion(action.owner, action.repo);

  if (!action.pinnedSha) {
    return { action, currentVersion: action.currentVersion, latest };
  }

  const tags = await getVersionTags(action.owner, action.repo);
  const currentVersion = tags?.bySha.get(action.pinnedSha) ?? null;
  return { action, currentVersion, latest };
}

async function fetchVersions(
  actions: ActionReference[],
): Promise<CheckResult[]> {
  return Promise.all(actions.map(resolveAction));
}

function createDiagnostic(
  action: ActionReference,
  currentVersion: string,
  latest: string,
): vscode.Diagnostic {
  const range = new vscode.Range(
    action.line,
    action.startChar,
    action.line,
    action.endChar,
  );

  const diagnostic = new vscode.Diagnostic(
    range,
    `${action.owner}/${action.repo}: ${currentVersion} → ${latest} available`,
    vscode.DiagnosticSeverity.Warning,
  );

  diagnostic.source = "gha-versions";
  diagnostic.code = {
    value: "outdated-action",
    target: vscode.Uri.parse(
      `https://github.com/${action.owner}/${action.repo}/releases`,
    ),
  };

  return diagnostic;
}

function createDecoration(
  action: ActionReference,
  text: string,
): vscode.DecorationOptions {
  return {
    range: new vscode.Range(
      action.line,
      action.startChar,
      action.line,
      action.endChar,
    ),
    renderOptions: {
      after: { contentText: text },
    },
  };
}

export async function checkActionsFile(
  document: vscode.TextDocument,
): Promise<void> {
  const actions = parseActions(document);
  const diagnostics: vscode.Diagnostic[] = [];
  const outdatedDecorations: vscode.DecorationOptions[] = [];
  const upToDateDecorations: vscode.DecorationOptions[] = [];

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Window,
      title: "Checking GitHub Actions versions...",
    },
    async () => {
      const results = await fetchVersions(actions);

      for (const { action, currentVersion, latest } of results) {
        if (!latest || !currentVersion) {
          continue;
        }

        const status = compareVersions(currentVersion, latest);

        if (status === "outdated") {
          diagnostics.push(createDiagnostic(action, currentVersion, latest));
          outdatedDecorations.push(
            createDecoration(action, `  ⚠️ ${latest} available`),
          );
        } else if (status === "up-to-date") {
          upToDateDecorations.push(createDecoration(action, "  ✓ latest"));
        }
      }
    },
  );

  diagnosticCollection.set(document.uri, diagnostics);
  applyDecorations(document, outdatedDecorations, upToDateDecorations);

  if (diagnostics.length > 0) {
    vscode.window.showInformationMessage(
      `Found ${diagnostics.length} outdated GitHub Action(s)`,
    );
  }
}

function applyDecorations(
  document: vscode.TextDocument,
  outdated: vscode.DecorationOptions[],
  upToDate: vscode.DecorationOptions[],
): void {
  const editors = vscode.window.visibleTextEditors.filter(
    (e) => e.document.uri.toString() === document.uri.toString(),
  );

  for (const editor of editors) {
    editor.setDecorations(outdatedDecorationType, outdated);
    editor.setDecorations(upToDateDecorationType, upToDate);
  }
}
