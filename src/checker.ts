import * as vscode from "vscode";
import type { ActionReference } from "./types";
import { parseActions } from "./parser";
import { getLatestVersion, getVersionTags } from "./github";
import type { VersionTags } from "./github";
import { compareVersions } from "./version";

// Inline indicators appended after a `uses:` line. Written as Unicode escapes
// so the source stays ASCII and the exact code points are unambiguous (the
// warning sign needs the U+FE0F variation selector to render in color).
const WARNING_ICON = "\u26A0\uFE0F"; // ⚠️
const CHECK_ICON = "\u2705"; // ✅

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

interface RepoInfo {
  latest: string | null;
  tags: VersionTags | null;
}

function repoKey(action: ActionReference): string {
  return `${action.owner}/${action.repo}`;
}

// Fetch latest version once per repo (and the tag inventory once per repo that
// has pinned refs), so duplicate references to the same action within a file
// don't each trigger their own API calls.
async function fetchRepoInfo(
  actions: ActionReference[],
): Promise<Map<string, RepoInfo>> {
  const pinnedRepos = new Set(actions.filter((a) => a.pinnedSha).map(repoKey));
  const keys = [...new Set(actions.map(repoKey))];

  const entries = await Promise.all(
    keys.map(async (key) => {
      const [owner, repo] = key.split("/");
      const latest = await getLatestVersion(owner, repo);
      const tags = pinnedRepos.has(key)
        ? await getVersionTags(owner, repo)
        : null;
      return [key, { latest, tags }] as const;
    }),
  );

  return new Map(entries);
}

// Resolve the comparable current and latest versions for each action. For a
// SHA pin, the current version is reverse-looked-up from the repo's tag
// inventory; currentVersion is null when it cannot be resolved (no token, or
// pinned to an untagged commit), signalling the action is skipped.
async function fetchVersions(
  actions: ActionReference[],
): Promise<CheckResult[]> {
  const repoInfo = await fetchRepoInfo(actions);

  return actions.map((action) => {
    const info = repoInfo.get(repoKey(action))!;

    if (!action.pinnedSha) {
      return {
        action,
        currentVersion: action.currentVersion,
        latest: info.latest,
      };
    }

    const currentVersion = info.tags?.bySha.get(action.pinnedSha) ?? null;
    return { action, currentVersion, latest: info.latest };
  });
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
            createDecoration(action, `  ${WARNING_ICON} ${latest} available`),
          );
        } else if (status === "up-to-date") {
          upToDateDecorations.push(
            createDecoration(action, `  ${CHECK_ICON} latest`),
          );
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
