"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/extension.ts
var extension_exports = {};
__export(extension_exports, {
  activate: () => activate,
  deactivate: () => deactivate
});
module.exports = __toCommonJS(extension_exports);
var vscode5 = __toESM(require("vscode"));

// src/core/executeCLICommand.ts
var vscode = __toESM(require("vscode"));
var import_child_process = require("child_process");
var path = __toESM(require("path"));
var fs = __toESM(require("fs"));
var currentChild = null;
function killCurrentChild() {
  if (currentChild) {
    currentChild.kill();
    currentChild = null;
  }
}
function isCLIActive() {
  return currentChild !== null;
}
async function executeCLICommand(context, sidebarProvider, progressProvider, inlineReviewProvider, command, args, cwdPath, outputChannel2) {
  vscode.window.withProgress({
    location: vscode.ProgressLocation.Notification,
    title: `AI Test Studio: ${command === "generate" ? "Generating Tests" : "Fixing Tests"}...`,
    cancellable: true
  }, async (progress, token) => {
    outputChannel2.hide();
    outputChannel2.clear();
    outputChannel2.appendLine(`> npx ai-test-cli ${command} ${args.join(" ")}`);
    vscode.commands.executeCommand("aitesthq.progressView.focus");
    if (progressProvider && progressProvider.postMessage) {
      progressProvider.postMessage({ type: "progress_start" });
    }
    if (sidebarProvider && sidebarProvider.webviewView) {
      sidebarProvider.webviewView.webview.postMessage({ type: "cliStatusUpdate", isActive: true });
    }
    return new Promise(async (resolve, reject) => {
      const workspaceFolder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(cwdPath));
      const cwd = workspaceFolder ? workspaceFolder.uri.fsPath : path.dirname(cwdPath);
      const apiKey = await context.secrets.get("aitesthq.apiKey");
      const provider = context.globalState.get("aitesthq.provider") || "openai";
      const model = context.globalState.get("aitesthq.model") || "";
      const baseURL = context.globalState.get("aitesthq.baseURL") || "";
      const customHeaders = context.globalState.get("aitesthq.customHeaders");
      if (provider !== "custom" && !apiKey) {
        vscode.window.showWarningMessage("Please configure your LLM Provider and API Key to start testing.", "Open Configuration").then((selection) => {
          if (selection === "Open Configuration") {
            if (sidebarProvider && sidebarProvider.webviewView) {
              sidebarProvider.webviewView.webview.postMessage({ type: "open_config" });
            }
          }
        });
        if (progressProvider && progressProvider.postMessage) progressProvider.postMessage({ type: "progress_done" });
        return resolve();
      }
      const rcPath = path.join(cwd, ".aitestrc.json");
      if (!fs.existsSync(rcPath)) {
        const aitestrc = { provider };
        if (model) aitestrc.model = model;
        if (baseURL) aitestrc.baseURL = baseURL;
        if (customHeaders) aitestrc.customHeaders = customHeaders;
        fs.writeFileSync(rcPath, JSON.stringify(aitestrc, null, 2));
      }
      const envVars = { ...process.env };
      if (apiKey) {
        if (provider === "openai") envVars.OPENAI_API_KEY = apiKey;
        else if (provider === "deepseek") envVars.DEEPSEEK_API_KEY = apiKey;
        else if (provider === "gemini") envVars.GEMINI_API_KEY = apiKey;
        else if (provider === "anthropic") envVars.ANTHROPIC_API_KEY = apiKey;
        else if (provider === "custom") envVars.CUSTOM_API_KEY = apiKey;
      }
      const spawnArgs = [command, ...args];
      if (command === "generate" || command === "fix") {
        spawnArgs.push("--preview");
      }
      currentChild = (0, import_child_process.spawn)("npx", ["--yes", "ai-test-cli", ...spawnArgs], {
        cwd,
        shell: true,
        env: envVars
      });
      let outputBuffer = "";
      let stderrBuffer = "";
      let hasFatalError = false;
      let generatedPreviews = [];
      const processLogChunk = (text, buffer) => {
        let newBuffer = buffer + text;
        const lines = newBuffer.split(/[\r\n]+/);
        newBuffer = lines.pop() || "";
        for (const line of lines) {
          if (line.includes("Analyzing") && line.includes("...")) {
            const file = line.match(/Analyzing (.*)\.\.\./)?.[1] || "";
            progressProvider.postMessage({ type: "progress_step", text: "Identifying Test Scenarios for", detail: file });
          }
          if (line.includes("Evaluating existing test file")) {
            progressProvider.postMessage({ type: "progress_step", text: "Calculating Initial Coverage" });
          }
          if (line.includes("Coverage gaps identified") || line.includes("Tests passed") && command === "generate") {
            progressProvider.postMessage({ type: "progress_step", text: "Generating Tests" });
          }
          if (line.includes("Starting Agentic test generation for")) {
            progressProvider.postMessage({ type: "progress_step", text: "Initializing Agentic Generation" });
          }
          if (line.includes("Analyzing") || line.includes("- Analyzing")) {
            progressProvider.postMessage({ type: "progress_step", text: "Analyzing Source Code" });
          }
          if (line.includes("Evaluating existing test file")) {
            const fileMatch = line.match(/coverage: (.*)/);
            progressProvider.postMessage({ type: "progress_step", text: "Evaluating Existing Coverage", detail: fileMatch ? fileMatch[1].trim() : "" });
          }
          if (line.includes("Pre-flight: Building missing global mock")) {
            progressProvider.postMessage({ type: "progress_detail", text: "\u{1F6E0} Auto-Mocking Dependencies..." });
          }
          if (line.includes("Running test suite") || line.includes("Coverage data collected")) {
            progressProvider.postMessage({ type: "progress_step", text: "Running tests to collect coverage metrics" });
          }
          if (line.includes("Scanning project for source files")) {
            progressProvider.postMessage({ type: "progress_step", text: "Scanning project for source files..." });
          }
          if (line.includes("Starting test generation using Agentic AI")) {
            const match = line.match(/Found (\d+) files/);
            const count = match ? match[1] : "";
            progressProvider.postMessage({ type: "progress_step", text: `Found ${count} files. Initializing Agentic AI...` });
          }
          if (line.includes("Skipped") && line.includes("Existing test suite already fully covers")) {
            const fileMatch = line.match(/Skipped (.*?):/);
            if (fileMatch) progressProvider.postMessage({ type: "progress_step", text: "Skipped (Already fully covered)", detail: fileMatch[1].trim() });
          }
          if (line.includes("Skipped") && line.includes("No testable logic found")) {
            const fileMatch = line.match(/Skipped (.*?):/);
            if (fileMatch) progressProvider.postMessage({ type: "progress_step", text: "Skipped (No testable logic)", detail: fileMatch[1].trim() });
          }
          if (line.includes("Test") && line.includes("passed successfully in isolation")) {
            const fileMatch = line.match(/Test (.*?) passed/);
            if (fileMatch) progressProvider.postMessage({ type: "progress_step", text: "Test passed successfully in isolation \u2705", detail: fileMatch[1].trim() });
          }
          if (line.includes("Error generating test for")) {
            const fileMatch = line.match(/Error generating test for (.*?):/);
            if (fileMatch) progressProvider.postMessage({ type: "progress_step", text: "Error generating test \u274C", detail: fileMatch[1].trim() });
          } else if (line.includes("\u2716") || line.includes("Error:")) {
            hasFatalError = true;
            const errorText = line.replace(/✖|Error:/g, "").trim();
            progressProvider.postMessage({ type: "progress_step", text: "Task Failed \u274C", detail: errorText, noAnimation: true });
          }
          if (line.includes("Finished! Generated tests for")) {
            progressProvider.postMessage({ type: "progress_step", text: line.replace("Finished!", "").trim() });
          }
          if (line.includes("AI successfully generated tests for")) {
            progressProvider.postMessage({ type: "progress_step", text: line.replace("\u2728 ", "").trim() });
          }
          if (line.includes("Starting Suite-Level Self-Healing Loop")) {
            progressProvider.postMessage({ type: "progress_step", text: "Initializing Self-Healing Engine" });
          }
          if (line.includes("Running tests to find failures")) {
            progressProvider.postMessage({ type: "progress_step", text: "Evaluating Test Suite for Failures" });
          }
          if (line.includes("Identified failing test file:")) {
            const file = line.match(/Identified failing test file: (.*)/)?.[1] || "";
            progressProvider.postMessage({ type: "progress_step", text: "Diagnosing Failure", detail: file.trim() });
          }
          if (line.includes("Delegating repair")) {
            progressProvider.postMessage({ type: "progress_step", text: "Activating AI Agentic Planner" });
          }
          if (line.includes("Evaluating existing mock") || line.includes("Looking for existing mock")) {
            progressProvider.postMessage({ type: "progress_step", text: "Inspecting existing mocks..." });
          }
          if (line.includes("Generating knowledge graph")) {
            progressProvider.postMessage({ type: "progress_step", text: "Analyzing project dependency graph..." });
          }
          if (line.includes("Testing candidate block")) {
            progressProvider.postMessage({ type: "progress_step", text: "Verifying abstract syntax tree..." });
          }
          if (line.includes("- \u{1F4D6}") || line.includes("- \u{1F4DD}") || line.includes("- \u{1F6E0}") || line.includes("- \u{1F9E0}") || line.includes("\u{1F914} Reasoning:")) {
            progressProvider.postMessage({ type: "progress_detail", text: line.trim() });
          }
          if (line.includes("Requesting new repair strategy")) {
            const match = line.match(/Retry \d+ of ∞/);
            const retryText = match ? ` (${match[0]})` : "";
            progressProvider.postMessage({ type: "progress_step", text: `AI Formulating Repair Strategy${retryText}` });
          }
          if (line.includes("AI returned a plan")) {
            progressProvider.postMessage({ type: "progress_step", text: "Executing AI Repair Plan" });
          }
          if (line.includes("AI successfully fixed")) {
            progressProvider.postMessage({ type: "progress_step", text: "Repair Successful!" });
          }
          if (line.includes("Re-evaluating test suite")) {
            progressProvider.postMessage({ type: "progress_step", text: "Re-evaluating Test Suite..." });
          }
          if (line.includes("Tests passed!")) {
            progressProvider.postMessage({ type: "progress_step", text: "Tests Passed! Suite is Green \u2705" });
          }
          if (line.includes("[PREVIEW_GENERATED]")) {
            const previewFile = line.split("[PREVIEW_GENERATED]")[1].trim();
            if (previewFile) {
              if (previewFile.includes("|")) {
                const parts = previewFile.split("|");
                generatedPreviews.push({
                  original: parts[1],
                  preview: parts[0],
                  isNewFile: parts[2] === "new"
                });
              }
            }
          }
        }
        return newBuffer;
      };
      currentChild.stdout.on("data", (data) => {
        const text = data.toString();
        outputChannel2.append(text);
        if (progressProvider && progressProvider.postMessage) {
          outputBuffer = processLogChunk(text, outputBuffer);
        }
      });
      currentChild.stderr.on("data", (data) => {
        const text = data.toString();
        outputChannel2.append(text);
        if (progressProvider && progressProvider.postMessage) {
          stderrBuffer = processLogChunk(text, stderrBuffer);
        }
      });
      token.onCancellationRequested(() => {
        killCurrentChild();
        outputChannel2.appendLine("Operation cancelled by user.");
        if (progressProvider && progressProvider.postMessage) progressProvider.postMessage({ type: "progress_error" });
        if (sidebarProvider && sidebarProvider.webviewView) sidebarProvider.webviewView.webview.postMessage({ type: "cliStatusUpdate", isActive: false });
        resolve();
      });
      currentChild.on("close", async (code) => {
        killCurrentChild();
        if (progressProvider && progressProvider.postMessage) {
          const finalBuffer = outputBuffer.trim() + " " + stderrBuffer.trim();
          if (finalBuffer.trim()) {
            if (finalBuffer.includes("Tests passed!")) {
              progressProvider.postMessage({ type: "progress_step", text: "Tests Passed! Suite is Green \u2705" });
            }
          }
          progressProvider.postMessage({ type: code === 0 && !hasFatalError ? "progress_done" : "progress_error" });
        }
        if (sidebarProvider && sidebarProvider.webviewView) {
          sidebarProvider.webviewView.webview.postMessage({ type: "cliStatusUpdate", isActive: false });
        }
        if (code === 0) {
          vscode.window.showInformationMessage(`\u2728 AI Test Studio: ${command === "generate" ? "Tests generated" : "Tests fixed"} successfully!`);
          resolve();
          if (command === "generate" || command === "fix") {
            if (generatedPreviews.length > 0) {
              (async () => {
                for (const preview of generatedPreviews) {
                  await inlineReviewProvider.startReview(preview.original, preview.preview, true, preview.isNewFile);
                }
              })();
            } else if (command === "generate") {
              const parsedPath = path.parse(cwdPath);
              const testFileCandidates = [
                path.join(parsedPath.dir, `${parsedPath.name}.test${parsedPath.ext}`),
                path.join(parsedPath.dir, `${parsedPath.name}.spec${parsedPath.ext}`)
              ];
              setTimeout(async () => {
                for (const candidate of testFileCandidates) {
                  try {
                    const uri = vscode.Uri.file(candidate);
                    await vscode.workspace.fs.stat(uri);
                    const doc = await vscode.workspace.openTextDocument(uri);
                    await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.Beside });
                    break;
                  } catch (e) {
                  }
                }
              }, 500);
            }
          }
        } else {
          vscode.window.showErrorMessage(`AI Test Studio: ${command} failed. Check the output channel for details.`);
          resolve();
        }
      });
      currentChild.on("error", (err) => {
        vscode.window.showErrorMessage(`Failed to start AI Test Studio: ${err.message}`);
        resolve();
      });
    });
  });
}

