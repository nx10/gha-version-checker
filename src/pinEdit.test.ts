import { describe, it, expect } from "vitest";
import { buildPinnedLine } from "./pinEdit";

const OLD_SHA = "a5ac7e51b41094c92402da3b24376905380afc29";
const NEW_SHA = "11bd71901bbe5b1630ceea73d27597364c9af683";

describe("buildPinnedLine", () => {
  it("replaces the SHA and appends a version comment when none exists", () => {
    const line = `      - uses: actions/checkout@${OLD_SHA}`;
    expect(buildPinnedLine(line, NEW_SHA, "v4.2.0")).toBe(
      `      - uses: actions/checkout@${NEW_SHA} # v4.2.0`,
    );
  });

  it("replaces an existing trailing comment wholesale", () => {
    const line = `      - uses: actions/checkout@${OLD_SHA} # v4.1.1`;
    expect(buildPinnedLine(line, NEW_SHA, "v4.2.0")).toBe(
      `      - uses: actions/checkout@${NEW_SHA} # v4.2.0`,
    );
  });

  it("replaces a prose trailing comment, not just a version", () => {
    const line = `      - uses: actions/checkout@${OLD_SHA} # required for submodules`;
    expect(buildPinnedLine(line, NEW_SHA, "v4.2.0")).toBe(
      `      - uses: actions/checkout@${NEW_SHA} # v4.2.0`,
    );
  });

  it("normalizes whitespace before an existing comment", () => {
    const line = `      - uses: actions/checkout@${OLD_SHA}    # v4.1.1`;
    expect(buildPinnedLine(line, NEW_SHA, "v4.2.0")).toBe(
      `      - uses: actions/checkout@${NEW_SHA} # v4.2.0`,
    );
  });

  it("preserves quotes around the ref", () => {
    const line = `      - uses: "actions/checkout@${OLD_SHA}"`;
    expect(buildPinnedLine(line, NEW_SHA, "v4.2.0")).toBe(
      `      - uses: "actions/checkout@${NEW_SHA}" # v4.2.0`,
    );
  });

  it("returns the line unchanged when no SHA is present", () => {
    const line = "      - uses: actions/checkout@v4";
    expect(buildPinnedLine(line, NEW_SHA, "v4.2.0")).toBe(line);
  });
});
