"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = require("vscode");
const executeCLICommand_1 = require("./core/executeCLICommand");
const SidebarProvider_1 = require("./providers/SidebarProvider");
const InlineReviewProvider_1 = require("./providers/InlineReviewProvider");
const ProgressSidebarProvider_1 = require("./providers/ProgressSidebarProvider");
let outputChannel;
class AITestCodeLensProvider {
    provideCodeLenses(document, token) {
        const fsPath = document.uri.fsPath;
        // Don't show CodeLens in test files, config files, or node_modules
        if (fsPath.includes('node_modules') ||
            fsPath.endsWith('.test.js') || fsPath.endsWith('.test.ts') ||
            fsPath.endsWith('.test.jsx') || fsPath.endsWith('.test.tsx') ||
            fsPath.endsWith('.spec.js') || fsPath.endsWith('.spec.ts') ||
            fsPath.endsWith('config.js') || fsPath.endsWith('config.ts')) {
            return [];
        }
        const lenses = [];
        const text = document.getText();
        // Match classes and functions (even without export)
        const regex = /^(?:export\s+)?(?:default\s+)?(class|function)\s+([a-zA-Z0-9_]+)/gm;
        let match;
        while ((match = regex.exec(text)) !== null) {
            const line = document.positionAt(match.index).line;
            const range = new vscode.Range(line, 0, line, 0);
            const command = {
                title: '$(sparkle) Generate AI Test',
                command: 'aitesthq.generateTests',
                arguments: [document.uri]
            };
            lenses.push(new vscode.CodeLens(range, command));
        }
        return lenses;
    }
}
function activate(context) {
    outputChannel = vscode.window.createOutputChannel('AI Test CLI');
    const inlineReviewProvider = new InlineReviewProvider_1.InlineReviewProvider(context);
    const sidebarProvider = new SidebarProvider_1.AITestSidebarProvider(context);
    const progressProvider = new ProgressSidebarProvider_1.AITestProgressProvider(context);
    // Register CodeLens
    const codeLensProvider = new AITestCodeLensProvider();
    const docSelector = [
        { language: 'javascript', scheme: 'file' },
        { language: 'typescript', scheme: 'file' },
        { language: 'javascriptreact', scheme: 'file' },
        { language: 'typescriptreact', scheme: 'file' }
    ];
    let codeLensDisposable = vscode.languages.registerCodeLensProvider(docSelector, codeLensProvider);
    // Command: Generate Tests for File
    let generateDisposable = vscode.commands.registerCommand('aitesthq.generateTests', async (uri) => {
        const targetPath = uri ? uri.fsPath : vscode.window.activeTextEditor?.document.uri.fsPath;
        if (!targetPath) {
            vscode.window.showErrorMessage('No file selected to generate tests for.');
            return;
        }
        await (0, executeCLICommand_1.executeCLICommand)(context, sidebarProvider, progressProvider, inlineReviewProvider, 'generate', ['--file', `"${targetPath}"`], targetPath, outputChannel);
    });
    // Command: Auto-Fix Test Suite
    let fixDisposable = vscode.commands.registerCommand('aitesthq.fixTests', async () => {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) {
            vscode.window.showErrorMessage('No workspace folder found. Please open a project to fix tests.');
            return;
        }
        const targetPath = workspaceFolders[0].uri.fsPath;
        await (0, executeCLICommand_1.executeCLICommand)(context, sidebarProvider, progressProvider, inlineReviewProvider, 'fix', [], targetPath, outputChannel);
    });
    // Command: Generate All Missing Tests
    let generateAllDisposable = vscode.commands.registerCommand('aitesthq.generateAll', async () => {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) {
            vscode.window.showErrorMessage('No workspace folder found. Please open a project to generate tests.');
            return;
        }
        const targetPath = workspaceFolders[0].uri.fsPath;
        await (0, executeCLICommand_1.executeCLICommand)(context, sidebarProvider, progressProvider, inlineReviewProvider, 'generate', ['--all'], targetPath, outputChannel);
    });
    // Register Sidebar Webviews
    let sidebarDisposable = vscode.window.registerWebviewViewProvider('aitesthq.sidebarView', sidebarProvider);
    let progressDisposable = vscode.window.registerWebviewViewProvider('aitesthq.progressView', progressProvider);
    context.subscriptions.push(generateDisposable, fixDisposable, generateAllDisposable, codeLensDisposable, sidebarDisposable, progressDisposable, outputChannel);
}
function deactivate() { }
//# sourceMappingURL=extension.js.map