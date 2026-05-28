export interface ActionReference {
  owner: string;
  repo: string;
  currentVersion: string;
  line: number;
  startChar: number;
  endChar: number;
  pinnedSha?: string;
}

export interface CachedVersion {
  version: string;
  timestamp: number;
}

export type VersionComparison = "outdated" | "up-to-date" | "unknown";
