import * as vscode from "vscode";
import type { CachedVersion } from "./types";
import { buildVersionTags, parseNextLink } from "./tagIndex";
import type { RawTag, VersionTags } from "./tagIndex";

export type { VersionTags } from "./tagIndex";

const CACHE_TTL_MS = 5 * 60 * 1000;
const TAGS_CACHE_TTL_MS = 30 * 60 * 1000;
// ~300 tags is enough to resolve a pin for essentially every action, including
// frequent releasers; pins to versions older than this window go unresolved
// rather than paginating an unbounded number of requests.
const MAX_TAG_PAGES = 3;
const SECRET_KEY = "gha-version-checker.githubToken";

const versionCache = new Map<string, CachedVersion>();
const versionTagsCache = new Map<
  string,
  { tags: VersionTags; timestamp: number }
>();
let secretStorage: vscode.SecretStorage | undefined;

interface GitHubRelease {
  tag_name: string;
}

interface GitHubTag {
  name: string;
}

export function initializeGitHub(context: vscode.ExtensionContext): void {
  secretStorage = context.secrets;
}

async function getToken(): Promise<string | undefined> {
  if (secretStorage) {
    const stored = await secretStorage.get(SECRET_KEY);
    if (stored) {
      return stored;
    }
  }
  const settingToken = vscode.workspace
    .getConfiguration("gha-version-checker")
    .get<string>("githubToken");
  return settingToken || undefined;
}

function buildHeaders(token: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "vscode-gha-version-checker",
  };
  if (token) {
    headers["Authorization"] = `token ${token}`;
  }
  return headers;
}

function getCacheKey(owner: string, repo: string): string {
  return `${owner}/${repo}`;
}

function getCachedVersion(owner: string, repo: string): string | null {
  const cached = versionCache.get(getCacheKey(owner, repo));
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.version;
  }
  return null;
}

function setCachedVersion(owner: string, repo: string, version: string): void {
  versionCache.set(getCacheKey(owner, repo), {
    version,
    timestamp: Date.now(),
  });
}

function warnIfRateLimited(response: Response): void {
  if (
    response.status === 403 &&
    response.headers.get("x-ratelimit-remaining") === "0"
  ) {
    vscode.window.showWarningMessage(
      "GitHub API rate limit exceeded. Run 'GitHub Actions Version Checker: Set GitHub Token' to raise the limit.",
    );
  }
}

async function fetchLatestRelease(
  owner: string,
  repo: string,
  headers: Record<string, string>,
): Promise<string | null> {
  const response = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/releases/latest`,
    { headers },
  );

  if (response.ok) {
    const release = (await response.json()) as GitHubRelease;
    return release.tag_name;
  }

  warnIfRateLimited(response);
  return null;
}

async function fetchLatestTag(
  owner: string,
  repo: string,
  headers: Record<string, string>,
): Promise<string | null> {
  const response = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/tags?per_page=1`,
    { headers },
  );

  if (response.ok) {
    const tags = (await response.json()) as GitHubTag[];
    if (tags.length > 0) {
      return tags[0].name;
    }
  }

  return null;
}

export async function getLatestVersion(
  owner: string,
  repo: string,
): Promise<string | null> {
  const cached = getCachedVersion(owner, repo);
  if (cached) {
    return cached;
  }

  const token = await getToken();
  const headers = buildHeaders(token);

  try {
    let version = await fetchLatestRelease(owner, repo, headers);

    if (!version) {
      version = await fetchLatestTag(owner, repo, headers);
    }

    if (version) {
      setCachedVersion(owner, repo, version);
    }

    return version;
  } catch (error) {
    console.error(`Failed to fetch version for ${owner}/${repo}:`, error);
    return null;
  }
}

function getCachedTags(owner: string, repo: string): VersionTags | null {
  const cached = versionTagsCache.get(getCacheKey(owner, repo));
  if (cached && Date.now() - cached.timestamp < TAGS_CACHE_TTL_MS) {
    return cached.tags;
  }
  return null;
}

// Fetch a repo's version-like tags and their commit SHAs, as both forward and
// reverse maps. Returns null when no token is configured — pin support is
// token-gated because this paginates over potentially many tags.
export async function getVersionTags(
  owner: string,
  repo: string,
): Promise<VersionTags | null> {
  const cached = getCachedTags(owner, repo);
  if (cached) {
    return cached;
  }

  const token = await getToken();
  if (!token) {
    return null;
  }
  const headers = buildHeaders(token);

  const entries: RawTag[] = [];
  try {
    let url: string | null =
      `https://api.github.com/repos/${owner}/${repo}/tags?per_page=100`;
    let page = 0;
    while (url && page < MAX_TAG_PAGES) {
      const response: Response = await fetch(url, { headers });
      if (!response.ok) {
        warnIfRateLimited(response);
        return null;
      }
      const tags = (await response.json()) as RawTag[];
      entries.push(...tags);
      url = parseNextLink(response.headers.get("link"));
      page++;
    }
  } catch (error) {
    console.error(`Failed to fetch tags for ${owner}/${repo}:`, error);
    return null;
  }

  const result = buildVersionTags(entries);
  versionTagsCache.set(getCacheKey(owner, repo), {
    tags: result,
    timestamp: Date.now(),
  });
  return result;
}

export async function setToken(token: string): Promise<void> {
  if (!secretStorage) {
    throw new Error("SecretStorage not initialized");
  }
  await secretStorage.store(SECRET_KEY, token);
}

export async function deleteToken(): Promise<void> {
  if (!secretStorage) {
    throw new Error("SecretStorage not initialized");
  }
  await secretStorage.delete(SECRET_KEY);
}

export function clearCache(): void {
  versionCache.clear();
  versionTagsCache.clear();
}
