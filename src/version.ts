import semver from "semver";
import type { VersionComparison } from "./types";

export function compareVersions(
  current: string,
  latest: string,
): VersionComparison {
  const normCurrent = semver.coerce(current);
  const normLatest = semver.coerce(latest);

  if (!normCurrent || !normLatest) {
    return "unknown";
  }

  // if pinned to major-only tag (e.g., "v1"), compare only major versions
  const isMajorOnly = /^v?\d+$/.test(current);
  if (isMajorOnly) {
    return semver.major(normCurrent) >= semver.major(normLatest)
      ? "up-to-date"
      : "outdated";
  }

  return semver.gte(normCurrent, normLatest) ? "up-to-date" : "outdated";
}

export function extractMajorVersion(version: string): string | null {
  const parsed = semver.coerce(version);
  return parsed ? `v${semver.major(parsed)}` : null;
}
