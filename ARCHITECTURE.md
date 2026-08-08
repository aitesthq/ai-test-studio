# AI Test Studio (VS Code Extension) - Architecture

This document outlines the architecture, data flow, and UI components of the `ai-test-vscode` extension.

---

## 1. Directory Structure

```text
src/
├── core/
│   └── executeCLICommand.ts     # The bridge between VS Code and the Node.js CLI process.
├── providers/
│   ├── InlineReviewProvider.ts  # Handles the native VS Code Diff viewer and Sequential Queue.
│   ├── ProgressSidebarProvider.ts # The Webview for the secondary progress loader UI.
│   └── SidebarProvider.ts       # The Webview for the primary configuration & command UI.
└── extension.ts                 # Extension entry point, registers commands and providers.
```

---

## 2. Webview Providers & UI State

The UI is built using VS Code's Webview API. To ensure it feels native, the HTML/CSS is styled using VS Code's CSS variables (e.g., `var(--vscode-progressBar-background)`).

- **SidebarProvider**: Acts as the main control center. It dynamically reads from `vscode.ExtensionContext.globalState` to pre-populate user configuration (API Keys, Provider selection). When commands are executed, it disables interactive elements to prevent concurrent execution conflicts.
- **ProgressSidebarProvider**: A dedicated webview that manages the loading spinner and "Task Completed / Failed" states. It receives direct postMessage payloads from the CLI command runner.

---

## 3. The CLI Bridge (`executeCLICommand`)

The extension does not run the AI natively. Instead, it acts as a smart wrapper around `ai-test-cli`. 

- **Child Process Execution**: Uses `spawn` to run the CLI in the background.
- **Environment Injection**: Reads API keys from the extension's global state and injects them as temporary environment variables (e.g., `GEMINI_API_KEY`) so the CLI can run without relying on a global `.env` file.
- **Preview Flag**: Silently injects the `--preview` flag when running `generate` or `fix`. This forces the CLI to retain backup `.bak` files instead of immediately overwriting the real files, allowing the extension to catch them for interactive review.
- **Stream Parsing**: Continuously listens to `stdout` from the CLI. It parses specific strings like `[PREVIEW_GENERATED]` and captures fatal error messages (e.g., "Insufficient Balance") to update the VS Code UI synchronously.

---

## 4. Interactive Review Queue (`InlineReviewProvider`)

The core user experience revolves around safely reviewing the AI's generated code before it saves.

1. **Detection**: `executeCLICommand` extracts paths from `[PREVIEW_GENERATED] original|preview`.
2. **Sequential Queue**: Instead of opening dozens of tabs at once (which would freeze VS Code), the `InlineReviewProvider` maintains an `activeReviews` Map. 
3. **Virtual Documents**: It mounts a `VirtualTextDocumentProvider` so the left side of the diff (`.bak`) can be compared against the actual workspace file.
4. **Resolution Hook**: When the user clicks "Accept", "Reject", or closes the tab, the provider intercepts the `vscode.window.tabGroups.onDidChangeTabs` event, cleans up the temporary files, and automatically pops open the *next* file in the queue until all files have been reviewed.
