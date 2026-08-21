import * as vscode from 'vscode';
import { exec } from 'child_process';
import { killCurrentChild, isCLIActive } from '../core/executeCLICommand';

export class AITestSidebarProvider implements vscode.WebviewViewProvider {
    public webviewView?: vscode.WebviewView;
    constructor(private readonly _context: vscode.ExtensionContext) { }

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
        // Prevents the webview from reloading and losing progress state when switching tabs
        webviewView.options = { retainContextWhenHidden: true };

        webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

        webviewView.webview.onDidReceiveMessage(data => {
            switch (data.type) {
                case 'stopProcess':
                    killCurrentChild();
                    vscode.window.showWarningMessage('AI Test Studio run cancelled.');
                    break;
                case 'runFix':
                    vscode.commands.executeCommand('aitesthq.fixTests');
                    break;
                case 'runGenerateAll':
                    vscode.commands.executeCommand('aitesthq.generateAll');
                    break;
                case 'openSettings':
                    vscode.commands.executeCommand('aitesthq.openSettings');
                    break;
                case 'saveConfig':
                    if (data.apiKey) {
                        this._context.secrets.store('aitesthq.apiKey', data.apiKey);
                    }
                    this._context.globalState.update('aitesthq.provider', data.provider);
                    this._context.globalState.update('aitesthq.model', data.model);
                    this._context.globalState.update('aitesthq.baseURL', data.baseURL);
                    
                    let customHeaders = undefined;
                    if (data.customHeaders && data.customHeaders.trim().length > 0) {
                        try {
                            customHeaders = JSON.parse(data.customHeaders);
                        } catch (e) {
                            vscode.window.showErrorMessage('Custom Headers must be valid JSON.');
                            return;
                        }
                    }
                    this._context.globalState.update('aitesthq.customHeaders', customHeaders);

                    let customInstructions = undefined;
                    if (typeof data.customInstructions === 'string' && data.customInstructions.trim().length > 0) {
                        customInstructions = data.customInstructions.split(/\r?\n|\\n/).map((l: string) => l.trim()).filter((l: string) => l.length > 0);
                    }
                    this._context.globalState.update('aitesthq.customInstructions', customInstructions);

                    this._context.globalState.update('aitesthq.temperature', data.temperature);
                    this._context.globalState.update('aitesthq.maxRetries', data.maxRetries);
                    this._context.globalState.update('aitesthq.maxSteps', data.maxSteps);
                    this._context.globalState.update('aitesthq.maxExplorationSteps', data.maxExplorationSteps);
                    this._context.globalState.update('aitesthq.autoFix', data.autoFix);

                    vscode.window.showInformationMessage(`✨ AI Test Studio: Settings Saved!`);
                    break;
            }
        });

        // If the webview was destroyed but the CLI is still running, check status to disable buttons
        this._checkStatus();
        setInterval(() => this._checkStatus(), 2000);
    }

    private _checkStatus() {
        if (!this.webviewView) return;
        
        // Notify the webview if the CLI is active so it can disable buttons
        const cliActive = isCLIActive();
        this.webviewView.webview.postMessage({ type: 'cliStatusUpdate', isActive: cliActive });
        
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
        const provider = this._context.globalState.get<string>('aitesthq.provider') || 'gemini';
        const model = this._context.globalState.get<string>('aitesthq.model') || '';
        const baseURL = this._context.globalState.get<string>('aitesthq.baseURL') || '';
        const customHeadersRaw = this._context.globalState.get<any>('aitesthq.customHeaders');
        const customHeaders = customHeadersRaw ? JSON.stringify(customHeadersRaw) : '';
        const customInstructionsRaw = this._context.globalState.get<string[]>('aitesthq.customInstructions') || [];
        const customInstructions = customInstructionsRaw.join('\n');
        
        const temperature = this._context.globalState.get<number>('aitesthq.temperature') ?? 0.1;
        const maxRetries = this._context.globalState.get<number>('aitesthq.maxRetries') ?? -1;
        const maxSteps = this._context.globalState.get<number>('aitesthq.maxSteps') ?? 50;
        const maxExplorationSteps = this._context.globalState.get<number>('aitesthq.maxExplorationSteps') ?? 5;
        const autoFix = this._context.globalState.get<boolean>('aitesthq.autoFix') ?? true;

        const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this._context.extensionUri, 'dist', 'webview.js'));
        
        const initialData = {
            provider, model, baseURL, customHeaders, customInstructions,
            temperature, maxRetries, maxSteps, maxExplorationSteps, autoFix
        };

        return `<!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>AI Test Studio</title>
        </head>
        <body>
            <div id="root" data-view="sidebar"></div>
            <script>
                window.initialData = ${JSON.stringify(initialData)};
            </script>
            <script src="${scriptUri}"></script>
        </body>
        </html>`;
    }
}
