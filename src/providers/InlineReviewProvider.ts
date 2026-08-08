import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

class PreviewContentProvider implements vscode.TextDocumentContentProvider {
    private _onDidChange = new vscode.EventEmitter<vscode.Uri>();
    public readonly onDidChange = this._onDidChange.event;
    private contents = new Map<string, string>();

    public setContent(uri: vscode.Uri, content: string) {
        this.contents.set(uri.toString(), content);
        this._onDidChange.fire(uri);
    }

    public deleteContent(uri: vscode.Uri) {
        this.contents.delete(uri.toString());
    }

    public provideTextDocumentContent(uri: vscode.Uri): string {
        return this.contents.get(uri.toString()) || '';
    }
}

interface ActiveReview {
    oldCode: string;
    newCode: string;
    previewFilePath: string;
    originalFilePath: string;
    isFixMode: boolean;
    isNewFile: boolean;
    virtualUri: vscode.Uri;
    rightUri: vscode.Uri;
    startLine: number;
    resolve: () => void;
}

export class InlineReviewProvider implements vscode.CodeLensProvider {
    private previewProvider = new PreviewContentProvider();
    private activeReviews = new Map<string, ActiveReview>();
    
    private _onDidChangeCodeLenses: vscode.EventEmitter<void> = new vscode.EventEmitter<void>();
    public readonly onDidChangeCodeLenses: vscode.Event<void> = this._onDidChangeCodeLenses.event;

    constructor(context: vscode.ExtensionContext) {
        context.subscriptions.push(vscode.workspace.registerTextDocumentContentProvider('aitest-preview', this.previewProvider));
        context.subscriptions.push(vscode.languages.registerCodeLensProvider({ scheme: 'aitest-preview' }, this));
        context.subscriptions.push(vscode.languages.registerCodeLensProvider({ scheme: 'file' }, this));

        // Register commands to handle Accept/Reject
        context.subscriptions.push(vscode.commands.registerCommand('aitesthq.inline.accept', (originalFilePath: string) => this.acceptReview(originalFilePath)));
        context.subscriptions.push(vscode.commands.registerCommand('aitesthq.inline.reject', (originalFilePath: string) => this.rejectReview(originalFilePath)));

        // Clean up memory and temp files if the user closes the diff editor tab manually
        // WITHOUT reverting the workspace changes
        context.subscriptions.push(vscode.window.tabGroups.onDidChangeTabs(e => {
            for (const closed of e.closed) {
                if (closed.input instanceof vscode.TabInputTextDiff) {
                    const rightUriPath = closed.input.modified.fsPath;
                    for (const [key, review] of this.activeReviews.entries()) {
                        if (review.rightUri.fsPath === rightUriPath) {
                            if (review.previewFilePath && fs.existsSync(review.previewFilePath)) {
                                fs.unlinkSync(review.previewFilePath);
                            }
                            this.previewProvider.deleteContent(review.virtualUri);
                            this.activeReviews.delete(key);
                            review.resolve(); // Resolve promise so next review can trigger
                            this._onDidChangeCodeLenses.fire();
                            if (this.activeReviews.size === 0) {
                                vscode.commands.executeCommand('setContext', 'aitesthq.inReview', false);
                            }
                        }
                    }
                }
            }
        }));
    }

