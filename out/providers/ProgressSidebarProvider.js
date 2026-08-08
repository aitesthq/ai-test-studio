"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AITestProgressProvider = void 0;
const vscode = require("vscode");
const child_process_1 = require("child_process");
class AITestProgressProvider {
    _context;
    webviewView;
    constructor(_context) {
        this._context = _context;
    }
    resolveWebviewView(webviewView, context, _token) {
        this.webviewView = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._context.extensionUri]
        };
        // Prevents the webview from reloading and losing progress state when switching tabs
        webviewView.options = { retainContextWhenHidden: true };
        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);
        // No interval needed here, we just receive progress steps
    }
    _checkStatus() {
        if (!this.webviewView)
            return;
        const hasWorkspace = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0;
        const workspaceStatus = hasWorkspace ? 'Active' : 'No Folder Open';
        (0, child_process_1.exec)('npx -v', (error) => {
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
                    background: linear-gradient(90deg, var(--neon-green), var(--emerald));
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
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
                    background-color: var(--neon-green);
                    border-radius: 50%;
                    box-shadow: 0 0 8px var(--neon-green);
                    animation: pulse 2s infinite;
                }
                @keyframes pulse {
                    0% { box-shadow: 0 0 0 0 rgba(0, 230, 118, 0.4); }
                    70% { box-shadow: 0 0 0 6px rgba(0, 230, 118, 0); }
                    100% { box-shadow: 0 0 0 0 rgba(0, 230, 118, 0); }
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
                    background: linear-gradient(135deg, rgba(16, 185, 129, 0.35), rgba(5, 150, 105, 0.35));
                    backdrop-filter: blur(8px);
                    -webkit-backdrop-filter: blur(8px);
                    color: white;
                    box-shadow: 0 4px 14px rgba(16, 185, 129, 0.15);
                    border: 1px solid rgba(16, 185, 129, 0.4);
                }
                .button-primary:hover {
                    transform: translateY(-2px);
                    background: linear-gradient(135deg, rgba(16, 185, 129, 0.55), rgba(5, 150, 105, 0.55));
                    box-shadow: 0 6px 20px rgba(16, 185, 129, 0.3);
                    border-color: rgba(16, 185, 129, 0.6);
                }
                .button-primary:active {
                    transform: translateY(0);
                    background: linear-gradient(135deg, rgba(16, 185, 129, 0.25), rgba(5, 150, 105, 0.25));
                }

                .button-secondary {
                    background-color: var(--vscode-button-secondaryBackground, rgba(255,255,255,0.05));
                    color: var(--vscode-button-secondaryForeground, var(--vscode-foreground));
                    border: 1px solid var(--glass-border);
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
                    <h3 style="margin: 0 0 12px 0; font-size: 14px; font-weight: 600; color: var(--emerald);">Autonomous AI Task Active</h3>
                    
                    <!-- Glowing Progress Bar -->
                    <div style="width: 100%; height: 6px; background: rgba(255,255,255,0.1); border-radius: 3px; overflow: hidden; margin-bottom: 12px;">
                        <div id="progressBar" style="height: 100%; width: 10%; background: var(--neon-green); box-shadow: 0 0 10px var(--neon-green); transition: all 0.5s ease-out; border-radius: 3px;"></div>
                    </div>
                    
                    <div style="font-size: 11.5px; opacity: 0.7; font-weight: 500; font-family: monospace; display: flex; align-items: center; justify-content: center; gap: 8px;">
                        <span class="spinner" style="display: inline-block; width: 12px; height: 12px; border: 2px solid rgba(255,255,255,0.1); border-top-color: var(--emerald); border-radius: 50%; animation: spin 1s linear infinite;"></span>
                        <span id="progressStatusText">Agentic execution in progress...</span>
                    </div>
                </div>

                <!-- Steps List -->
                <ul id="stepsList" style="list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px; max-height: 500px; overflow-y: auto; padding-right: 4px;">
                    <style>
                        #stepsList::-webkit-scrollbar { width: 4px; }
                        #stepsList::-webkit-scrollbar-track { background: transparent; }
                        #stepsList::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }
                        @keyframes spin { to { transform: rotate(360deg); } }
                        @keyframes fadein { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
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

                window.addEventListener('message', event => {
                    const message = event.data;
                    
                    if (message.type === 'progress_start') {
                        document.getElementById('emptyState').style.display = 'none';
                        document.getElementById('progressView').style.display = 'flex';
                        document.getElementById('stepsList').innerHTML = '';
                        document.getElementById('progressBar').style.width = '10%';
                        document.getElementById('progressBar').style.background = 'var(--neon-green)';
                        const spinner = document.querySelector('.spinner');
                        if (spinner) spinner.style.display = 'inline-block';
                        const text = document.getElementById('progressStatusText');
                        if (text) text.textContent = 'Agentic execution in progress...';
                    } else if (message.type === 'progress_step') {
                        const li = document.createElement('li');
                        li.style = 'display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; opacity: 0; transform: translateY(5px); animation: fadein 0.4s forwards; font-weight: 500;';
                        li.innerHTML = '<div style="display: flex; align-items: center; gap: 10px;"><div style="color: var(--emerald); display: flex; align-items: center; background: rgba(16, 185, 129, 0.1); padding: 4px; border-radius: 50%;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg></div><span class="step-text" style="opacity: 0.9;"></span>' + (message.detail ? '<span style="background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 4px; font-size: 10px; font-family: monospace;">' + message.detail + '</span>' : '') + '</div>';
                        document.getElementById('stepsList').appendChild(li);
                        
                        document.querySelectorAll('#stepsList details').forEach(d => d.removeAttribute('open'));

                        const textSpan = li.querySelector('.step-text');
                        let i = 0;
                        const text = message.text;
                        const interval = setInterval(() => {
                            textSpan.textContent += text.charAt(i);
                            i++;
                            if (i >= text.length) clearInterval(interval);
                        }, 15);
                        
                        let currWidth = parseInt(document.getElementById('progressBar').style.width) || 10;
                        document.getElementById('progressBar').style.width = Math.min(95, currWidth + 20) + '%';
                    } else if (message.type === 'progress_detail') {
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
                        }
                    } else if (message.type === 'progress_done' || message.type === 'progress_error') {
                        document.getElementById('progressBar').style.width = '100%';
                        if (message.type === 'progress_error') document.getElementById('progressBar').style.background = '#ff5252';
                        
                        setTimeout(() => {
                            const spinner = document.querySelector('.spinner');
                            if (spinner) spinner.style.display = 'none';
                            const text = document.getElementById('progressStatusText');
                            if (text) text.textContent = message.type === 'progress_error' ? 'Task failed or cancelled' : 'Task completed successfully';
                            document.getElementById('progressBar').style.background = 'var(--neon-green)';
                        }, message.type === 'progress_error' ? 2000 : 3500);
                    }
                });

                document.getElementById('stopBtn').addEventListener('click', () => {
                    vscode.postMessage({ type: 'stopProcess' });
                });
            </script>
        </body>
        </html>`;
    }
}
exports.AITestProgressProvider = AITestProgressProvider;
//# sourceMappingURL=ProgressSidebarProvider.js.map