// src/providers/SidebarProvider.ts
var vscode2 = __toESM(require("vscode"));
var import_child_process2 = require("child_process");
var AITestSidebarProvider = class {
  constructor(_context) {
    this._context = _context;
  }
  webviewView;
  resolveWebviewView(webviewView, context, _token) {
    this.webviewView = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._context.extensionUri]
    };
    webviewView.options = { retainContextWhenHidden: true };
    webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);
    webviewView.webview.onDidReceiveMessage((data) => {
      switch (data.type) {
        case "stopProcess":
          killCurrentChild();
          vscode2.window.showWarningMessage("AI Test Studio run cancelled.");
          break;
        case "runFix":
          vscode2.commands.executeCommand("aitesthq.fixTests");
          break;
        case "runGenerateAll":
          vscode2.commands.executeCommand("aitesthq.generateAll");
          break;
        case "saveConfig":
          if (data.apiKey) {
            this._context.secrets.store("aitesthq.apiKey", data.apiKey);
          }
          this._context.globalState.update("aitesthq.provider", data.provider);
          this._context.globalState.update("aitesthq.model", data.model);
          this._context.globalState.update("aitesthq.baseURL", data.baseURL);
          let customHeaders = void 0;
          if (data.customHeaders && data.customHeaders.trim().length > 0) {
            try {
              customHeaders = JSON.parse(data.customHeaders);
            } catch (e) {
              vscode2.window.showErrorMessage("Custom Headers must be valid JSON.");
              return;
            }
          }
          this._context.globalState.update("aitesthq.customHeaders", customHeaders);
          vscode2.window.showInformationMessage(`\u2728 AI Test Studio: ${data.provider.toUpperCase()} Configured securely!`);
          break;
      }
    });
    this._checkStatus();
    setInterval(() => this._checkStatus(), 2e3);
  }
  _checkStatus() {
    if (!this.webviewView) return;
    const cliActive = isCLIActive();
    this.webviewView.webview.postMessage({ type: "cliStatusUpdate", isActive: cliActive });
    const hasWorkspace = vscode2.workspace.workspaceFolders && vscode2.workspace.workspaceFolders.length > 0;
    const workspaceStatus = hasWorkspace ? "Active" : "No Folder Open";
    (0, import_child_process2.exec)("npx -v", (error) => {
      const engineStatus = error ? "Offline" : "Online";
      const engineHint = error ? "Install Node.js & NPM" : "Node.js is ready";
      this.webviewView?.webview.postMessage({
        type: "updateStatus",
        engine: engineStatus,
        engineHint,
        workspace: workspaceStatus
      });
    });
  }
  _getHtmlForWebview(webview) {
    const provider = this._context.globalState.get("aitesthq.provider") || "gemini";
    const apiKey = this._context.globalState.get("aitesthq.apiKey") || "";
    const model = this._context.globalState.get("aitesthq.model") || "";
    const baseURL = this._context.globalState.get("aitesthq.baseURL") || "";
    const customHeadersRaw = this._context.globalState.get("aitesthq.customHeaders");
    const customHeaders = customHeadersRaw ? JSON.stringify(customHeadersRaw) : "";
    return `<!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>AI Test Studio</title>
            <style>
                :root {
                    --neon-green: rgba(0, 230, 118, 0.85);
                    --emerald: rgba(16, 185, 129, 0.85);
                    --teal: rgba(5, 150, 105, 0.85);
                    --dark-bg: rgba(0, 0, 0, 0.2);
                    --glass-border: rgba(255, 255, 255, 0.08);
                }
                
                body {
                    padding: 20px;
                    color: var(--vscode-foreground);
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                    background-color: var(--vscode-editor-background);
                }

                .header {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    margin-bottom: 24px;
                    padding-bottom: 16px;
                    border-bottom: 1px solid var(--glass-border);
                }

                .header h2 {
                    margin: 0;
                    font-size: 16px;
                    font-weight: 700;
                    letter-spacing: 0.5px;
                    color: var(--vscode-foreground);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 16px;
                }

                .status-box {
                    background: var(--dark-bg);
                    border: 1px solid var(--glass-border);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
                    backdrop-filter: blur(10px);
                    padding: 16px;
                    border-radius: 8px;
                    margin-bottom: 24px;
                    position: relative;
                    overflow: hidden;
                }
                
                .status-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 12px;
                }
                .status-row:last-child { margin-bottom: 0; }
                
                .status-label { font-size: 12px; opacity: 0.7; font-weight: 500; text-transform: uppercase; letter-spacing: 0.5px; }
                .status-value { font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
                
                .dot {
                    width: 8px; height: 8px;
                    background-color: var(--vscode-testing-iconPassed, #73c991);
                    border-radius: 50%;
                    box-shadow: 0 0 8px var(--vscode-testing-iconPassed, #73c991);
                    animation: pulse 2s infinite;
                }
                @keyframes pulse {
                    0% { box-shadow: 0 0 0 0 rgba(115, 201, 145, 0.4); }
                    70% { box-shadow: 0 0 0 6px rgba(115, 201, 145, 0); }
                    100% { box-shadow: 0 0 0 0 rgba(115, 201, 145, 0); }
                }

                .button {
                    width: 100%;
                    padding: 12px;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                    font-weight: 600;
                    font-size: 13px;
                    margin-bottom: 12px;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    gap: 8px;
                }

                .button-primary {
                    background-color: var(--vscode-button-background);
                    color: var(--vscode-button-foreground);
                    border: 1px solid var(--vscode-button-border, transparent);
                }
                .button-primary:hover {
                    background-color: var(--vscode-button-hoverBackground);
                }

                .button-secondary {
                    background-color: var(--vscode-button-secondaryBackground, rgba(255,255,255,0.05));
                    color: var(--vscode-button-secondaryForeground, var(--vscode-foreground));
                    border: 1px solid var(--vscode-button-border, var(--glass-border));
                }
                .button-secondary:hover {
                    background-color: var(--vscode-button-secondaryHoverBackground, rgba(255,255,255,0.1));
                }

                .footer {
                    margin-top: 32px;
                    font-size: 11px;
                    opacity: 0.5;
                    text-align: center;
                    font-weight: 500;
                    letter-spacing: 0.2px;
                }
                .config-panel {
                    display: none;
                    background: var(--dark-bg);
                    border: 1px solid var(--glass-border);
                    padding: 16px;
                    border-radius: 8px;
                    margin-bottom: 24px;
                    margin-top: -12px;
                }
                .config-panel.active { display: block; }
                .input-group { margin-bottom: 12px; }
                .input-group label { display: block; font-size: 11px; font-weight: 600; margin-bottom: 4px; opacity: 0.8; }
                .input-group select, .input-group input, .input-group textarea {
                    width: 100%; box-sizing: border-box; padding: 8px; border-radius: 4px;
                    border: 1px solid var(--glass-border); background: rgba(0,0,0,0.3); color: white;
                    font-family: inherit; font-size: 13px;
                }
            </style>
        </head>
        <body>
            <div id="homeView">
                <div class="header">
                    <h2>
                        <span><svg style="width: 64px; height: 64px; min-width: 64px; color: var(--vscode-foreground);" xmlns="http://www.w3.org/2000/svg" viewBox="100 100 1848 1848"> <path fill="currentColor" transform="translate(0,0)"  d="M 1262.01 118.22 L 1268.14 119.839 C 1266.33 123.585 1267.62 122.187 1264.32 124.366 C 1260.38 124.459 1262.05 125.005 1259 123.159 L 1258.49 120.391 L 1262.01 118.22 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 838.589 478.233 C 876.253 477.643 914.863 478.071 952.597 478.075 C 958.11 488.168 966.902 510.176 971.724 521.285 L 1007.48 603.927 L 1117.87 863.944 L 1244.61 1166.15 L 1286.56 1266.3 C 1294.13 1284.45 1303.82 1306.41 1310.25 1324.8 C 1281.48 1326.6 1234.68 1325.09 1204.37 1325.05 C 1195.91 1308.73 1183.93 1277.1 1176.28 1258.73 L 1122.36 1129.77 L 972.863 779.678 L 925.314 670.744 C 920.87 660.592 898.037 603.691 890.879 601.141 C 883.057 608.947 839.907 708.846 832.545 725.207 L 696.492 1030.77 L 638.368 1162.26 C 627.516 1186.62 616.475 1212.5 604.946 1236.36 C 578.592 1237.8 550.828 1234.88 524.419 1237 C 521.415 1237.24 520.668 1238.95 519.14 1241.12 L 494.638 1282.47 C 500.207 1291.48 503.661 1299.98 503.309 1310.81 C 502.881 1322.41 497.685 1333.32 488.949 1340.96 C 480.302 1348.65 468.863 1352.43 457.337 1351.41 C 445.942 1350.47 435.446 1344.85 428.347 1335.89 C 408.509 1310.76 421.389 1273.22 453.17 1266.84 C 460.782 1265.31 466.171 1266.19 473.613 1267.42 C 485.535 1248.79 495.676 1228.56 507.636 1210.06 C 531.845 1209.44 558.291 1209.95 582.672 1209.96 L 633.473 1095.91 C 641.436 1077.93 654.091 1051.49 660.128 1033.77 C 638.848 1032.47 606.488 1033.02 584.967 1033.7 C 579.484 1042.56 572.697 1057.59 567.703 1067.29 C 555.148 1091.65 543.485 1116.82 530.593 1141.03 C 494.81 1143.03 448.447 1140.82 411.055 1141.57 C 385.868 1199 313.495 1163.5 330.92 1113.91 C 334.772 1102.88 342.966 1093.91 353.599 1089.07 C 363.956 1084.37 375.778 1084.09 386.349 1088.28 C 399.372 1093.44 405.945 1102.43 410.995 1114.77 L 515.152 1114.69 C 519.269 1107.65 523.159 1098.04 527.177 1090.67 C 541.394 1064.57 554.661 1032.53 569.434 1007.13 C 595.574 1005.5 636.357 1006.81 663.545 1006.84 C 671.199 992.236 679.631 972.35 686.642 957.046 C 701.051 925.708 715.291 894.293 729.362 862.802 C 717.884 861.994 701.006 862.431 689.472 862.846 C 677.267 885.523 666.416 912.486 654.776 935.753 C 649.72 945.858 645.777 956.074 639.961 965.976 C 592.347 966.572 543.809 966.144 496.123 966.149 C 490.987 976.67 485.502 985.037 474.998 991.033 C 465.525 996.441 454.265 997.779 443.788 994.743 C 432.413 991.505 422.874 983.722 417.419 973.228 C 411.941 962.551 410.909 950.141 414.548 938.706 C 422.494 913.88 454.373 901.791 476.513 915.528 C 486.972 922.017 491.063 928.874 495.652 939.645 L 623.78 939.684 C 642.697 903.91 663.663 855.305 681.145 817.785 L 783.229 597.919 L 816.845 523.856 C 821.641 513.115 832.676 486.787 838.589 478.233 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 449.374 933.559 C 460.011 930.507 471.111 936.642 474.184 947.272 C 477.258 957.903 471.146 969.015 460.522 972.111 C 449.867 975.216 438.715 969.082 435.632 958.42 C 432.549 947.758 438.706 936.619 449.374 933.559 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 365.709 1108.66 C 376.4 1105.91 387.303 1112.32 390.109 1122.99 C 392.916 1133.67 386.572 1144.6 375.912 1147.47 C 365.169 1150.36 354.128 1143.95 351.299 1133.19 C 348.471 1122.44 354.935 1111.43 365.709 1108.66 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 455.308 1289.68 C 465.727 1286.38 476.857 1292.12 480.198 1302.53 C 483.539 1312.94 477.833 1324.09 467.437 1327.47 C 456.989 1330.86 445.771 1325.12 442.414 1314.66 C 439.056 1304.2 444.836 1293 455.308 1289.68 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 1332.74 480.48 C 1355.67 480.536 1378.77 480.31 1401.71 480.428 C 1409.66 480.469 1416.84 481.944 1422.35 487.902 C 1422.71 490.058 1422.85 490.188 1422.46 492.395 C 1418.71 513.194 1420.63 539.487 1420.64 561.131 L 1420.5 681.993 L 1420.56 1072.83 L 1420.57 1194.06 C 1420.58 1217.68 1421.07 1243.29 1420.16 1266.77 L 1406.93 1266.98 L 1315.65 1266.9 C 1312.94 1261.93 1309.45 1256.41 1309.21 1250.86 C 1308.78 1240.38 1308.92 1229.52 1308.93 1219.04 L 1308.96 1157.99 L 1308.95 959.065 L 1308.96 652.568 L 1308.94 551.685 C 1308.93 534.078 1308.87 516.379 1309.04 498.779 C 1309.08 493.753 1310.55 490.16 1314.1 486.49 C 1319.34 481.066 1325.84 480.728 1332.74 480.48 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 979.502 925.661 C 983.499 920.393 993.025 910.172 997.954 906.108 C 999.917 909.346 1001.57 913.049 1003.21 916.484 C 1007.99 927.441 1016.46 945.537 1019.86 956.283 C 1007.42 972.239 992.849 989.029 979.843 1004.79 L 903.685 1096.81 C 895.3 1106.85 857.324 1153.76 849.109 1159.62 C 844.988 1159.77 844.376 1159.15 840.71 1155.5 C 824.803 1139.66 806.046 1121.05 790.732 1105.27 C 781.659 1095.91 745.858 1062.47 740.698 1053.5 C 742.484 1045.98 766.684 1011.37 772.569 1004.65 C 795.775 1022.86 824.402 1057.29 847.106 1074.98 C 857.833 1065.1 875.57 1043.87 885.573 1032.38 C 907.906 1006.52 930.386 980.794 953.012 955.192 C 958.461 949.069 974.176 929.618 979.502 925.661 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 979.502 925.661 C 983.499 920.393 993.025 910.172 997.954 906.108 C 999.917 909.346 1001.57 913.049 1003.21 916.484 C 998.038 918.454 996.942 919.913 992.937 923.575 C 987.802 923.511 984.99 923.19 980.577 926.1 L 979.502 925.661 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 1506.89 1136.85 C 1517.65 1138.25 1560.31 1171.77 1572.54 1179.6 C 1588.52 1189.82 1608.27 1204.27 1623.73 1215.67 C 1626.84 1217.96 1626.46 1227.11 1623.07 1229.12 C 1612.32 1237.59 1600.71 1245.17 1589.42 1252.93 C 1565.1 1269.48 1540.89 1286.22 1516.8 1303.12 C 1513.76 1305.32 1511.79 1306.84 1508.09 1306.83 C 1502.7 1305.11 1491.57 1292.31 1491.74 1286.17 C 1496.95 1278.47 1565.8 1232.61 1579.17 1222.33 C 1566.09 1209.37 1493.8 1166.58 1491.52 1156 C 1493.68 1148.93 1501.53 1142.24 1506.89 1136.85 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 924.906 1461.5 L 996.76 1461.4 L 996.495 1477.91 L 941.236 1478.04 L 941.085 1502.94 L 990.072 1503.02 L 990.042 1518.91 L 943.872 1519.07 C 942.522 1519.28 943.353 1519.03 941.632 1520.39 C 940.658 1527.1 941.06 1537.89 941.1 1544.99 L 997.013 1544.99 L 996.964 1561.15 L 922.958 1561.13 L 922.884 1496.4 C 922.88 1490.31 921.635 1464.02 924.906 1461.5 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 1116.01 1460.28 C 1132.63 1458.77 1143.8 1463.03 1156.75 1472.64 L 1146.89 1486.41 C 1138.32 1479.8 1106.05 1464.52 1105.54 1491.33 C 1105.43 1497.29 1121.33 1501.69 1127.49 1502.98 C 1154.75 1508.67 1170.29 1524.69 1152.39 1551.47 C 1146.76 1559.84 1133.28 1561.88 1123.16 1562.52 C 1106.22 1562.06 1095.67 1558.12 1083.18 1546.81 L 1093.57 1533.94 C 1106.32 1543.56 1127.28 1554.24 1139.69 1540.02 C 1152.77 1521.44 1108.51 1519.56 1098.26 1511.06 C 1074.07 1491.02 1088.88 1465.77 1116.01 1460.28 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 1329.99 1295.47 C 1345.75 1295.8 1446.51 1293.97 1451.93 1297.68 C 1455.49 1304.08 1456.17 1319.27 1451.21 1324.91 C 1414.43 1325.68 1375.46 1325.03 1338.52 1325.03 C 1336.24 1319.43 1327.57 1301.32 1327.8 1296.66 L 1329.99 1295.47 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 754.193 1461.44 C 780.562 1461.14 807.432 1461.39 833.843 1461.37 L 833.821 1478.67 L 803.128 1478.74 L 803.072 1530.5 L 803.032 1561.12 L 784.998 1561.18 L 784.906 1478.7 C 774.645 1478.72 764.385 1478.68 754.124 1478.58 L 754.193 1461.44 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 1245.35 1461.47 C 1271.87 1461.24 1298.4 1461.26 1324.92 1461.53 L 1324.96 1478.78 L 1294 1478.78 L 1294.01 1531.29 L 1293.88 1561.04 L 1275.9 1561.15 L 1275.9 1478.76 L 1245.21 1478.78 C 1245.18 1473.06 1245.3 1467.2 1245.35 1461.47 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 484.538 1509.88 C 545.669 1508.48 607.919 1510.52 669.121 1509.94 C 672.009 1509.91 672.487 1511.05 673.822 1512.99 C 674.242 1516.9 673.908 1517.42 672.783 1521.07 L 547.221 1521.21 C 527.945 1521.21 507.519 1521.43 488.2 1520.96 C 485.091 1520.89 485.327 1520.42 483.803 1518.57 C 483.097 1514.55 483.478 1513.97 484.538 1509.88 z"/> <path fill="currentColor" transform="translate(0,0)"  d="M 1407.5 1509.96 C 1408.25 1509.93 1409 1509.91 1409.74 1509.89 C 1443.42 1509.03 1478.63 1510.29 1512.5 1509.77 C 1530.72 1509.48 1550.3 1509.77 1568.61 1509.86 C 1572.33 1509.88 1572.42 1510.18 1574.56 1512.21 C 1575.44 1515.99 1574.74 1517.34 1573.74 1521.06 C 1519.58 1522.03 1464.71 1520.81 1410.5 1521.03 C 1407.93 1521.04 1407.23 1519.69 1405.98 1517.97 C 1405.54 1514.08 1406.03 1513.51 1407.5 1509.96 z"/> <circle cx="1024" cy="1024" r="900" fill="none" stroke="currentColor" stroke-width="60"/> </svg></span> 
                        AI Test Studio</h2>
                </div>

                <div class="status-box">
                    <div class="status-row">
                        <span class="status-label">Engine</span>
                        <span class="status-value" id="engineStatus" style="color: var(--vscode-descriptionForeground);">Checking...</span>
                    </div>
                    <div class="status-row">
                        <span class="status-label">Workspace</span>
                        <span class="status-value" id="workspaceStatus" style="color: var(--vscode-descriptionForeground);">Checking...</span>
                    </div>
                </div>

                <button id="runFixBtn" class="button button-primary">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                    Auto-Fix Entire Suite
                </button>
                <button id="runGenerateAllBtn" class="button button-secondary">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
                    Generate Missing Tests
                </button>
                
                <div style="text-align: center; margin: 16px 0;">
                    <a href="#" id="configBtn" style="color: var(--emerald); font-size: 12px; text-decoration: none; font-weight: 500;">\u2699\uFE0F Configure AI Provider</a>
                </div>
                
                <div id="configPanel" class="config-panel">
                    <div class="input-group">
                        <label>AI Provider</label>
                        <select id="providerInput">
                            <option value="gemini" ${provider === "gemini" ? "selected" : ""}>Google Gemini</option>
                            <option value="openai" ${provider === "openai" ? "selected" : ""}>OpenAI</option>
                            <option value="anthropic" ${provider === "anthropic" ? "selected" : ""}>Anthropic</option>
                            <option value="deepseek" ${provider === "deepseek" ? "selected" : ""}>DeepSeek</option>
                            <option value="ollama" ${provider === "ollama" ? "selected" : ""}>Ollama (Local)</option>
                            <option value="custom" ${provider === "custom" ? "selected" : ""}>Custom (OpenAI-Compatible)</option>
                        </select>
                    </div>
                    <div class="input-group">
                        <label>API Key</label>
                        <input type="password" id="apiKeyInput" placeholder="sk-..." value="${apiKey}" />
                    </div>
                    <div class="input-group">
                        <label>Model</label>
                        <input type="text" id="modelInput" placeholder="gemini-2.5-pro, gpt-4o, etc." value="${model}" />
                    </div>
                    <div class="input-group">
                        <label>Base URL (Optional)</label>
                        <input type="text" id="baseURLInput" placeholder="For custom providers..." value="${baseURL}" />
                    </div>
                    <div class="input-group">
                        <label>Custom Headers (JSON, Optional)</label>
                        <textarea id="headersInput" placeholder='{"X-My-Header": "value"}'>${customHeaders}</textarea>
                    </div>

                    <button id="saveConfigBtn" class="button button-primary" style="margin-bottom: 0;">Save Settings</button>
                </div>
                
                <div class="footer">
                    Autonomous Intelligence built for QA
                </div>
            </div>
            
            <script>
                const vscode = acquireVsCodeApi();

                window.addEventListener('message', event => {
                    const message = event.data;
                    if (message.type === 'updateStatus') {
                        const engineEl = document.getElementById('engineStatus');
                        const workspaceEl = document.getElementById('workspaceStatus');
                        
                        if (engineEl) {
                            if (message.engine === 'Online') {
                                engineEl.style.color = 'var(--neon-green)';
                                engineEl.innerHTML = '<div class="dot"></div>Online';
                            } else {
                                engineEl.style.color = 'var(--vscode-errorForeground)';
                                engineEl.innerHTML = 'Offline';
                            }
                        }
                        
                        if (workspaceEl) {
                            if (message.workspace === 'Active') {
                                workspaceEl.style.color = 'var(--vscode-foreground)';
                                workspaceEl.innerHTML = 'Active';
                            } else {
                                workspaceEl.style.color = 'var(--vscode-errorForeground)';
                                workspaceEl.innerHTML = message.workspace;
                            }
                        }
                    } else if (message.type === 'showConfig') {
                        document.getElementById('configPanel').classList.add('active');
                    } else if (message.type === 'cliStatusUpdate') {
                        const runFixBtn = document.getElementById('runFixBtn');
                        const runGenBtn = document.getElementById('runGenerateAllBtn');
                        const saveConfigBtn = document.getElementById('saveConfigBtn');
                        if (message.isActive) {
                            runFixBtn.style.opacity = '0.5';
                            runFixBtn.style.cursor = 'not-allowed';
                            runFixBtn.disabled = true;
                            runGenBtn.style.opacity = '0.5';
                            runGenBtn.style.cursor = 'not-allowed';
                            runGenBtn.disabled = true;
                            saveConfigBtn.style.opacity = '0.5';
                            saveConfigBtn.style.cursor = 'not-allowed';
                            saveConfigBtn.disabled = true;
                        } else {
                            runFixBtn.style.opacity = '1';
                            runFixBtn.style.cursor = 'pointer';
                            runFixBtn.disabled = false;
                            runGenBtn.style.opacity = '1';
                            runGenBtn.style.cursor = 'pointer';
                            runGenBtn.disabled = false;
                            saveConfigBtn.style.opacity = '1';
                            saveConfigBtn.style.cursor = 'pointer';
                            saveConfigBtn.disabled = false;
                        }
                    }
                });
                
                document.getElementById('runFixBtn').addEventListener('click', (e) => {
                    if (e.target.disabled) return;
                    vscode.postMessage({ type: 'runFix' });
                });
                document.getElementById('runGenerateAllBtn').addEventListener('click', (e) => {
                    if (e.target.disabled) return;
                    vscode.postMessage({ type: 'runGenerateAll' });
                });
                document.getElementById('configBtn').addEventListener('click', () => {
                    document.getElementById('configPanel').classList.toggle('active');
                });
                document.getElementById('saveConfigBtn').addEventListener('click', () => {
                    const provider = document.getElementById('providerInput').value;
                    const apiKey = document.getElementById('apiKeyInput').value;
                    const model = document.getElementById('modelInput').value;
                    const baseURL = document.getElementById('baseURLInput').value;
                    const customHeaders = document.getElementById('headersInput').value;
                    
                    vscode.postMessage({ type: 'saveConfig', provider, apiKey, model, baseURL, customHeaders });
                    document.getElementById('configPanel').classList.remove('active');
                    document.getElementById('apiKeyInput').value = '';
                });
            </script>
        </body>
        </html>`;
  }
};

