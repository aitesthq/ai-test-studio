const fs = require('fs');

let ext = fs.readFileSync('src/extension.ts', 'utf8');

// 1. Export currentChild so we can kill it
ext = ext.replace(
    /let outputChannel: vscode.OutputChannel;/,
    'let outputChannel: vscode.OutputChannel;\nlet currentChild: any = null;'
);

// 2. Add sidebarProvider to executeCLICommand signature
ext = ext.replace(
    /async function executeCLICommand\\(context: vscode\\.ExtensionContext, command: string, args: string\\[\\], cwdPath: string\\) \\{/,
    'async function executeCLICommand(context: vscode.ExtensionContext, sidebarProvider: AITestSidebarProvider, command: string, args: string[], cwdPath: string) {'
);

// 3. Pass sidebarProvider to executeCLICommand calls
ext = ext.replace(
    /await executeCLICommand\\(context, 'generate', \\[\\]/g,
    'await executeCLICommand(context, sidebarProvider, \'generate\', []'
);
ext = ext.replace(
    /await executeCLICommand\\(context, 'fix', \\[\\]/g,
    'await executeCLICommand(context, sidebarProvider, \'fix\', []'
);

// 4. Expose webviewView in AITestSidebarProvider
ext = ext.replace(
    /class AITestSidebarProvider implements vscode\\.WebviewViewProvider \\{/,
    'class AITestSidebarProvider implements vscode.WebviewViewProvider {\n    public webviewView?: vscode.WebviewView;'
);
ext = ext.replace(
    /webviewView\\.webview\\.options = \\{/,
    'this.webviewView = webviewView;\n        webviewView.webview.options = {'
);

// 5. Add stopProcess command
ext = ext.replace(
    /case 'runFix':/,
    `case 'stopProcess':
                    if (currentChild) {
                        currentChild.kill();
                        vscode.window.showWarningMessage('AI Test CLI run cancelled.');
                    }
                    break;
                case 'runFix':`
);

// 6. Hook up child process stdout and progress events
ext = ext.replace(
    /const child = spawn\\(/,
    'currentChild = spawn('
);
ext = ext.replace(
    /child\\.stdout\\.on\\('data', \\(data\\) => \\{[^}]*\\}\\);/s,
    `currentChild.stdout.on('data', (data) => {
                const text = data.toString();
                outputChannel.append(text);
                
                if (sidebarProvider.webviewView) {
                    if (text.includes('Analyzing')) {
                        const file = text.match(/Analyzing (.*)\\.\\.\\./)?.[1] || '';
                        sidebarProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Identifying Test Scenarios for', detail: file });
                    }
                    if (text.includes('Evaluating existing test file')) {
                        sidebarProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Calculating Initial Coverage' });
                    }
                    if (text.includes('Coverage gaps identified')) {
                        sidebarProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Generating Tests' });
                    }
                    if (text.includes('Running test suite') || text.includes('Coverage data collected')) {
                        sidebarProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Running tests to collect coverage metrics' });
                    }
                }
            });`
);
ext = ext.replace(/child\\.kill/g, 'currentChild.kill');

// 7. Inject start and done messages
ext = ext.replace(
    /return new Promise<void>\\(async \\(resolve, reject\\) => \\{/,
    `if (sidebarProvider.webviewView) sidebarProvider.webviewView.webview.postMessage({ type: 'progress_start' });
        return new Promise<void>(async (resolve, reject) => {`
);
ext = ext.replace(
    /token\\.onCancellationRequested\\(\\(\\) => \\{[^}]*\\}\\);\\n\\n\\s*currentChild\\.on\\('close', \\(code\\) => \\{[^}]*resolve\\(\\);\\n\\s*\\}\\);\\n\\s*\\}\\);/s,
    `token.onCancellationRequested(() => {
                currentChild.kill();
                outputChannel.appendLine('Operation cancelled by user.');
                if (sidebarProvider.webviewView) sidebarProvider.webviewView.webview.postMessage({ type: 'progress_error' });
                resolve();
            });

            currentChild.on('close', (code) => {
                if (sidebarProvider.webviewView) sidebarProvider.webviewView.webview.postMessage({ type: 'progress_done' });
                resolve();
            });
        });`
);

fs.writeFileSync('src/extension.ts', ext);
