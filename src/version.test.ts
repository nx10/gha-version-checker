import { describe, it, expect } from "vitest";
import { compareVersions, extractMajorVersion } from "./version";

describe("compareVersions", () => {
  describe("exact matches", () => {
    it("returns up-to-date for exact match with v prefix", () => {
      expect(compareVersions("v1.2.3", "v1.2.3")).toBe("up-to-date");
    });

    it("returns up-to-date for exact match without v prefix", () => {
      expect(compareVersions("1.2.3", "1.2.3")).toBe("up-to-date");
    });

    it("handles v prefix mismatch as equal", () => {
      expect(compareVersions("v1.2.3", "1.2.3")).toBe("up-to-date");
      expect(compareVersions("1.2.3", "v1.2.3")).toBe("up-to-date");
    });
  });

  describe("outdated detection", () => {
    it("detects outdated major version", () => {
      expect(compareVersions("v1.0.0", "v2.0.0")).toBe("outdated");
      expect(compareVersions("v1.9.9", "v2.0.0")).toBe("outdated");
    });

    it("detects outdated minor version", () => {
      expect(compareVersions("v1.2.0", "v1.3.0")).toBe("outdated");
      expect(compareVersions("v1.2.9", "v1.3.0")).toBe("outdated");
    });

    it("detects outdated patch version", () => {
      expect(compareVersions("v1.2.3", "v1.2.4")).toBe("outdated");
      expect(compareVersions("v1.2.0", "v1.2.10")).toBe("outdated");
    });

    it("detects multiple version components behind", () => {
      expect(compareVersions("v1.0.0", "v2.5.3")).toBe("outdated");
      expect(compareVersions("v1.2.3", "v1.5.0")).toBe("outdated");
    });
  });

  describe("ahead versions", () => {
    it("returns up-to-date when current major is ahead", () => {
      expect(compareVersions("v2.0.0", "v1.0.0")).toBe("up-to-date");
      expect(compareVersions("v3.0.0", "v2.9.9")).toBe("up-to-date");
    });

    it("returns up-to-date when current minor is ahead", () => {
      expect(compareVersions("v1.5.0", "v1.4.0")).toBe("up-to-date");
    });

    it("returns up-to-date when current patch is ahead", () => {
      expect(compareVersions("v1.2.5", "v1.2.4")).toBe("up-to-date");
    });
  });

  describe("major-only tags", () => {
    it("returns up-to-date when major matches latest major", () => {
      expect(compareVersions("v4", "v4.1.0")).toBe("up-to-date");
      expect(compareVersions("v4", "v4.0.0")).toBe("up-to-date");
      expect(compareVersions("v4", "v4.9.9")).toBe("up-to-date");
    });

    it("returns outdated when major is behind", () => {
      expect(compareVersions("v3", "v4.0.0")).toBe("outdated");
      expect(compareVersions("v3", "v4.1.0")).toBe("outdated");
      expect(compareVersions("v1", "v5.0.0")).toBe("outdated");
    });

    it("returns up-to-date when major is ahead", () => {
      expect(compareVersions("v5", "v4.1.0")).toBe("up-to-date");
      expect(compareVersions("v10", "v9.9.9")).toBe("up-to-date");
    });

    it("handles major-only without v prefix", () => {
      expect(compareVersions("4", "v4.1.0")).toBe("up-to-date");
      expect(compareVersions("3", "v4.0.0")).toBe("outdated");
    });
  });

  describe("major.minor versions", () => {
    it("returns outdated when minor is behind", () => {
      expect(compareVersions("v1.2", "v1.2.5")).toBe("outdated");
      expect(compareVersions("v1.2", "v1.3.0")).toBe("outdated");
    });

    it("returns up-to-date when minor matches or ahead", () => {
      expect(compareVersions("v1.3", "v1.2.5")).toBe("up-to-date");
      expect(compareVersions("v1.2", "v1.2.0")).toBe("up-to-date");
    });
  });

  describe("non-semver versions", () => {
    it("returns unknown for branch names", () => {
      expect(compareVersions("main", "v1.0.0")).toBe("unknown");
      expect(compareVersions("master", "v1.0.0")).toBe("unknown");
      expect(compareVersions("develop", "v1.0.0")).toBe("unknown");
    });

    it("returns unknown for special tags", () => {
      expect(compareVersions("v1.0.0", "latest")).toBe("unknown");
      expect(compareVersions("v1.0.0", "nightly")).toBe("unknown");
    });

    it("returns unknown for empty strings", () => {
      expect(compareVersions("", "v1.0.0")).toBe("unknown");
      expect(compareVersions("v1.0.0", "")).toBe("unknown");
      expect(compareVersions("", "")).toBe("unknown");
    });

    it("returns unknown for completely invalid input", () => {
      expect(compareVersions("not-a-version", "also-not")).toBe("unknown");
      expect(compareVersions("abc", "xyz")).toBe("unknown");
    });
  });

  describe("edge cases", () => {
    it("handles double-digit version components", () => {
      expect(compareVersions("v1.9.0", "v1.10.0")).toBe("outdated");
      expect(compareVersions("v1.10.0", "v1.9.0")).toBe("up-to-date");
      expect(compareVersions("v9.0.0", "v10.0.0")).toBe("outdated");
    });

    it("handles triple-digit version components", () => {
      expect(compareVersions("v1.99.0", "v1.100.0")).toBe("outdated");
      expect(compareVersions("v1.2.99", "v1.2.100")).toBe("outdated");
    });

    it("handles zero versions", () => {
      expect(compareVersions("v0.0.1", "v0.0.2")).toBe("outdated");
      expect(compareVersions("v0.1.0", "v0.2.0")).toBe("outdated");
      expect(compareVersions("v0.0.0", "v1.0.0")).toBe("outdated");
    });
  });
});

