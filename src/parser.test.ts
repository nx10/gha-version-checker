import { describe, it, expect } from "vitest";
import { parseActions, isActionsFile } from "./parser";

const mockDocument = (
  content: string,
  fsPath = ".github/workflows/ci.yml",
  scheme = "file",
) => {
  const lines = content.split("\n");
  return {
    lineCount: lines.length,
    lineAt: (i: number) => ({ text: lines[i] }),
    uri: { fsPath, scheme },
  } as any;
};

describe("parseActions", () => {
  describe("basic parsing", () => {
    it("parses basic action reference", () => {
      const doc = mockDocument("    - uses: actions/checkout@v4");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(1);
      expect(actions[0]).toMatchObject({
        owner: "actions",
        repo: "checkout",
        currentVersion: "v4",
        line: 0,
      });
    });

    it("parses semver version", () => {
      const doc = mockDocument("    - uses: actions/setup-node@v4.0.2");
      const actions = parseActions(doc);
      expect(actions[0].currentVersion).toBe("v4.0.2");
    });

    it("parses major.minor version", () => {
      const doc = mockDocument("    - uses: actions/checkout@v4.1");
      const actions = parseActions(doc);
      expect(actions[0].currentVersion).toBe("v4.1");
    });

    it("handles multiple actions", () => {
      const doc = mockDocument(`
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v4
    - uses: actions/cache@v3`);
      const actions = parseActions(doc);
      expect(actions).toHaveLength(3);
      expect(actions.map((a) => a.repo)).toEqual([
        "checkout",
        "setup-node",
        "cache",
      ]);
    });

    it("handles action with subpath", () => {
      const doc = mockDocument("    - uses: actions/cache/restore@v4");
      const actions = parseActions(doc);
      expect(actions[0]).toMatchObject({
        owner: "actions",
        repo: "cache",
        currentVersion: "v4",
      });
    });

    it("tracks line numbers correctly", () => {
      const doc = mockDocument(`name: CI
on: push
jobs:
  build:
    steps:
      - uses: actions/checkout@v4`);
      const actions = parseActions(doc);
      expect(actions[0].line).toBe(5);
    });

    it("tracks character positions", () => {
      const doc = mockDocument("      - uses: actions/checkout@v4");
      const actions = parseActions(doc);
      expect(actions[0].startChar).toBeGreaterThan(0);
      expect(actions[0].endChar).toBeGreaterThan(actions[0].startChar);
    });
  });

  describe("quoted references", () => {
    it("handles double-quoted uses", () => {
      const doc = mockDocument('    - uses: "actions/checkout@v4"');
      const actions = parseActions(doc);
      expect(actions).toHaveLength(1);
      expect(actions[0].repo).toBe("checkout");
    });

    it("handles single-quoted uses", () => {
      const doc = mockDocument("    - uses: 'actions/checkout@v4'");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(1);
      expect(actions[0].repo).toBe("checkout");
    });
  });

  describe("comments", () => {
    it("skips fully commented lines", () => {
      const doc = mockDocument(`    - uses: actions/checkout@v4
    # - uses: actions/setup-node@v3
    - uses: actions/cache@v3`);
      const actions = parseActions(doc);
      expect(actions).toHaveLength(2);
      expect(actions.map((a) => a.repo)).toEqual(["checkout", "cache"]);
    });

    it("skips indented comment lines", () => {
      const doc = mockDocument(`      # - uses: commented/action@v1`);
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("handles inline comment after action", () => {
      const doc = mockDocument("    - uses: actions/checkout@v4 # pin to v4");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(1);
      expect(actions[0].currentVersion).toBe("v4");
    });
  });

  describe("skipped references", () => {
    it("skips local actions with ./ prefix", () => {
      const doc = mockDocument("    - uses: ./.github/actions/my-action");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("skips local actions with ../ prefix", () => {
      const doc = mockDocument("    - uses: ../shared-actions/my-action");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("skips docker actions", () => {
      const doc = mockDocument("    - uses: docker://alpine:3.8");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("skips docker actions with registry", () => {
      const doc = mockDocument(
        "    - uses: docker://ghcr.io/owner/image:latest",
      );
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("skips malformed references without owner/repo", () => {
      const doc = mockDocument("    - uses: invalid@v1");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("skips lines without uses keyword", () => {
      const doc = mockDocument(`name: CI
on: push
jobs:
  build:
    runs-on: ubuntu-latest`);
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("skips branch references with slashes", () => {
      const doc = mockDocument(
        "    - uses: pypa/gh-action-pypi-publish@release/v1",
      );
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("skips simple branch names", () => {
      const doc = mockDocument("    - uses: actions/checkout@main");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("skips develop branch", () => {
      const doc = mockDocument("    - uses: some/action@develop");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });
  });

  describe("edge cases", () => {
    it("handles empty document", () => {
      const doc = mockDocument("");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("handles document with only whitespace", () => {
      const doc = mockDocument("   \n\n   \n");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(0);
    });

    it("handles uses with extra whitespace", () => {
      const doc = mockDocument("    - uses:   actions/checkout@v4");
      const actions = parseActions(doc);
      expect(actions).toHaveLength(1);
    });

    it("handles different action owners", () => {
      const doc = mockDocument(`
    - uses: actions/checkout@v4
    - uses: docker/build-push-action@v5
    - uses: aws-actions/configure-aws-credentials@v4
    - uses: google-github-actions/setup-gcloud@v2`);
      const actions = parseActions(doc);
      expect(actions).toHaveLength(4);
      expect(actions.map((a) => a.owner)).toEqual([
        "actions",
        "docker",
        "aws-actions",
        "google-github-actions",
      ]);
    });

    it("handles version without v prefix", () => {
      const doc = mockDocument("    - uses: some/action@1.2.3");
      const actions = parseActions(doc);
      expect(actions[0].currentVersion).toBe("1.2.3");
    });
  });

  describe("SHA-pinned references", () => {
    const SHA = "a5ac7e51b41094c92402da3b24376905380afc29";

    it("emits a pin reference with pinnedSha set", () => {
      const doc = mockDocument(`    - uses: actions/checkout@${SHA}`);
      const actions = parseActions(doc);
      expect(actions).toHaveLength(1);
      expect(actions[0]).toMatchObject({
        owner: "actions",
        repo: "checkout",
        pinnedSha: SHA,
        line: 0,
      });
    });

    it("emits a pin reference even with a trailing version comment", () => {
      const doc = mockDocument(`    - uses: actions/checkout@${SHA} # v4.1.1`);
      const actions = parseActions(doc);
      expect(actions).toHaveLength(1);
      expect(actions[0].pinnedSha).toBe(SHA);
    });

    it("does not set pinnedSha for tag references", () => {
      const doc = mockDocument("    - uses: actions/checkout@v4");
      const actions = parseActions(doc);
      expect(actions[0].pinnedSha).toBeUndefined();
    });

    it("normalizes an uppercase SHA to lowercase", () => {
      const doc = mockDocument(
        `    - uses: actions/checkout@${SHA.toUpperCase()}`,
      );
      const actions = parseActions(doc);
      expect(actions[0].pinnedSha).toBe(SHA);
    });

    it("handles a subpath action pinned to a SHA", () => {
      const doc = mockDocument(`    - uses: actions/cache/restore@${SHA}`);
      const actions = parseActions(doc);
      expect(actions[0]).toMatchObject({
        owner: "actions",
        repo: "cache",
        pinnedSha: SHA,
      });
    });
  });
});

describe("isActionsFile", () => {
  describe("workflow files", () => {
    it("returns true for yml files in .github/workflows", () => {
      const doc = mockDocument("", "/project/.github/workflows/ci.yml");
      expect(isActionsFile(doc)).toBe(true);
    });

    it("returns true for yaml files in .github/workflows", () => {
      const doc = mockDocument("", "/project/.github/workflows/ci.yaml");
      expect(isActionsFile(doc)).toBe(true);
    });

    it("handles nested project paths", () => {
      const doc = mockDocument(
        "",
        "/home/user/projects/myapp/.github/workflows/deploy.yml",
      );
      expect(isActionsFile(doc)).toBe(true);
    });

    it("handles Windows paths with forward slashes", () => {
      const doc = mockDocument(
        "",
        "C:/Users/dev/project/.github/workflows/ci.yml",
      );
      expect(isActionsFile(doc)).toBe(true);
    });

    it("handles Windows paths with backslashes", () => {
      const doc = mockDocument(
        "",
        "C:\\Users\\dev\\project\\.github\\workflows\\ci.yml",
      );
      expect(isActionsFile(doc)).toBe(true);
    });
  });

  describe("composite action files", () => {
    it("returns true for action.yml in .github/actions/<name>", () => {
      const doc = mockDocument(
        "",
        "/project/.github/actions/my-action/action.yml",
      );
      expect(isActionsFile(doc)).toBe(true);
    });

    it("returns true for action.yaml in .github/actions/<name>", () => {
      const doc = mockDocument(
        "",
        "/project/.github/actions/my-action/action.yaml",
      );
      expect(isActionsFile(doc)).toBe(true);
    });

    it("returns true for action.yml on Windows paths", () => {
      const doc = mockDocument(
        "",
        "C:\\Users\\dev\\project\\.github\\actions\\setup\\action.yml",
      );
      expect(isActionsFile(doc)).toBe(true);
    });

    it("returns false for action.yml directly under .github/actions (no <name> subdir)", () => {
      const doc = mockDocument("", "/project/.github/actions/action.yml");
      expect(isActionsFile(doc)).toBe(false);
    });
  });

  describe("repo-as-action files", () => {
    it("returns true for action.yml at workspace root", () => {
      const doc = mockDocument("", "/project/action.yml");
      expect(isActionsFile(doc, "/project")).toBe(true);
    });

    it("returns true for action.yaml at workspace root", () => {
      const doc = mockDocument("", "/project/action.yaml");
      expect(isActionsFile(doc, "/project")).toBe(true);
    });

    it("returns true with Windows workspace folder path", () => {
      const doc = mockDocument("", "C:\\Users\\dev\\project\\action.yml");
      expect(isActionsFile(doc, "C:\\Users\\dev\\project")).toBe(true);
    });

    it("tolerates trailing separator on workspace folder path", () => {
      const doc = mockDocument("", "/project/action.yml");
      expect(isActionsFile(doc, "/project/")).toBe(true);
    });

    it("tolerates Windows drive-letter casing mismatch", () => {
      const doc = mockDocument("", "C:\\proj\\action.yml");
      expect(isActionsFile(doc, "c:\\proj")).toBe(true);
    });

    it("returns false for action.yml without workspace folder", () => {
      const doc = mockDocument("", "/project/action.yml");
      expect(isActionsFile(doc)).toBe(false);
    });

    it("returns false for action.yml in workspace subdirectory", () => {
      const doc = mockDocument("", "/project/sub/action.yml");
      expect(isActionsFile(doc, "/project")).toBe(false);
    });

    it("returns false for action.yml in node_modules within workspace", () => {
      const doc = mockDocument("", "/project/node_modules/some-pkg/action.yml");
      expect(isActionsFile(doc, "/project")).toBe(false);
    });
  });

  describe("invalid files", () => {
    it("returns false for non-yaml files in workflows directory", () => {
      const doc = mockDocument("", "/project/.github/workflows/README.md");
      expect(isActionsFile(doc)).toBe(false);
    });

    it("returns false for yaml files outside workflows directory", () => {
      const doc = mockDocument("", "/project/config.yml");
      expect(isActionsFile(doc)).toBe(false);
    });

    it("returns false for non-action yaml files in .github root", () => {
      const doc = mockDocument("", "/project/.github/dependabot.yml");
      expect(isActionsFile(doc)).toBe(false);
    });

    it("returns false for workflow-like path not in .github", () => {
      const doc = mockDocument("", "/project/workflows/ci.yml");
      expect(isActionsFile(doc)).toBe(false);
    });

    it("returns false for files with yml in name but wrong extension", () => {
      const doc = mockDocument("", "/project/.github/workflows/ci.yml.bak");
      expect(isActionsFile(doc)).toBe(false);
    });

    it("returns false for action.yml.bak", () => {
      const doc = mockDocument("", "/project/action.yml.bak");
      expect(isActionsFile(doc, "/project")).toBe(false);
    });

    it("returns false for sibling .github/workflows-archive directory", () => {
      const doc = mockDocument(
        "",
        "/project/.github/workflows-archive/old.yml",
      );
      expect(isActionsFile(doc)).toBe(false);
    });

    it("returns false for sibling .github/workflows.bak directory", () => {
      const doc = mockDocument("", "/project/.github/workflows.bak/ci.yml");
      expect(isActionsFile(doc)).toBe(false);
    });

    it("returns false for nested file inside .github/workflows", () => {
      const doc = mockDocument("", "/project/.github/workflows/sub/ci.yml");
      expect(isActionsFile(doc)).toBe(false);
    });

    it("returns false for git diff scheme", () => {
      const doc = mockDocument("", "/project/.github/workflows/ci.yml", "git");
      expect(isActionsFile(doc)).toBe(false);
    });

    it("returns false for untitled scheme even on a matching path", () => {
      const doc = mockDocument(
        "",
        "/project/.github/workflows/ci.yml",
        "untitled",
      );
      expect(isActionsFile(doc)).toBe(false);
    });
  });
});
