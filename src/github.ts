import * as vscode from "vscode";
import type { CachedVersion } from "./types";

const CACHE_TTL_MS = 5 * 60 * 1000;
const versionCache = new Map<string, CachedVersion>();

interface GitHubRelease {
  tag_name: string;
}

interface GitHubTag {
  name: string;
}

function buildHeaders(token?: string): Record<string, string> {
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

  if (response.status === 403) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    if (remaining === "0") {
      vscode.window.showWarningMessage(
        "GitHub API rate limit exceeded. Add a token in settings.",
      );
    }
  }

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

  const config = vscode.workspace.getConfiguration("gha-version-checker");
  const token = config.get<string>("githubToken");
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

export function clearCache(): void {
  versionCache.clear();
}