describe("extractMajorVersion", () => {
  describe("valid versions", () => {
    it("extracts major from full semver with v prefix", () => {
      expect(extractMajorVersion("v1.2.3")).toBe("v1");
      expect(extractMajorVersion("v2.0.0")).toBe("v2");
      expect(extractMajorVersion("v10.5.3")).toBe("v10");
    });

    it("extracts major from full semver without v prefix", () => {
      expect(extractMajorVersion("1.2.3")).toBe("v1");
      expect(extractMajorVersion("4.5.6")).toBe("v4");
    });

    it("extracts major from major-only tag", () => {
      expect(extractMajorVersion("v4")).toBe("v4");
      expect(extractMajorVersion("v1")).toBe("v1");
      expect(extractMajorVersion("3")).toBe("v3");
    });

    it("extracts major from major.minor version", () => {
      expect(extractMajorVersion("v1.2")).toBe("v1");
      expect(extractMajorVersion("4.5")).toBe("v4");
    });

    it("handles double-digit major versions", () => {
      expect(extractMajorVersion("v12.3.4")).toBe("v12");
      expect(extractMajorVersion("v99.0.0")).toBe("v99");
    });

    it("handles triple-digit major versions", () => {
      expect(extractMajorVersion("v100.0.0")).toBe("v100");
      expect(extractMajorVersion("v999.1.2")).toBe("v999");
    });
  });

  describe("invalid versions", () => {
    it("returns null for branch names", () => {
      expect(extractMajorVersion("main")).toBe(null);
      expect(extractMajorVersion("master")).toBe(null);
      expect(extractMajorVersion("develop")).toBe(null);
    });

    it("returns null for special tags", () => {
      expect(extractMajorVersion("latest")).toBe(null);
      expect(extractMajorVersion("nightly")).toBe(null);
    });

    it("returns null for empty string", () => {
      expect(extractMajorVersion("")).toBe(null);
    });

    it("returns null for non-numeric strings", () => {
      expect(extractMajorVersion("abc")).toBe(null);
    });
  });

  describe("edge cases", () => {
    it("handles version with prerelease suffix", () => {
      expect(extractMajorVersion("v1.2.3-beta")).toBe("v1");
      expect(extractMajorVersion("v2.0.0-rc.1")).toBe("v2");
    });

    it("handles version with build metadata", () => {
      expect(extractMajorVersion("v1.2.3+build.123")).toBe("v1");
    });

    it("handles zero major version", () => {
      expect(extractMajorVersion("v0.1.0")).toBe("v0");
      expect(extractMajorVersion("0.0.1")).toBe("v0");
    });
  });
});
