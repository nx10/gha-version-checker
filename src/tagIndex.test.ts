import { describe, it, expect } from "vitest";
import { buildVersionTags, parseNextLink, type RawTag } from "./tagIndex";

const tag = (name: string, sha: string): RawTag => ({ name, commit: { sha } });

describe("buildVersionTags", () => {
  it("builds forward and reverse maps for version tags", () => {
    const { bySha, byTag } = buildVersionTags([
      tag("v4.2.0", "sha_420"),
      tag("v4.1.1", "sha_411"),
    ]);

    expect(byTag.get("v4.2.0")).toBe("sha_420");
    expect(byTag.get("v4.1.1")).toBe("sha_411");
    expect(bySha.get("sha_420")).toBe("v4.2.0");
    expect(bySha.get("sha_411")).toBe("v4.1.1");
  });

  it("filters out non-version tag names", () => {
    const { bySha, byTag } = buildVersionTags([
      tag("v1.0.0", "sha_1"),
      tag("nightly", "sha_2"),
      tag("latest", "sha_3"),
    ]);

    expect(byTag.has("v1.0.0")).toBe(true);
    expect(byTag.has("nightly")).toBe(false);
    expect(byTag.has("latest")).toBe(false);
    expect(bySha.has("sha_2")).toBe(false);
  });

  it("keeps the highest version when tags share a commit", () => {
    const forward = buildVersionTags([
      tag("v4", "shared"),
      tag("v4.1.1", "shared"),
    ]);
    const reversed = buildVersionTags([
      tag("v4.1.1", "shared"),
      tag("v4", "shared"),
    ]);

    expect(forward.bySha.get("shared")).toBe("v4.1.1");
    expect(reversed.bySha.get("shared")).toBe("v4.1.1");
  });

  it("prefers a stable tag over a prerelease on the same commit", () => {
    const forward = buildVersionTags([
      tag("v4.1.1", "shared"),
      tag("v4.1.1-beta", "shared"),
    ]);
    const reversed = buildVersionTags([
      tag("v4.1.1-beta", "shared"),
      tag("v4.1.1", "shared"),
    ]);

    expect(forward.bySha.get("shared")).toBe("v4.1.1");
    expect(reversed.bySha.get("shared")).toBe("v4.1.1");
  });

  it("returns empty maps for no version tags", () => {
    const { bySha, byTag } = buildVersionTags([tag("main", "sha")]);
    expect(byTag.size).toBe(0);
    expect(bySha.size).toBe(0);
  });
});

describe("parseNextLink", () => {
  it("extracts the rel=next URL", () => {
    const header =
      '<https://api.github.com/repositories/1/tags?per_page=100&page=2>; rel="next", ' +
      '<https://api.github.com/repositories/1/tags?per_page=100&page=5>; rel="last"';
    expect(parseNextLink(header)).toBe(
      "https://api.github.com/repositories/1/tags?per_page=100&page=2",
    );
  });

  it("returns null when there is no next link", () => {
    const header =
      '<https://api.github.com/repositories/1/tags?per_page=100&page=1>; rel="prev"';
    expect(parseNextLink(header)).toBeNull();
  });

  it("returns null for a missing header", () => {
    expect(parseNextLink(null)).toBeNull();
  });

  it("handles a next URL containing a comma", () => {
    const header =
      '<https://api.github.com/x/tags?ids=1,2&page=2>; rel="next", ' +
      '<https://api.github.com/x/tags?ids=1,2&page=9>; rel="last"';
    expect(parseNextLink(header)).toBe(
      "https://api.github.com/x/tags?ids=1,2&page=2",
    );
  });
});
