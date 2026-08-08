const fs = require('fs');

let ext = fs.readFileSync('src/extension.ts', 'utf8');

// 1. Export sidebarProvider and pass it to executeCLICommand
ext = ext.replace(
    /const sidebarProvider = new AITestSidebarProvider\\(context\\);/g,
    'const sidebarProvider = new AITestSidebarProvider(context);'
);
ext = ext.replace(
    /await executeCLICommand\\(context, 'generate', \\[\\]/g,
    'await executeCLICommand(context, sidebarProvider, \\'generate\\', []'
);
ext = ext.replace(
    /await executeCLICommand\\(context, 'fix', \\[\\]/g,
    'await executeCLICommand(context, sidebarProvider, \\'fix\\', []'
);

// 2. Add sidebarProvider parameter to executeCLICommand
ext = ext.replace(
    /async function executeCLICommand\\(context: vscode.ExtensionContext, command: string, args: string\\[\\], cwdPath: string\\) \\{/,
    'let currentChild: any = null;\nasync function executeCLICommand(context: vscode.ExtensionContext, sidebarProvider: AITestSidebarProvider, command: string, args: string[], cwdPath: string) {'
);

// 3. Setup child assignment and cancel handling
ext = ext.replace(
    /const child = spawn\\(/,
    'currentChild = spawn('
);

// 4. Update child.stdout.on to send progress events
ext = ext.replace(
    /child\\.stdout\\.on\\('data', \\(data\\) => \\{\\n\\s*outputChannel\\.append\\(data\\.toString\\(\\)\\);\\n\\s*\\}\\);/g,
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
                    if (text.includes('AI returned')) {
                        sidebarProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Generating Tests' });
                    }
                    if (text.includes('Running test suite') || text.includes('Coverage data collected')) {
                        sidebarProvider.webviewView.webview.postMessage({ type: 'progress_step', text: 'Running tests to collect coverage metrics' });
                    }
                }
            });`
);
ext = ext.replace(/child\\./g, 'currentChild.');

// 5. Add start/stop events
ext = ext.replace(
    /return new Promise<void>\\(async \\(resolve, reject\\) => \\{/,
    `if (sidebarProvider.webviewView) sidebarProvider.webviewView.webview.postMessage({ type: 'progress_start' });
        return new Promise<void>(async (resolve, reject) => {`
);
ext = ext.replace(
    /resolve\\(\\);\\n\\s*\\}\\);\\n\\s*\\}\\);/g,
    `if (sidebarProvider.webviewView) sidebarProvider.webviewView.webview.postMessage({ type: 'progress_done' });
                resolve();
            });
        });`
);

// 6. Expose webviewView and add stopProcess
ext = ext.replace(
    /class AITestSidebarProvider implements vscode.WebviewViewProvider \\{/g,
    'class AITestSidebarProvider implements vscode.WebviewViewProvider {\n    public webviewView?: vscode.WebviewView;'
);
ext = ext.replace(
    /webviewView\\.webview\\.options = \\{/,
    'this.webviewView = webviewView;\n        webviewView.webview.options = {'
);
ext = ext.replace(
    /case 'runFix':/g,
    `case 'stopProcess':
                    if (currentChild) {
                        currentChild.kill();
                        vscode.window.showWarningMessage('AI Test CLI run cancelled.');
                    }
                    break;
                case 'runFix':`
);

fs.writeFileSync('src/extension.ts', ext);
