const SHA_TOKEN = /@[a-f0-9]{40}/i;

// Rewrite a pinned `uses:` line to a new commit SHA and record the resolved
// version as a trailing `# <version>` breadcrumb. Comment handling is
// delimiter-only: any existing trailing comment is replaced wholesale (never
// parsed), and one is appended when absent. Safe because a `uses:` value never
// contains `#`.
export function buildPinnedLine(
  lineText: string,
  newSha: string,
  newVersion: string,
): string {
  if (!SHA_TOKEN.test(lineText)) {
    return lineText;
  }
  const withSha = lineText.replace(SHA_TOKEN, `@${newSha}`);
  const hashIndex = withSha.indexOf("#");
  const base = hashIndex >= 0 ? withSha.slice(0, hashIndex) : withSha;
  return `${base.replace(/\s*$/, "")} # ${newVersion}`;
}
