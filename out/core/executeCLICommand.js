"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.killCurrentChild = killCurrentChild;
exports.isCLIActive = isCLIActive;
exports.executeCLICommand = executeCLICommand;
const vscode = require("vscode");
const child_process_1 = require("child_process");
const path = require("path");
const fs = require("fs");
let currentChild = null;
function killCurrentChild() {
    if (currentChild) {
        currentChild.kill();
        currentChild = null;
    }
}
function isCLIActive() {
    return currentChild !== null;
}
async function executeCLICommand(context, sidebarProvider, progressProvider, inlineReviewProvider, command, args, cwdPath, outputChannel) {
    vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: `AI Test Studio: ${command === 'generate' ? 'Generating Tests' : 'Fixing Tests'}...`,
        cancellable: true
    }, async (progress, token) => {
        outputChannel.hide();
        outputChannel.clear();
        outputChannel.appendLine(`> npx ai-test-cli ${command} ${args.join(' ')}`);
        vscode.commands.executeCommand('aitesthq.progressView.focus');
        if (progressProvider && progressProvider.webviewView) {
            progressProvider.webviewView.webview.postMessage({ type: 'progress_start' });
        }
        // Force the main sidebar to update status and disable buttons immediately
        if (sidebarProvider && sidebarProvider.webviewView) {
            sidebarProvider.webviewView.webview.postMessage({ type: 'cliStatusUpdate', isActive: true });
        }
        return new Promise(async (resolve, reject) => {
            const workspaceFolder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(cwdPath));
            const cwd = workspaceFolder ? workspaceFolder.uri.fsPath : path.dirname(cwdPath);
            const apiKey = await context.secrets.get('aitesthq.apiKey');
            const provider = context.globalState.get('aitesthq.provider') || 'openai';
            const model = context.globalState.get('aitesthq.model') || '';
            const baseURL = context.globalState.get('aitesthq.baseURL') || '';
            const customHeaders = context.globalState.get('aitesthq.customHeaders');
            if (provider !== 'custom' && !apiKey) {
                vscode.window.showWarningMessage('Please configure your LLM Provider and API Key to start testing.', 'Open Configuration').then(selection => {
                    if (selection === 'Open Configuration') {
                        if (sidebarProvider && sidebarProvider.webviewView) {
                            sidebarProvider.webviewView.webview.postMessage({ type: 'open_config' });
                        }
                    }
                });
                if (sidebarProvider && sidebarProvider.webviewView)
                    sidebarProvider.webviewView.webview.postMessage({ type: 'progress_done' });
                return resolve();
            }
            const rcPath = path.join(cwd, '.aitestrc.json');
            if (!fs.existsSync(rcPath)) {
                const aitestrc = { provider };
                if (model)
                    aitestrc.model = model;
                if (baseURL)
                    aitestrc.baseURL = baseURL;
                if (customHeaders)
                    aitestrc.customHeaders = customHeaders;
                fs.writeFileSync(rcPath, JSON.stringify(aitestrc, null, 2));
            }
            const envVars = { ...process.env };
            if (apiKey) {
                if (provider === 'openai')
                    envVars.OPENAI_API_KEY = apiKey;
                else if (provider === 'deepseek')
                    envVars.DEEPSEEK_API_KEY = apiKey;
                else if (provider === 'gemini')
                    envVars.GEMINI_API_KEY = apiKey;
                else if (provider === 'anthropic')
                    envVars.ANTHROPIC_API_KEY = apiKey;
                else if (provider === 'custom')
                    envVars.CUSTOM_API_KEY = apiKey;
            }
            const spawnArgs = [command, ...args];
            if (command === 'generate' || command === 'fix') {
                spawnArgs.push('--preview');
            }
            // DEV OVERRIDE: Point directly to the local CLI build so we can test unreleased changes!
            currentChild = (0, child_process_1.spawn)('node', ['/Users/chijinduazubuike/ai-test-generator/dist/index.js', ...spawnArgs], {
                cwd: cwd,
                shell: true,
                env: envVars
            });
            let outputBuffer = '';
            let generatedPreviews = [];
            currentChild.stdout.on('data', (data) => {
                const text = data.toString();
                outputChannel.append(text);
                if (progressProvider && progressProvider.webviewView) {
                    outputBuffer += text;
                    const lines = outputBuffer.split('\n');
                    outputBuffer = lines.pop() || '';
                    for (const line of lines) {
                        if (line.includes('Analyzing') && line.includes('...')) {
                            const file = line.match(/Analyzing (.*)\.\.\./)?.[1] || '';
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Identifying Test Scenarios for', detail: file });
                        }
                        if (line.includes('Evaluating existing test file')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Calculating Initial Coverage' });
                        }
                        if (line.includes('Coverage gaps identified') || (line.includes('Tests passed') && command === 'generate')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Generating Tests' });
                        }
                        if (line.includes('Starting Agentic test generation for')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Initializing Agentic Generation' });
                        }
                        if (line.includes('Analyzing') || line.includes('- Analyzing')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Analyzing Source Code' });
                        }
                        if (line.includes('Evaluating existing test file')) {
                            const fileMatch = line.match(/coverage: (.*)/);
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Evaluating Existing Coverage', detail: fileMatch ? fileMatch[1].trim() : '' });
                        }
                        if (line.includes('Pre-flight: Building missing global mock')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_detail', text: '🛠 Auto-Mocking Dependencies...' });
                        }
                        if (line.includes('Running test suite') || line.includes('Coverage data collected')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Running tests to collect coverage metrics' });
                        }
                        // Generate-specific summaries
                        if (line.includes('Scanning project for source files')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Scanning project for source files...' });
                        }
                        if (line.includes('Starting test generation using Agentic AI')) {
                            const match = line.match(/Found (\d+) files/);
                            const count = match ? match[1] : '';
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: `Found ${count} files. Initializing Agentic AI...` });
                        }
                        if (line.includes('Skipped') && line.includes('Existing test suite already fully covers')) {
                            const fileMatch = line.match(/Skipped (.*?):/);
                            if (fileMatch)
                                progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Skipped (Already fully covered)', detail: fileMatch[1].trim() });
                        }
                        if (line.includes('Skipped') && line.includes('No testable logic found')) {
                            const fileMatch = line.match(/Skipped (.*?):/);
                            if (fileMatch)
                                progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Skipped (No testable logic)', detail: fileMatch[1].trim() });
                        }
                        if (line.includes('Test') && line.includes('passed successfully in isolation')) {
                            const fileMatch = line.match(/Test (.*?) passed/);
                            if (fileMatch)
                                progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Test passed successfully in isolation ✅', detail: fileMatch[1].trim() });
                        }
                        if (line.includes('Error generating test for')) {
                            const fileMatch = line.match(/Error generating test for (.*?):/);
                            if (fileMatch)
                                progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Error generating test ❌', detail: fileMatch[1].trim() });
                        }
                        if (line.includes('Finished! Generated tests for')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: line.replace('Finished!', '').trim() });
                        }
                        if (line.includes('AI successfully generated tests for')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: line.replace('✨ ', '').trim() });
                        }
                        // Fix-specific logs
                        if (line.includes('Starting Suite-Level Self-Healing Loop')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Initializing Self-Healing Engine' });
                        }
                        if (line.includes('Running tests to find failures')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Evaluating Test Suite for Failures' });
                        }
                        if (line.includes('Identified failing test file:')) {
                            const file = line.match(/Identified failing test file: (.*)/)?.[1] || '';
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Diagnosing Failure', detail: file.trim() });
                        }
                        if (line.includes('Delegating repair')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Activating AI Agentic Planner' });
                        }
                        if (line.includes('Evaluating existing mock') || line.includes('Looking for existing mock')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Inspecting existing mocks...' });
                        }
                        if (line.includes('Generating knowledge graph')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Analyzing project dependency graph...' });
                        }
                        if (line.includes('Testing candidate block')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Verifying abstract syntax tree...' });
                        }
                        if (line.includes('- 📖') || line.includes('- 📝') || line.includes('- 🛠') || line.includes('- 🧠') || line.includes('🤔 Reasoning:')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_detail', text: line.trim() });
                        }
                        if (line.includes('Requesting new repair strategy')) {
                            const match = line.match(/Retry \d+ of ∞/);
                            const retryText = match ? ` (${match[0]})` : '';
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: `AI Formulating Repair Strategy${retryText}` });
                        }
                        if (line.includes('AI returned a plan')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Executing AI Repair Plan' });
                        }
                        if (line.includes('AI successfully fixed')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Repair Successful!' });
                        }
                        if (line.includes('Re-evaluating test suite')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Re-evaluating Test Suite...' });
                        }
                        if (line.includes('Tests passed!')) {
                            progressProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Tests Passed! Suite is Green ✅' });
                        }
                        if (line.includes('[PREVIEW_GENERATED]')) {
                            const previewFile = line.split('[PREVIEW_GENERATED]')[1].trim();
                            if (previewFile) {
                                if (command === 'generate' && previewFile.endsWith('.preview')) {
                                    const originalFile = previewFile.replace(/\.preview$/, '');
                                    generatedPreviews.push({ original: originalFile, preview: previewFile });
                                }
                                else if (command === 'fix' && previewFile.includes('|')) {
                                    // For fix, the CLI outputs backupPath|testFilePath
                                    const parts = previewFile.split('|');
                                    generatedPreviews.push({ original: parts[1], preview: parts[0] });
                                }
                            }
                        }
                    }
                }
            });
            currentChild.stderr.on('data', (data) => {
                outputChannel.append(data.toString());
            });
            token.onCancellationRequested(() => {
                killCurrentChild();
                outputChannel.appendLine('Operation cancelled by user.');
                if (progressProvider && progressProvider.webviewView)
                    progressProvider.webviewView.webview.postMessage({ type: 'progress_error' });
                if (sidebarProvider && sidebarProvider.webviewView)
                    sidebarProvider.webviewView.webview.postMessage({ type: 'cliStatusUpdate', isActive: false });
                resolve();
            });
            currentChild.on('close', async (code) => {
                killCurrentChild();
                if (progressProvider && progressProvider.webviewView) {
                    progressProvider.webviewView.webview.postMessage({ type: code === 0 ? 'progress_done' : 'progress_error' });
                }
                if (sidebarProvider && sidebarProvider.webviewView) {
                    sidebarProvider.webviewView.webview.postMessage({ type: 'cliStatusUpdate', isActive: false });
                }
                if (code === 0) {
                    vscode.window.showInformationMessage(`✨ AI Test Studio: ${command === 'generate' ? 'Tests generated' : 'Tests fixed'} successfully!`);
                    if (command === 'generate' || command === 'fix') {
                        if (generatedPreviews.length > 0) {
                            for (const preview of generatedPreviews) {
                                await inlineReviewProvider.startReview(preview.original, preview.preview, command === 'fix');
                            }
                        }
                        else if (command === 'generate') {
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
                                    }
                                    catch (e) {
                                    }
                                }
                            }, 500);
                        }
                    }
                    resolve();
                }
                else {
                    vscode.window.showErrorMessage(`AI Test Studio: ${command} failed. Check the output channel for details.`);
                    resolve();
                }
            });
            currentChild.on('error', (err) => {
                vscode.window.showErrorMessage(`Failed to start AI Test Studio: ${err.message}`);
                resolve();
            });
        });
    });
}
//# sourceMappingURL=executeCLICommand.js.map