    public provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
        for (const review of this.activeReviews.values()) {
            if (document.uri.fsPath === review.rightUri.fsPath) {
                const range = new vscode.Range(review.startLine, 0, review.startLine, 0);
                
                const acceptLens = new vscode.CodeLens(range, {
                    title: "$(check) Accept AI Changes",
                    command: "aitesthq.inline.accept",
                    arguments: [review.originalFilePath]
                });
                
                const rejectLens = new vscode.CodeLens(range, {
                    title: "$(close) Reject",
                    command: "aitesthq.inline.reject",
                    arguments: [review.originalFilePath]
                });
                
                return [acceptLens, rejectLens];
            }
        }
        return [];
    }

    public async startReview(originalFilePath: string, previewFilePath: string, isFixMode: boolean = false, isNewFileOverride?: boolean) {
        if (!fs.existsSync(previewFilePath)) return;
        
        let isNewFile = isNewFileOverride || false;
        if (!fs.existsSync(originalFilePath)) {
            isNewFile = true;
            fs.writeFileSync(originalFilePath, '', 'utf-8');
        }

        const originalUri = vscode.Uri.file(originalFilePath);
        
        let oldCode = fs.readFileSync(previewFilePath, 'utf-8');
        let newCode = fs.readFileSync(originalFilePath, 'utf-8');

        this.previewProvider.setContent(virtualUri, oldCode);
        let leftUri = virtualUri;
        let rightUri = originalUri;

        // Open native diff editor
        await vscode.commands.executeCommand(
            'vscode.diff',
            leftUri,
            rightUri,
            `${path.basename(originalFilePath)} ↔ AI Proposed Changes`
        );

        // Calculate diff bounds to place the comment at the start of the fix
        const oldLines = oldCode.split('\n');
        const newLines = newCode.split('\n');
        let startLine = 0;
        let endLine = newLines.length - 1;

        for (let i = 0; i < Math.min(oldLines.length, newLines.length); i++) {
            if (oldLines[i] !== newLines[i]) {
                startLine = i;
                break;
            }
        }
        for (let i = 0; i < Math.min(oldLines.length, newLines.length); i++) {
            if (oldLines[oldLines.length - 1 - i] !== newLines[newLines.length - 1 - i]) {
                endLine = newLines.length - 1 - i;
                break;
            }
        }
        
        if (startLine > endLine) {
            endLine = startLine;
        }

        return new Promise<void>((resolve) => {
            const review: ActiveReview = {
                oldCode,
                newCode,
                previewFilePath,
                originalFilePath,
                isFixMode,
                isNewFile,
                virtualUri,
                rightUri,
                startLine,
                resolve
            };
            this.activeReviews.set(originalFilePath, review);
            this._onDidChangeCodeLenses.fire();
            vscode.commands.executeCommand('setContext', 'aitesthq.inReview', true);
        });
    }

    public async acceptReview(originalFilePathOrUri?: string | any) {
        let originalFilePath = typeof originalFilePathOrUri === 'string' ? originalFilePathOrUri : '';
        
        if (!originalFilePath) {
            const reviewItem = Array.from(this.activeReviews.values())[0];
            if (reviewItem) originalFilePath = reviewItem.originalFilePath;
        }

        const review = this.activeReviews.get(originalFilePath);
        if (!review) return;

        const originalUri = vscode.Uri.file(originalFilePath);

        const previewPath = review.previewFilePath;
        if (previewPath && fs.existsSync(previewPath)) {
            fs.unlinkSync(previewPath);
        }
        this.previewProvider.deleteContent(review.virtualUri);

        await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
        
        this.activeReviews.delete(originalFilePath);
        this._onDidChangeCodeLenses.fire();
        if (this.activeReviews.size === 0) {
            vscode.commands.executeCommand('setContext', 'aitesthq.inReview', false);
        }
        
        review.resolve();
        
        vscode.window.showInformationMessage('✅ AI changes accepted! File saved.');
    }

    public async rejectReview(originalFilePathOrUri?: string | any) {
        let originalFilePath = typeof originalFilePathOrUri === 'string' ? originalFilePathOrUri : '';
        
        if (!originalFilePath) {
            const reviewItem = Array.from(this.activeReviews.values())[0];
            if (reviewItem) originalFilePath = reviewItem.originalFilePath;
        }

        const review = this.activeReviews.get(originalFilePath);
        if (!review) return;
        
        // Optimistically remove to prevent re-entrancy from tab closure event
        this.activeReviews.delete(originalFilePath);

        const originalUri = vscode.Uri.file(originalFilePath);

        if (review.isNewFile) {
            if (fs.existsSync(originalFilePath)) {
                fs.unlinkSync(originalFilePath);
            }
        } else {
            const document = await vscode.workspace.openTextDocument(originalUri);
            const edit = new vscode.WorkspaceEdit();
            const fullRange = new vscode.Range(
                document.positionAt(0),
                document.positionAt(document.getText().length)
            );
            edit.replace(originalUri, fullRange, review.oldCode);
            await vscode.workspace.applyEdit(edit);
            await document.save();
        }

        const previewPath = review.previewFilePath;
        if (previewPath && fs.existsSync(previewPath)) {
            fs.unlinkSync(previewPath);
        }
        this.previewProvider.deleteContent(review.virtualUri);

        await vscode.commands.executeCommand('workbench.action.closeActiveEditor');

        this._onDidChangeCodeLenses.fire();
        if (this.activeReviews.size === 0) {
            vscode.commands.executeCommand('setContext', 'aitesthq.inReview', false);
        }
        
        review.resolve();
    }
}
