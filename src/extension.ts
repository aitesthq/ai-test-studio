import * as vscode from 'vscode';
import { executeCLICommand, killCurrentChild, isCLIActive } from './core/executeCLICommand';
import { AITestSidebarProvider } from './providers/SidebarProvider';
import { InlineReviewProvider } from './providers/InlineReviewProvider';
import { AITestProgressProvider } from './providers/ProgressSidebarProvider';

let outputChannel: vscode.OutputChannel;

class AITestCodeLensProvider implements vscode.CodeLensProvider {
    provideCodeLenses(document: vscode.TextDocument, token: vscode.CancellationToken): vscode.CodeLens[] {
        const fsPath = document.uri.fsPath;
        
        // Don't show CodeLens in test files, config files, or node_modules
        if (
            fsPath.includes('node_modules') ||
            fsPath.endsWith('.test.js') || fsPath.endsWith('.test.ts') ||
            fsPath.endsWith('.test.jsx') || fsPath.endsWith('.test.tsx') ||
            fsPath.endsWith('.spec.js') || fsPath.endsWith('.spec.ts') ||
            fsPath.endsWith('config.js') || fsPath.endsWith('config.ts')
        ) {
            return [];
        }

        const lenses: vscode.CodeLens[] = [];
        const text = document.getText();
        
        // Match classes and functions (even without export)
        const regex = /^(?:export\s+)?(?:default\s+)?(class|function)\s+([a-zA-Z0-9_]+)/gm;
        let match;
        
        while ((match = regex.exec(text)) !== null) {
            const line = document.positionAt(match.index).line;
            const range = new vscode.Range(line, 0, line, 0);
            
            const command: vscode.Command = {
                title: '$(sparkle) Generate AI Test',
                command: 'aitesthq.generateTests',
                arguments: [document.uri]
            };
            
            lenses.push(new vscode.CodeLens(range, command));
        }
        
        return lenses;
    }
}

export function activate(context: vscode.ExtensionContext) {
    outputChannel = vscode.window.createOutputChannel('AI Test CLI');
    
    const inlineReviewProvider = new InlineReviewProvider(context);
    const sidebarProvider = new AITestSidebarProvider(context);
    const progressProvider = new AITestProgressProvider(context);
    
    // Register CodeLens
    const codeLensProvider = new AITestCodeLensProvider();
    const docSelector = [
        { language: 'javascript', scheme: 'file' },
        { language: 'typescript', scheme: 'file' },
        { language: 'javascriptreact', scheme: 'file' },
        { language: 'typescriptreact', scheme: 'file' }
    ];
    let codeLensDisposable = vscode.languages.registerCodeLensProvider(docSelector, codeLensProvider);
    
    // Command: Show Home Tab
    context.subscriptions.push(
        vscode.commands.registerCommand('aitesthq.showHome', () => {
            if (sidebarProvider.webviewView) {
                sidebarProvider.webviewView.webview.postMessage({ type: 'openTab', tab: 'home' });
            }
        })
    );

    // Command: Show Settings Tab
    context.subscriptions.push(
        vscode.commands.registerCommand('aitesthq.showSettings', () => {
            vscode.commands.executeCommand('aitesthq.sidebarView.focus');
            if (sidebarProvider.webviewView) {
                sidebarProvider.webviewView.webview.postMessage({ type: 'openTab', tab: 'settings' });
            }
        })
    );

    // Command: Generate Tests for File
    let generateDisposable = vscode.commands.registerCommand('aitesthq.generateTests', async (uri: vscode.Uri) => {
        const targetPath = uri ? uri.fsPath : vscode.window.activeTextEditor?.document.uri.fsPath;
        if (!targetPath) {
            vscode.window.showErrorMessage('No file selected to generate tests for.');
            return;
        }
        await executeCLICommand(context, sidebarProvider, progressProvider, inlineReviewProvider, 'generate', ['--file', `"${targetPath}"`], targetPath, outputChannel);
    });

    // Command: Auto-Fix Test Suite
    let fixDisposable = vscode.commands.registerCommand('aitesthq.fixTests', async () => {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) {
            vscode.window.showErrorMessage('No workspace folder found. Please open a project to fix tests.');
            return;
        }
        const targetPath = workspaceFolders[0].uri.fsPath;
        await executeCLICommand(context, sidebarProvider, progressProvider, inlineReviewProvider, 'fix', [], targetPath, outputChannel);
    });

    // Command: Generate All Missing Tests
    let generateAllDisposable = vscode.commands.registerCommand('aitesthq.generateAll', async () => {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (!workspaceFolders) {
            vscode.window.showErrorMessage('No workspace folder found. Please open a project to generate tests.');
            return;
        }
        const targetPath = workspaceFolders[0].uri.fsPath;
        await executeCLICommand(context, sidebarProvider, progressProvider, inlineReviewProvider, 'generate', ['--all'], targetPath, outputChannel);
    });

    // Register Sidebar Webviews
    let sidebarDisposable = vscode.window.registerWebviewViewProvider(
        'aitesthq.sidebarView',
        sidebarProvider
    );
    
    let progressDisposable = vscode.window.registerWebviewViewProvider(
        'aitesthq.progressView',
        progressProvider
    );

    context.subscriptions.push(generateDisposable, fixDisposable, generateAllDisposable, codeLensDisposable, sidebarDisposable, progressDisposable, outputChannel);
}

export function deactivate() {}
