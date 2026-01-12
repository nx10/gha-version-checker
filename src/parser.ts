import type * as vscode from "vscode";
import type { ActionReference } from "./types";

const ACTION_PATTERN = /uses:\s*['"]?([^@\s'"]+)@([^\s'"#]+)/;
const SHA_PATTERN = /^[a-f0-9]{40}$/i;
const SEMVER_TAG_PATTERN = /^v?\d+(\.\d+)*(-[\w.]+)?(\+[\w.]+)?$/;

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

    // Skip SHAs
    if (SHA_PATTERN.test(version)) {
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

export function isWorkflowFile(doc: vscode.TextDocument): boolean {
  const path = doc.uri.fsPath;
  const isInWorkflowDir =
    path.includes(".github/workflows") || path.includes(".github\\workflows");
  const isYaml = path.endsWith(".yml") || path.endsWith(".yaml");
  return isInWorkflowDir && isYaml;
}
