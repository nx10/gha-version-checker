import semver from "semver";
import { SEMVER_TAG_PATTERN } from "./parser";

export interface RawTag {
  name: string;
  commit: { sha: string };
}

export interface VersionTags {
  bySha: Map<string, string>;
  byTag: Map<string, string>;
}

// Is `candidate` a better reverse-map entry than `current` for a shared
// commit? Prefer a parseable version over an unparseable one, then a higher
// version, and break ties toward a stable tag over a prerelease.
function isBetterVersion(candidate: string, current: string): boolean {
  const cc = semver.coerce(candidate);
  const ce = semver.coerce(current);
  if (!cc) {
    return false;
  }
  if (!ce) {
    return true;
  }
  if (semver.gt(cc, ce)) {
    return true;
  }
  if (semver.lt(cc, ce)) {
    return false;
  }
  return !candidate.includes("-") && current.includes("-");
}

// Build reverse (sha -> tag) and forward (tag -> sha) maps from raw tag
// entries, keeping only version-like tag names. When several tags share a
// commit (e.g. v4 and v4.1.1), the reverse map keeps the highest version so a
// pinned commit resolves to its most specific release.
export function buildVersionTags(entries: RawTag[]): VersionTags {
  const bySha = new Map<string, string>();
  const byTag = new Map<string, string>();

  for (const tag of entries) {
    if (!SEMVER_TAG_PATTERN.test(tag.name)) {
      continue;
    }
    byTag.set(tag.name, tag.commit.sha);
    const existing = bySha.get(tag.commit.sha);
    if (existing === undefined || isBetterVersion(tag.name, existing)) {
      bySha.set(tag.commit.sha, tag.name);
    }
  }

  return { bySha, byTag };
}

// Extract the `rel="next"` URL from a GitHub `Link` pagination header.
export function parseNextLink(linkHeader: string | null): string | null {
  if (!linkHeader) {
    return null;
  }
  const match = /<([^>]+)>;\s*rel="next"/.exec(linkHeader);
  return match ? match[1] : null;
}