// src/providers/InlineReviewProvider.ts
var vscode3 = __toESM(require("vscode"));
var fs2 = __toESM(require("fs"));
var path2 = __toESM(require("path"));
var PreviewContentProvider = class {
  _onDidChange = new vscode3.EventEmitter();
  onDidChange = this._onDidChange.event;
  contents = /* @__PURE__ */ new Map();
  setContent(uri, content) {
    this.contents.set(uri.toString(), content);
    this._onDidChange.fire(uri);
  }
  deleteContent(uri) {
    this.contents.delete(uri.toString());
  }
  provideTextDocumentContent(uri) {
    return this.contents.get(uri.toString()) || "";
  }
};
var InlineReviewProvider = class {
  previewProvider = new PreviewContentProvider();
  activeReviews = /* @__PURE__ */ new Map();
  _onDidChangeCodeLenses = new vscode3.EventEmitter();
  onDidChangeCodeLenses = this._onDidChangeCodeLenses.event;
  constructor(context) {
    context.subscriptions.push(vscode3.workspace.registerTextDocumentContentProvider("aitest-preview", this.previewProvider));
    context.subscriptions.push(vscode3.languages.registerCodeLensProvider({ scheme: "aitest-preview" }, this));
    context.subscriptions.push(vscode3.languages.registerCodeLensProvider({ scheme: "file" }, this));
    context.subscriptions.push(vscode3.commands.registerCommand("aitesthq.inline.accept", (originalFilePath) => this.acceptReview(originalFilePath)));
    context.subscriptions.push(vscode3.commands.registerCommand("aitesthq.inline.reject", (originalFilePath) => this.rejectReview(originalFilePath)));
    context.subscriptions.push(vscode3.window.tabGroups.onDidChangeTabs((e) => {
      for (const closed of e.closed) {
        if (closed.input instanceof vscode3.TabInputTextDiff) {
          const rightUriPath = closed.input.modified.fsPath;
          for (const [key, review] of this.activeReviews.entries()) {
            if (review.rightUri.fsPath === rightUriPath) {
              if (review.previewFilePath && fs2.existsSync(review.previewFilePath)) {
                fs2.unlinkSync(review.previewFilePath);
              }
              this.previewProvider.deleteContent(review.virtualUri);
              this.activeReviews.delete(key);
              review.resolve();
              this._onDidChangeCodeLenses.fire();
              if (this.activeReviews.size === 0) {
                vscode3.commands.executeCommand("setContext", "aitesthq.inReview", false);
              }
            }
          }
        }
      }
    }));
  }
  provideCodeLenses(document) {
    for (const review of this.activeReviews.values()) {
      if (document.uri.fsPath === review.rightUri.fsPath) {
        const range = new vscode3.Range(review.startLine, 0, review.startLine, 0);
        const acceptLens = new vscode3.CodeLens(range, {
          title: "$(check) Accept AI Changes",
          command: "aitesthq.inline.accept",
          arguments: [review.originalFilePath]
        });
        const rejectLens = new vscode3.CodeLens(range, {
          title: "$(close) Reject",
          command: "aitesthq.inline.reject",
          arguments: [review.originalFilePath]
        });
        return [acceptLens, rejectLens];
      }
    }
    return [];
  }
  async startReview(originalFilePath, previewFilePath, isFixMode = false, isNewFileOverride) {
    if (!fs2.existsSync(previewFilePath)) return;
    let isNewFile = isNewFileOverride || false;
    if (!fs2.existsSync(originalFilePath)) {
      isNewFile = true;
      fs2.writeFileSync(originalFilePath, "", "utf-8");
    }
    const originalUri = vscode3.Uri.file(originalFilePath);
    let oldCode = fs2.readFileSync(previewFilePath, "utf-8");
    let newCode = fs2.readFileSync(originalFilePath, "utf-8");
    this.previewProvider.setContent(virtualUri, oldCode);
    let leftUri = virtualUri;
    let rightUri = originalUri;
    await vscode3.commands.executeCommand(
      "vscode.diff",
      leftUri,
      rightUri,
      `${path2.basename(originalFilePath)} \u2194 AI Proposed Changes`
    );
    const oldLines = oldCode.split("\n");
    const newLines = newCode.split("\n");
    let startLine = 0;
    let endLine = newLines.length - 1;
    for (let i = 0; i < Math.min(oldLines.length, newLines.length); i++) {
      if (oldLines[i] !== newLines[i]) {
        startLine = i;
        break;
      }
    }
    for (let i = 0; i < Math.min(oldLines.length, newLines.length); i++) {
      if (oldLines[oldLines.length - 1 - i] !== newLines[newLines.length - 1 - i]) {
        endLine = newLines.length - 1 - i;
        break;
      }
    }
    if (startLine > endLine) {
      endLine = startLine;
    }
    return new Promise((resolve) => {
      const review = {
        oldCode,
        newCode,
        previewFilePath,
        originalFilePath,
        isFixMode,
        isNewFile,
        virtualUri,
        rightUri,
        startLine,
        resolve
      };
      this.activeReviews.set(originalFilePath, review);
      this._onDidChangeCodeLenses.fire();
      vscode3.commands.executeCommand("setContext", "aitesthq.inReview", true);
    });
  }
  async acceptReview(originalFilePathOrUri) {
    let originalFilePath = typeof originalFilePathOrUri === "string" ? originalFilePathOrUri : "";
    if (!originalFilePath) {
      const reviewItem = Array.from(this.activeReviews.values())[0];
      if (reviewItem) originalFilePath = reviewItem.originalFilePath;
    }
    const review = this.activeReviews.get(originalFilePath);
    if (!review) return;
    const originalUri = vscode3.Uri.file(originalFilePath);
    const previewPath = review.previewFilePath;
    if (previewPath && fs2.existsSync(previewPath)) {
      fs2.unlinkSync(previewPath);
    }
    this.previewProvider.deleteContent(review.virtualUri);
    await vscode3.commands.executeCommand("workbench.action.closeActiveEditor");
    this.activeReviews.delete(originalFilePath);
    this._onDidChangeCodeLenses.fire();
    if (this.activeReviews.size === 0) {
      vscode3.commands.executeCommand("setContext", "aitesthq.inReview", false);
    }
    review.resolve();
    vscode3.window.showInformationMessage("\u2705 AI changes accepted! File saved.");
  }
  async rejectReview(originalFilePathOrUri) {
    let originalFilePath = typeof originalFilePathOrUri === "string" ? originalFilePathOrUri : "";
    if (!originalFilePath) {
      const reviewItem = Array.from(this.activeReviews.values())[0];
      if (reviewItem) originalFilePath = reviewItem.originalFilePath;
    }
    const review = this.activeReviews.get(originalFilePath);
    if (!review) return;
    this.activeReviews.delete(originalFilePath);
    const originalUri = vscode3.Uri.file(originalFilePath);
    if (review.isNewFile) {
      if (fs2.existsSync(originalFilePath)) {
        fs2.unlinkSync(originalFilePath);
      }
    } else {
      const document = await vscode3.workspace.openTextDocument(originalUri);
      const edit = new vscode3.WorkspaceEdit();
      const fullRange = new vscode3.Range(
        document.positionAt(0),
        document.positionAt(document.getText().length)
      );
      edit.replace(originalUri, fullRange, review.oldCode);
      await vscode3.workspace.applyEdit(edit);
      await document.save();
    }
    const previewPath = review.previewFilePath;
    if (previewPath && fs2.existsSync(previewPath)) {
      fs2.unlinkSync(previewPath);
    }
    this.previewProvider.deleteContent(review.virtualUri);
    await vscode3.commands.executeCommand("workbench.action.closeActiveEditor");
    this._onDidChangeCodeLenses.fire();
    if (this.activeReviews.size === 0) {
      vscode3.commands.executeCommand("setContext", "aitesthq.inReview", false);
    }
    review.resolve();
  }
};

