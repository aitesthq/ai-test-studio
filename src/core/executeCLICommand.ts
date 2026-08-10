import * as vscode from 'vscode';
import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

import { InlineReviewProvider } from '../providers/InlineReviewProvider';
import { AITestSidebarProvider } from '../providers/SidebarProvider';
import { AITestProgressProvider } from '../providers/ProgressSidebarProvider';
import { ChildProcess } from 'child_process';

let currentChild: ChildProcess | null = null;

export function killCurrentChild() {
    if (currentChild) {
        currentChild.kill();
        currentChild = null;
    }
}

export function isCLIActive(): boolean {
    return currentChild !== null;
}

export async function executeCLICommand(context: vscode.ExtensionContext, sidebarProvider: AITestSidebarProvider, progressProvider: AITestProgressProvider, inlineReviewProvider: InlineReviewProvider, command: string, args: string[], cwdPath: string, outputChannel: vscode.OutputChannel) {
    vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: `AI Test Studio: ${command === 'generate' ? 'Generating Tests' : 'Fixing Tests'}...`,
        cancellable: true
    }, async (progress, token) => {
        
        outputChannel.hide();
        outputChannel.clear();
        outputChannel.appendLine(`> npx ai-test-cli ${command} ${args.join(' ')}`);
        
        vscode.commands.executeCommand('aitesthq.progressView.focus');
        
        if (progressProvider && progressProvider.postMessage) {
            progressProvider.postMessage({ type: 'progress_start' });
        }
        // Force the main sidebar to update status and disable buttons immediately
        if (sidebarProvider && sidebarProvider.webviewView) {
            sidebarProvider.webviewView.webview.postMessage({ type: 'cliStatusUpdate', isActive: true });
        }
        
        return new Promise<void>(async (resolve, reject) => {
            const workspaceFolder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(cwdPath));
            const cwd = workspaceFolder ? workspaceFolder.uri.fsPath : path.dirname(cwdPath);

            const apiKey = await context.secrets.get('aitesthq.apiKey');
            const provider = context.globalState.get<string>('aitesthq.provider') || 'openai';
            const model = context.globalState.get<string>('aitesthq.model') || '';
            const baseURL = context.globalState.get<string>('aitesthq.baseURL') || '';
            const customHeaders = context.globalState.get<any>('aitesthq.customHeaders');
            const customInstructions = context.globalState.get<string[]>('aitesthq.customInstructions') || [];
            
            const temperature = context.globalState.get<number>('aitesthq.temperature');
            const maxRetries = context.globalState.get<number>('aitesthq.maxRetries');
            const maxSteps = context.globalState.get<number>('aitesthq.maxSteps');
            const maxExplorationSteps = context.globalState.get<number>('aitesthq.maxExplorationSteps');
            const autoFix = context.globalState.get<boolean>('aitesthq.autoFix');

            if (provider !== 'custom' && !apiKey) {
                vscode.window.showWarningMessage('Please configure your LLM Provider and API Key to start testing.', 'Open Configuration').then(selection => {
                    if (selection === 'Open Configuration') {
                        vscode.commands.executeCommand('aitesthq.openSettings');
                    }
                });
                if (progressProvider && progressProvider.postMessage) progressProvider.postMessage({ type: 'progress_done' });
                return resolve();
            }

            interface AITestConfig {
                provider?: string;
                model?: string;
                baseURL?: string;
                customHeaders?: Record<string, string>;
                temperature?: number;
                autoFix?: boolean;
                maxRetries?: number;
                maxSteps?: number;
                maxExplorationSteps?: number;
                customInstructions?: string[];
            }

            const rcPath = path.join(cwd, '.aitestrc.json');
            let aitestrc: AITestConfig = {
                temperature: 0.1,
                autoFix: true,
                maxRetries: -1,
                maxSteps: 50,
                maxExplorationSteps: 5
            };

            if (fs.existsSync(rcPath)) {
                try {
                    const existing = JSON.parse(fs.readFileSync(rcPath, 'utf8'));
                    aitestrc = { ...aitestrc, ...existing };
                } catch (e) {
                    console.warn('Failed to parse existing .aitestrc.json', e);
                }
            }

            aitestrc.provider = provider;
            if (model) aitestrc.model = model;
            if (baseURL) aitestrc.baseURL = baseURL;
            if (customHeaders) aitestrc.customHeaders = customHeaders;
            
            if (temperature !== undefined) aitestrc.temperature = temperature;
            if (maxRetries !== undefined) aitestrc.maxRetries = maxRetries;
            if (maxSteps !== undefined) aitestrc.maxSteps = maxSteps;
            if (maxExplorationSteps !== undefined) aitestrc.maxExplorationSteps = maxExplorationSteps;
            if (autoFix !== undefined) aitestrc.autoFix = autoFix;
            if (customInstructions && customInstructions.length > 0) aitestrc.customInstructions = customInstructions;
            
            fs.writeFileSync(rcPath, JSON.stringify(aitestrc, null, 2));
            
            const envVars: Record<string, string> = { ...process.env as Record<string, string> };
            if (apiKey) {
                if (provider === 'openai') envVars.OPENAI_API_KEY = apiKey;
                else if (provider === 'deepseek') envVars.DEEPSEEK_API_KEY = apiKey;
                else if (provider === 'gemini') envVars.GEMINI_API_KEY = apiKey;
                else if (provider === 'anthropic') envVars.ANTHROPIC_API_KEY = apiKey;
                else if (provider === 'custom') envVars.CUSTOM_API_KEY = apiKey;
            }

            const spawnArgs = [command, ...args];
            if (command === 'generate' || command === 'fix') {
                spawnArgs.push('--preview');
            }

            currentChild = spawn('npx', ['--yes', 'ai-test-cli', ...spawnArgs], {
                cwd: cwd,
                shell: true,
                env: envVars
            });

            let outputBuffer = '';
            let stderrBuffer = '';
            let hasFatalError = false;
            let generatedPreviews: { original: string; preview: string; isNewFile: boolean }[] = [];

            const processLogChunk = (text: string, buffer: string) => {
                let newBuffer = buffer + text;
                const lines = newBuffer.split(/[\r\n]+/);
                newBuffer = lines.pop() || '';
                
                for (const line of lines) {
                        if (line.includes('Analyzing') && line.includes('...')) {
                            const file = line.match(/Analyzing (.*)\.\.\./)?.[1] || '';
                            progressProvider.postMessage({ type: 'progress_step', text: 'Identifying Test Scenarios for', detail: file });
                        }
                        if (line.includes('Evaluating existing test file')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Calculating Initial Coverage' });
                        }
                        if (line.includes('Coverage gaps identified') || (line.includes('Tests passed') && command === 'generate')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Generating Tests' });
                        }
                        if (line.includes('Starting Agentic test generation for')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Initializing Agentic Generation' });
                        }
                        if (line.includes('Analyzing') || line.includes('- Analyzing')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Analyzing Source Code' });
                        }
                        if (line.includes('Evaluating existing test file')) {
                            const fileMatch = line.match(/coverage: (.*)/);
                            progressProvider.postMessage({ type: 'progress_step', text: 'Evaluating Existing Coverage', detail: fileMatch ? fileMatch[1].trim() : '' });
                        }
                        if (line.includes('Pre-flight: Building missing global mock')) {
                            progressProvider.postMessage({ type: 'progress_detail', text: '🛠 Auto-Mocking Dependencies...' });
                        }
                        if (line.includes('Running test suite') || line.includes('Coverage data collected')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Running tests to collect coverage metrics' });
                        }
                        
                        // Generate-specific summaries
                        if (line.includes('Scanning project for source files')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Scanning project for source files...' });
                        }
                        if (line.includes('Starting test generation using Agentic AI')) {
                            const match = line.match(/Found (\d+) files/);
                            const count = match ? match[1] : '';
                            progressProvider.postMessage({ type: 'progress_step', text: `Found ${count} files. Initializing Agentic AI...` });
                        }
                        if (line.includes('Skipped') && line.includes('Existing test suite already fully covers')) {
                            const fileMatch = line.match(/Skipped (.*?):/);
                            if (fileMatch) progressProvider.postMessage({ type: 'progress_step', text: 'Skipped (Already fully covered)', detail: fileMatch[1].trim() });
                        }
                        if (line.includes('Skipped') && line.includes('No testable logic found')) {
                            const fileMatch = line.match(/Skipped (.*?):/);
                            if (fileMatch) progressProvider.postMessage({ type: 'progress_step', text: 'Skipped (No testable logic)', detail: fileMatch[1].trim() });
                        }
                        if (line.includes('Test') && line.includes('passed successfully in isolation')) {
                            const fileMatch = line.match(/Test (.*?) passed/);
                            if (fileMatch) progressProvider.postMessage({ type: 'progress_step', text: 'Test passed successfully in isolation ✅', detail: fileMatch[1].trim() });
                        }
                        if (line.includes('Error generating test for')) {
                            const fileMatch = line.match(/Error generating test for (.*?):/);
                            if (fileMatch) progressProvider.postMessage({ type: 'progress_step', text: 'Error generating test ❌', detail: fileMatch[1].trim() });
                        } else if (line.includes('✖') || line.includes('Error:')) {
                            hasFatalError = true;
                            const errorText = line.replace(/✖|Error:/g, '').trim();
                            progressProvider.postMessage({ type: 'progress_step', text: 'Task Failed ❌', detail: errorText, noAnimation: true });
                        }
                        if (line.includes('Finished! Generated tests for')) {
                            progressProvider.postMessage({ type: 'progress_step', text: line.replace('Finished!', '').trim() });
                        }
                        if (line.includes('AI successfully generated tests for')) {
                            progressProvider.postMessage({ type: 'progress_step', text: line.replace('✨ ', '').trim() });
                        }
                        
                        // Fix-specific logs
                        if (line.includes('Starting Suite-Level Self-Healing Loop')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Initializing Self-Healing Engine' });
                        }
                        if (line.includes('Running tests to find failures')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Evaluating Test Suite for Failures' });
                        }
                        if (line.includes('Identified failing test file:')) {
                            const file = line.match(/Identified failing test file: (.*)/)?.[1] || '';
                            progressProvider.postMessage({ type: 'progress_step', text: 'Diagnosing Failure', detail: file.trim() });
                        }
                        if (line.includes('Delegating repair')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Activating AI Agentic Planner' });
                        }
                        if (line.includes('Evaluating existing mock') || line.includes('Looking for existing mock')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Inspecting existing mocks...' });
                        }
                        if (line.includes('Generating knowledge graph')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Analyzing project dependency graph...' });
                        }
                        if (line.includes('Testing candidate block')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Verifying abstract syntax tree...' });
                        }
                        if (line.includes('- 📖') || line.includes('- 📝') || line.includes('- 🛠') || line.includes('- 🧠') || line.includes('🤔 Reasoning:')) {
                            progressProvider.postMessage({ type: 'progress_detail', text: line.trim() });
                        }
                        if (line.includes('Requesting new repair strategy')) {
                            const match = line.match(/Retry \d+ of ∞/);
                            const retryText = match ? ` (${match[0]})` : '';
                            progressProvider.postMessage({ type: 'progress_step', text: `AI Formulating Repair Strategy${retryText}` });
                        }
                        if (line.includes('AI returned a plan')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Executing AI Repair Plan' });
                        }
                        if (line.includes('AI successfully fixed')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Repair Successful!' });
                        }
                        if (line.includes('Re-evaluating test suite')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Re-evaluating Test Suite...' });
                        }
                        if (line.includes('Tests passed!')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Tests Passed! Suite is Green ✅' });
                        }

                        if (line.includes('[PREVIEW_GENERATED]')) {
                            const previewFile = line.split('[PREVIEW_GENERATED]')[1].trim();
                            if (previewFile) {
                                if (previewFile.includes('|')) {
                                    const parts = previewFile.split('|');
                                    generatedPreviews.push({ 
                                        original: parts[1], 
                                        preview: parts[0],
                                        isNewFile: parts[2] === 'new'
                                    });
                                }
                            }
                        }
                    }
                return newBuffer;
            };

            currentChild.stdout.on('data', (data: Buffer) => {
                const text = data.toString();
                outputChannel.append(text);
                if (progressProvider && progressProvider.postMessage) {
                    outputBuffer = processLogChunk(text, outputBuffer);
                }
            });

            currentChild.stderr.on('data', (data: Buffer) => {
                const text = data.toString();
                outputChannel.append(text);
                if (progressProvider && progressProvider.postMessage) {
                    stderrBuffer = processLogChunk(text, stderrBuffer);
                }
            });
            
            token.onCancellationRequested(() => {
                killCurrentChild();
                outputChannel.appendLine('Operation cancelled by user.');
                if (progressProvider && progressProvider.postMessage) progressProvider.postMessage({ type: 'progress_error' });
                if (sidebarProvider && sidebarProvider.webviewView) sidebarProvider.webviewView.webview.postMessage({ type: 'cliStatusUpdate', isActive: false });
                resolve();
            });

            currentChild.on('close', async (code: number) => {
                killCurrentChild();
                
                if (progressProvider && progressProvider.postMessage) {
                    // Process any remaining buffer before closing
                    const finalBuffer = outputBuffer.trim() + ' ' + stderrBuffer.trim();
                    if (finalBuffer.trim()) {
                        if (finalBuffer.includes('Tests passed!')) {
                            progressProvider.postMessage({ type: 'progress_step', text: 'Tests Passed! Suite is Green ✅' });
                        }
                    }
                    progressProvider.postMessage({ type: (code === 0 && !hasFatalError) ? 'progress_done' : 'progress_error' });
                }
                
                if (sidebarProvider && sidebarProvider.webviewView) {
                    sidebarProvider.webviewView.webview.postMessage({ type: 'cliStatusUpdate', isActive: false });
                }
                if (code === 0) {
                    vscode.window.showInformationMessage(`✨ AI Test Studio: ${command === 'generate' ? 'Tests generated' : 'Tests fixed'} successfully!`);
                    resolve(); // Stop VS Code loader immediately
                    
                    if (command === 'generate' || command === 'fix') {
                        if (generatedPreviews.length > 0) {
                            (async () => {
                                for (const preview of generatedPreviews) {
                                    await inlineReviewProvider.startReview(preview.original, preview.preview, true, preview.isNewFile);
                                }
                            })();
                        } else if (command === 'generate') {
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
            
            currentChild.on('error', (err: any) => {
                vscode.window.showErrorMessage(`Failed to start AI Test Studio: ${err.message}`);
                resolve();
            });
        });
    });
}
