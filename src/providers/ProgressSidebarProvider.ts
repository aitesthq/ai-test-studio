import * as vscode from 'vscode';
import { exec } from 'child_process';
import { killCurrentChild, isCLIActive } from '../core/executeCLICommand';

export class AITestProgressProvider implements vscode.WebviewViewProvider {
    public webviewView?: vscode.WebviewView;
    private _state = {
        status: 'none', // 'none', 'running', 'done', 'error'
        logs: [] as any[]
    };
    
    constructor(private readonly _context: vscode.ExtensionContext) { }

    public postMessage(message: any) {
        if (message.type === 'progress_start') {
            this._state.status = 'running';
            this._state.logs = [];
        } else if (message.type === 'progress_step' || message.type === 'progress_detail') {
            this._state.logs.push(message);
        } else if (message.type === 'progress_done') {
            this._state.status = 'done';
        } else if (message.type === 'progress_error') {
            this._state.status = 'error';
        }
        
        if (this.webviewView) {
            this.webviewView.webview.postMessage(message);
        }
    }

    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken,
    ) {
        this.webviewView = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._context.extensionUri]
        };
        webviewView.options = { retainContextWhenHidden: true };

        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

        // Re-hydrate state when webview signals it is ready
        webviewView.webview.onDidReceiveMessage(message => {
            if (message.type === 'ready' && this._state.status !== 'none') {
                this.webviewView?.webview.postMessage({ type: 'progress_start' });
                
                // Replay all logs instantly without animations
                this._state.logs.forEach(log => {
                    this.webviewView!.webview.postMessage({ ...log, noAnimation: true });
                });
                
                if (this._state.status === 'done') {
                    this.webviewView?.webview.postMessage({ type: 'progress_done' });
                } else if (this._state.status === 'error') {
                    this.webviewView?.webview.postMessage({ type: 'progress_error' });
                }
            } else if (message.type === 'stopProcess') {
                killCurrentChild();
                vscode.window.showWarningMessage('AI Test Studio run cancelled.');
            }
        });
    }

    private _checkStatus() {
        if (!this.webviewView) return;
        
        const hasWorkspace = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0;
        const workspaceStatus = hasWorkspace ? 'Active' : 'No Folder Open';
        
        exec('npx -v', (error) => {
            const engineStatus = error ? 'Offline' : 'Online';
            const engineHint = error ? 'Install Node.js & NPM' : 'Node.js is ready';
            
            this.webviewView?.webview.postMessage({
                type: 'updateStatus',
                engine: engineStatus,
                engineHint: engineHint,
                workspace: workspaceStatus
            });
        });
    }

    private _getHtmlForWebview(webview: vscode.Webview) {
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
}