// src/providers/ProgressSidebarProvider.ts
var vscode4 = __toESM(require("vscode"));
var import_child_process3 = require("child_process");
var AITestProgressProvider = class {
  constructor(_context) {
    this._context = _context;
  }
  webviewView;
  _state = {
    status: "none",
    // 'none', 'running', 'done', 'error'
    logs: []
  };
  postMessage(message) {
    if (message.type === "progress_start") {
      this._state.status = "running";
      this._state.logs = [];
    } else if (message.type === "progress_step" || message.type === "progress_detail") {
      this._state.logs.push(message);
    } else if (message.type === "progress_done") {
      this._state.status = "done";
    } else if (message.type === "progress_error") {
      this._state.status = "error";
    }
    if (this.webviewView) {
      this.webviewView.webview.postMessage(message);
    }
  }
  resolveWebviewView(webviewView, context, _token) {
    this.webviewView = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._context.extensionUri]
    };
    webviewView.options = { retainContextWhenHidden: true };
    webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);
    webviewView.webview.onDidReceiveMessage((message) => {
      if (message.type === "ready" && this._state.status !== "none") {
        this.webviewView?.webview.postMessage({ type: "progress_start" });
        this._state.logs.forEach((log) => {
          this.webviewView.webview.postMessage({ ...log, noAnimation: true });
        });
        if (this._state.status === "done") {
          this.webviewView?.webview.postMessage({ type: "progress_done" });
        } else if (this._state.status === "error") {
          this.webviewView?.webview.postMessage({ type: "progress_error" });
        }
      } else if (message.type === "stopProcess") {
        killCurrentChild();
        vscode4.window.showWarningMessage("AI Test Studio run cancelled.");
      }
    });
  }
  _checkStatus() {
    if (!this.webviewView) return;
    const hasWorkspace = vscode4.workspace.workspaceFolders && vscode4.workspace.workspaceFolders.length > 0;
    const workspaceStatus = hasWorkspace ? "Active" : "No Folder Open";
    (0, import_child_process3.exec)("npx -v", (error) => {
      const engineStatus = error ? "Offline" : "Online";
      const engineHint = error ? "Install Node.js & NPM" : "Node.js is ready";
      this.webviewView?.webview.postMessage({
        type: "updateStatus",
        engine: engineStatus,
        engineHint,
        workspace: workspaceStatus
      });
    });
  }
  _getHtmlForWebview(webview) {
    return `<!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>AI Test Studio</title>
            <style>
                :root {
                    --neon-green: rgba(0, 230, 118, 0.85);
                    --emerald: rgba(16, 185, 129, 0.85);
                    --teal: rgba(5, 150, 105, 0.85);
                    --dark-bg: rgba(0, 0, 0, 0.2);
                    --glass-border: rgba(255, 255, 255, 0.08);
                }
                
                body {
                    padding: 20px;
                    color: var(--vscode-foreground);
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                    background-color: var(--vscode-editor-background);
                }

                .header {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    margin-bottom: 24px;
                    padding-bottom: 16px;
                    border-bottom: 1px solid var(--glass-border);
                }

                .header h2 {
                    margin: 0;
                    font-size: 16px;
                    font-weight: 700;
                    letter-spacing: 0.5px;
                    color: var(--vscode-foreground);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 16px;
                }

                .status-box {
                    background: var(--dark-bg);
                    border: 1px solid var(--glass-border);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
                    backdrop-filter: blur(10px);
                    padding: 16px;
                    border-radius: 8px;
                    margin-bottom: 24px;
                    position: relative;
                    overflow: hidden;
                }
                
                .status-box::before {
                    content: '';
                    position: absolute;
                    top: 0; left: -100%;
                    width: 50%; height: 100%;
                    background: linear-gradient(to right, transparent, rgba(255,255,255,0.03), transparent);
                    transform: skewX(-25deg);
                    animation: shine 6s infinite;
                }
                @keyframes shine { 
                    0% { left: -100%; } 
                    20% { left: 200%; }
                    100% { left: 200%; }
                }

                .status-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 12px;
                }
                .status-row:last-child { margin-bottom: 0; }
                
                .status-label { font-size: 12px; opacity: 0.7; font-weight: 500; text-transform: uppercase; letter-spacing: 0.5px; }
                .status-value { font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
                
                .dot {
                    width: 8px; height: 8px;
                    background-color: var(--vscode-testing-iconPassed, #73c991);
                    border-radius: 50%;
                    box-shadow: 0 0 8px var(--vscode-testing-iconPassed, #73c991);
                    animation: pulse 2s infinite;
                }
                @keyframes pulse {
                    0% { box-shadow: 0 0 0 0 rgba(115, 201, 145, 0.4); }
                    70% { box-shadow: 0 0 0 6px rgba(115, 201, 145, 0); }
                    100% { box-shadow: 0 0 0 0 rgba(115, 201, 145, 0); }
                }

                .button {
                    width: 100%;
                    padding: 12px;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                    font-weight: 600;
                    font-size: 13px;
                    margin-bottom: 12px;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    gap: 8px;
                }

                .button-primary {
                    background-color: var(--vscode-button-background);
                    color: var(--vscode-button-foreground);
                    border: 1px solid var(--vscode-button-border, transparent);
                }
                .button-primary:hover {
                    background-color: var(--vscode-button-hoverBackground);
                }
                .button-primary:active {
                    background-color: var(--vscode-button-hoverBackground);
                    opacity: 0.8;
                }

                .button-secondary {
                    background-color: var(--vscode-button-secondaryBackground, rgba(255,255,255,0.05));
                    color: var(--vscode-button-secondaryForeground, var(--vscode-foreground));
                    border: 1px solid var(--vscode-button-border, var(--glass-border));
                }
                .button-secondary:hover {
                    background-color: var(--vscode-button-secondaryHoverBackground, rgba(255,255,255,0.1));
                }

                .footer {
                    margin-top: 32px;
                    font-size: 11px;
                    opacity: 0.5;
                    text-align: center;
                    font-weight: 500;
                    letter-spacing: 0.2px;
                }
                .config-panel {
                    display: none;
                    background: var(--dark-bg);
                    border: 1px solid var(--glass-border);
                    padding: 16px;
                    border-radius: 8px;
                    margin-bottom: 24px;
                    margin-top: -12px;
                }
                .config-panel.active { display: block; }
                .input-group { margin-bottom: 12px; }
                .input-group label { display: block; font-size: 11px; font-weight: 600; margin-bottom: 4px; opacity: 0.8; }
                .input-group select, .input-group input, .input-group textarea {
                    width: 100%; box-sizing: border-box; padding: 8px; border-radius: 4px;
                    border: 1px solid var(--glass-border); background: rgba(0,0,0,0.3); color: white;
                    font-family: inherit; font-size: 13px;
                }
                .input-group input:focus, .input-group select:focus, .input-group textarea:focus { border-color: var(--emerald); outline: none; }
                @keyframes fadein { to { opacity: 1; transform: translateY(0); } }
                @keyframes spin { to { transform: rotate(360deg); } }
            </style>
        </head>
        <body>
            <div id="emptyState" style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; text-align: center; opacity: 0.5; padding: 20px;">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom: 16px;">
                    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                </svg>
                <h3 style="margin: 0 0 8px 0; font-size: 14px; font-weight: 500;">No Active Tasks</h3>
                <p style="margin: 0; font-size: 12px; line-height: 1.5;">Trigger an AI generation or fix task from the Left Sidebar to monitor agentic progress.</p>
            </div>
            
            <div id="progressView" style="display: none; flex-direction: column; gap: 16px;">
                <div style="background: rgba(0,0,0,0.2); padding: 16px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.05); text-align: center;">
                    <h3 style="margin: 0 0 12px 0; font-size: 14px; font-weight: 600; color: var(--vscode-foreground);">Autonomous AI Task Active</h3>
                    
                    <div style="width: 100%; height: 6px; background: rgba(255,255,255,0.1); border-radius: 3px; overflow: hidden; margin-bottom: 12px;">
                        <div id="progressBar" style="height: 100%; width: 10%; background: var(--vscode-progressBar-background); transition: all 0.5s ease-out; border-radius: 3px;"></div>
                    </div>
                    
                    <div style="font-size: 11.5px; opacity: 0.7; font-weight: 500; font-family: monospace; display: flex; align-items: center; justify-content: center; gap: 8px;">
                        <span class="spinner" style="display: inline-block; width: 12px; height: 12px; border: 2px solid rgba(255,255,255,0.1); border-top-color: var(--vscode-progressBar-background); border-radius: 50%; animation: spin 1s linear infinite;"></span>
                        <span id="progressStatusText">Agentic execution in progress...</span>
                    </div>
                </div>

                <!-- Steps List -->
                <ul id="stepsList" style="list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px; max-height: 500px; overflow-y: auto; padding-right: 4px;">
                    <style>
                        #stepsList::-webkit-scrollbar { width: 4px; }
                        #stepsList::-webkit-scrollbar-track { background: transparent; }
                        #stepsList::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }
                    </style>
                    <li style="font-size: 12px; opacity: 0.5; text-align: center; margin-top: 20px;">Waiting for tasks to start...</li>
                </ul>

                <button id="stopBtn" class="button button-secondary" style="margin-top: auto; color: #ff5252; border-color: rgba(255, 82, 82, 0.3);">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect></svg>
                    Stop Process
                </button>
            </div>
            
            <div class="footer">
                Autonomous Intelligence built for QA
            </div>

            <script>
                const vscode = acquireVsCodeApi();
                
                let typingQueue = Promise.resolve();

                window.addEventListener('message', event => {
                    const message = event.data;
                    
                    if (message.type === 'progress_start') {
                        document.getElementById('emptyState').style.display = 'none';
                        document.getElementById('progressView').style.display = 'flex';
                        document.getElementById('stepsList').innerHTML = '';
                        document.getElementById('progressBar').style.width = '10%';
                        document.getElementById('progressBar').style.background = 'var(--vscode-progressBar-background)';
                        const spinner = document.querySelector('.spinner');
                        if (spinner) spinner.style.display = 'inline-block';
                        const text = document.getElementById('progressStatusText');
                        if (text) text.textContent = 'Agentic execution in progress...';
                        document.getElementById('stopBtn').style.display = 'flex';
                    } else if (message.type === 'progress_step') {
                        typingQueue = typingQueue.then(() => new Promise(resolve => {
                            const li = document.createElement('li');
                            if (message.noAnimation) {
                                li.style = 'display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; opacity: 1; font-weight: 500; margin-bottom: 8px;';
                            } else {
                                li.style = 'display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; opacity: 0; transform: translateY(5px); animation: fadein 0.4s forwards; font-weight: 500; margin-bottom: 8px;';
                            }
                            li.innerHTML = '<div style="display: flex; align-items: center; gap: 10px;"><div style="color: var(--vscode-progressBar-background); display: flex; align-items: center; background: rgba(255,255,255, 0.05); padding: 4px; border-radius: 50%;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg></div><span class="step-text" style="opacity: 0.9;"></span>' + (message.detail ? '<span style="background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 4px; font-size: 10px; font-family: monospace;">' + message.detail + '</span>' : '') + '</div>';
                            document.getElementById('stepsList').appendChild(li);
                            
                            document.querySelectorAll('#stepsList details').forEach(d => d.removeAttribute('open'));

                            const textSpan = li.querySelector('.step-text');
                            const text = message.text;
                            
                            let currWidth = parseInt(document.getElementById('progressBar').style.width) || 10;
                            document.getElementById('progressBar').style.width = Math.min(95, currWidth + 20) + '%';
                            
                            if (message.noAnimation) {
                                textSpan.textContent = text;
                                document.getElementById('stepsList').scrollTop = document.getElementById('stepsList').scrollHeight;
                                resolve();
                            } else {
                                let i = 0;
                                const interval = setInterval(() => {
                                    textSpan.textContent += text.charAt(i);
                                    i++;
                                    document.getElementById('stepsList').scrollTop = document.getElementById('stepsList').scrollHeight;
                                    if (i >= text.length) {
                                        clearInterval(interval);
                                        resolve();
                                    }
                                }, 15);
                            }
                        }));
                    } else if (message.type === 'progress_detail') {
                        typingQueue = typingQueue.then(() => {
                            const list = document.getElementById('stepsList');
                            const lastLi = list.lastElementChild;
                            if (lastLi) {
                                let details = lastLi.querySelector('details');
                                if (!details) {
                                    details = document.createElement('details');
                                    details.setAttribute('open', '');
                                    details.style = 'margin-left: 26px; margin-top: 2px;';
                                    details.innerHTML = '<summary style="font-size: 10.5px; opacity: 0.7; cursor: pointer; user-select: none;">AI Reasoning & Actions</summary><div class="details-content" style="font-size: 11px; opacity: 0.8; margin-top: 4px; padding-left: 8px; border-left: 2px solid var(--emerald); font-family: monospace; white-space: pre-wrap; line-height: 1.4;"></div>';
                                    lastLi.appendChild(details);
                                }
                                const content = details.querySelector('.details-content');
                                content.textContent += (content.textContent ? '\\n' : '') + message.text;
                                list.scrollTop = list.scrollHeight;
                            }
                        });
                    } else if (message.type === 'progress_done' || message.type === 'progress_error') {
                        typingQueue = typingQueue.then(() => {
                            document.getElementById('progressBar').style.width = '100%';
                            document.getElementById('progressBar').style.background = message.type === 'progress_error' ? 'var(--vscode-testing-iconFailed, #f14c4c)' : 'var(--vscode-progressBar-background)';
                            
                            document.getElementById('stopBtn').style.display = 'none';
                            
                            setTimeout(() => {
                                const spinner = document.querySelector('.spinner');
                                if (spinner) spinner.style.display = 'none';
                                const text = document.getElementById('progressStatusText');
                                if (text) text.textContent = message.type === 'progress_error' ? 'Task failed or cancelled' : 'Task completed successfully';
                            }, message.type === 'progress_error' ? 2000 : 3500);
                        });
                    }
                });

                document.getElementById('stopBtn').addEventListener('click', () => {
                    vscode.postMessage({ type: 'stopProcess' });
                });
                
                // Signal to backend that UI is ready for re-hydration
                vscode.postMessage({ type: 'ready' });
            </script>
        </body>
        </html>`;
  }
};

