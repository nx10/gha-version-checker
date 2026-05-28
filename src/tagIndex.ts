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

function isHigherVersion(a: string, b: string): boolean {
  const ca = semver.coerce(a);
  const cb = semver.coerce(b);
  if (!ca || !cb) {
    return false;
  }
  return semver.gt(ca, cb);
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
    if (existing === undefined || isHigherVersion(tag.name, existing)) {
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
  for (const part of linkHeader.split(",")) {
    const match = /<([^>]+)>;\s*rel="next"/.exec(part);
    if (match) {
      return match[1];
    }
  }
  return null;
}
