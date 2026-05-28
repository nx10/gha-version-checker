import type * as vscode from "vscode";
import type { ActionReference } from "./types";

const ACTION_PATTERN = /uses:\s*['"]?([^@\s'"]+)@([^\s'"#]+)/;
const SHA_PATTERN = /^[a-f0-9]{40}$/i;
export const SEMVER_TAG_PATTERN = /^v?\d+(\.\d+)*(-[\w.]+)?(\+[\w.]+)?$/;

export function parseActions(document: vscode.TextDocument): ActionReference[] {
  const actions: ActionReference[] = [];

  for (let lineNum = 0; lineNum < document.lineCount; lineNum++) {
    const lineText = document.lineAt(lineNum).text;

    if (lineText.trimStart().startsWith("#")) {
      continue;
    }

    const match = ACTION_PATTERN.exec(lineText);
    if (!match) {
      continue;
    }

    const fullRef = match[1];
    const version = match[2];

    if (fullRef.startsWith(".") || fullRef.startsWith("docker://")) {
      continue;
    }

    const parts = fullRef.split("/");
    if (parts.length < 2) {
      continue;
    }

    // SHA-pinned ref: emit as a pin; the version is resolved later from the
    // repo's tag inventory (requires a GitHub token), not from any comment.
    if (SHA_PATTERN.test(version)) {
      actions.push({
        owner: parts[0],
        repo: parts[1],
        currentVersion: version,
        line: lineNum,
        startChar: match.index!,
        endChar: match.index! + match[0].length,
        pinnedSha: version.toLowerCase(),
      });
      continue;
    }

    // Skip branch refs (contain slashes like release/v1)
    if (version.includes("/")) {
      continue;
    }

    // Skip non-semver refs (main, master, develop, etc.)
    if (!SEMVER_TAG_PATTERN.test(version)) {
      continue;
    }

    actions.push({
      owner: parts[0],
      repo: parts[1],
      currentVersion: version,
      line: lineNum,
      startChar: match.index!,
      endChar: match.index! + match[0].length,
    });
  }

  return actions;
}

const YAML_EXTENSION = /\.ya?ml$/;
const WORKFLOW_PATH = /\/\.github\/workflows\/[^/]+\.ya?ml$/;
const COMPOSITE_ACTION_PATH = /\/\.github\/actions\/.+\/action\.ya?ml$/;

// Normalize separators, strip trailing slashes, and upper-case a Windows
// drive letter — VS Code can report inconsistent drive casing across APIs
// (e.g. `c:\proj` from getWorkspaceFolder vs `C:\proj\...` from a document).
function normalizeFsPath(fsPath: string): string {
  return fsPath
    .replace(/\\/g, "/")
    .replace(/\/+$/, "")
    .replace(
      /^([a-zA-Z]):/,
      (_match, drive: string) => `${drive.toUpperCase()}:`,
    );
}

export function isActionsFile(
  doc: vscode.TextDocument,
  workspaceFolderFsPath?: string,
): boolean {
  if (doc.uri.scheme !== "file") {
    return false;
  }

  const normalized = normalizeFsPath(doc.uri.fsPath);
  if (!YAML_EXTENSION.test(normalized)) {
    return false;
  }

  if (
    WORKFLOW_PATH.test(normalized) ||
    COMPOSITE_ACTION_PATH.test(normalized)
  ) {
    return true;
  }

  if (workspaceFolderFsPath !== undefined) {
    const root = normalizeFsPath(workspaceFolderFsPath);
    return (
      normalized === `${root}/action.yml` ||
      normalized === `${root}/action.yaml`
    );
  }

  return false;
}
