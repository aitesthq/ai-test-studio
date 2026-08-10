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
        const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this._context.extensionUri, 'dist', 'webview.js'));
        return `<!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>AI Test Studio Progress</title>
        </head>
        <body>
            <div id="root" data-view="progress"></div>
            <script src="${scriptUri}"></script>
        </body>
        </html>`;
    }
}