// src/extension.ts
var outputChannel;
var AITestCodeLensProvider = class {
  provideCodeLenses(document, token) {
    const fsPath = document.uri.fsPath;
    if (fsPath.includes("node_modules") || fsPath.endsWith(".test.js") || fsPath.endsWith(".test.ts") || fsPath.endsWith(".test.jsx") || fsPath.endsWith(".test.tsx") || fsPath.endsWith(".spec.js") || fsPath.endsWith(".spec.ts") || fsPath.endsWith("config.js") || fsPath.endsWith("config.ts")) {
      return [];
    }
    const lenses = [];
    const text = document.getText();
    const regex = /^(?:export\s+)?(?:default\s+)?(class|function)\s+([a-zA-Z0-9_]+)/gm;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const line = document.positionAt(match.index).line;
      const range = new vscode5.Range(line, 0, line, 0);
      const command = {
        title: "$(sparkle) Generate AI Test",
        command: "aitesthq.generateTests",
        arguments: [document.uri]
      };
      lenses.push(new vscode5.CodeLens(range, command));
    }
    return lenses;
  }
};
function activate(context) {
  outputChannel = vscode5.window.createOutputChannel("AI Test CLI");
  const inlineReviewProvider = new InlineReviewProvider(context);
  const sidebarProvider = new AITestSidebarProvider(context);
  const progressProvider = new AITestProgressProvider(context);
  const codeLensProvider = new AITestCodeLensProvider();
  const docSelector = [
    { language: "javascript", scheme: "file" },
    { language: "typescript", scheme: "file" },
    { language: "javascriptreact", scheme: "file" },
    { language: "typescriptreact", scheme: "file" }
  ];
  let codeLensDisposable = vscode5.languages.registerCodeLensProvider(docSelector, codeLensProvider);
  let generateDisposable = vscode5.commands.registerCommand("aitesthq.generateTests", async (uri) => {
    const targetPath = uri ? uri.fsPath : vscode5.window.activeTextEditor?.document.uri.fsPath;
    if (!targetPath) {
      vscode5.window.showErrorMessage("No file selected to generate tests for.");
      return;
    }
    await executeCLICommand(context, sidebarProvider, progressProvider, inlineReviewProvider, "generate", ["--file", `"${targetPath}"`], targetPath, outputChannel);
  });
  let fixDisposable = vscode5.commands.registerCommand("aitesthq.fixTests", async () => {
    const workspaceFolders = vscode5.workspace.workspaceFolders;
    if (!workspaceFolders) {
      vscode5.window.showErrorMessage("No workspace folder found. Please open a project to fix tests.");
      return;
    }
    const targetPath = workspaceFolders[0].uri.fsPath;
    await executeCLICommand(context, sidebarProvider, progressProvider, inlineReviewProvider, "fix", [], targetPath, outputChannel);
  });
  let generateAllDisposable = vscode5.commands.registerCommand("aitesthq.generateAll", async () => {
    const workspaceFolders = vscode5.workspace.workspaceFolders;
    if (!workspaceFolders) {
      vscode5.window.showErrorMessage("No workspace folder found. Please open a project to generate tests.");
      return;
    }
    const targetPath = workspaceFolders[0].uri.fsPath;
    await executeCLICommand(context, sidebarProvider, progressProvider, inlineReviewProvider, "generate", ["--all"], targetPath, outputChannel);
  });
  let sidebarDisposable = vscode5.window.registerWebviewViewProvider(
    "aitesthq.sidebarView",
    sidebarProvider
  );
  let progressDisposable = vscode5.window.registerWebviewViewProvider(
    "aitesthq.progressView",
    progressProvider
  );
  context.subscriptions.push(generateDisposable, fixDisposable, generateAllDisposable, codeLensDisposable, sidebarDisposable, progressDisposable, outputChannel);
}
function deactivate() {
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  activate,
  deactivate
});
