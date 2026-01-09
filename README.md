# GitHub Actions Version Checker

Check for outdated GitHub Actions in your workflow files.

![Demo](assets/demo.gif)

## Features

- Inline diagnostics showing outdated actions directly in workflow files
- Quick fixes to update to latest major or exact version
- Auto-checks on file open and save

## Installation

Search for "GitHub Actions Version Checker" in the VS Code extension marketplace, or:
```
ext install nx10.gha-version-checker
```

## Configuration

| Setting | Description | Default |
|---------|-------------|---------|
| `gha-version-checker.githubToken` | GitHub personal access token (no scopes needed) | — |

Adding a token increases the rate limit from 60 to 5,000 requests/hour. [Create a token here](https://github.com/settings/tokens) with no permissions required.

## How it works

The extension parses `uses:` declarations in `.github/workflows/*.yml` files and checks the latest release via the GitHub API. Actions pinned to:

- Major tags (e.g., `v4`) are compared against the latest major version
- Semver tags (e.g., `v4.1.2`) are compared against the latest release
- SHA commits are skipped (assumed intentionally pinned)
- Branches (e.g., `main`) are marked as unknown

## License

MIT