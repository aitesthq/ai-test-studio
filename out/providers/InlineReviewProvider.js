"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InlineReviewProvider = void 0;
const vscode = require("vscode");
const fs = require("fs");
class InlineReviewProvider {
    commentController;
    greenDecoration;
    activeReviews = new Map();
    constructor(context) {
        this.commentController = vscode.comments.createCommentController('aitest-inline', 'AI Test Studio');
        this.commentController.options = { prompt: 'AI generated code', placeHolder: 'Add a comment...' };
        // Translucent green background to simulate Copilot's inline diff
        this.greenDecoration = vscode.window.createTextEditorDecorationType({
            backgroundColor: 'rgba(46, 160, 67, 0.2)',
            isWholeLine: true
        });
        context.subscriptions.push(this.commentController);
        context.subscriptions.push(this.greenDecoration);
        // Register commands to handle Accept/Reject from the Comment widget
        context.subscriptions.push(vscode.commands.registerCommand('aitesthq.inline.accept', (thread) => this.acceptReview(thread)));
        context.subscriptions.push(vscode.commands.registerCommand('aitesthq.inline.reject', (thread) => this.rejectReview(thread)));
    }
    async startReview(originalFilePath, previewFilePath, isFixMode = false) {
        if (!fs.existsSync(previewFilePath))
            return;
        // If the test file doesn't exist yet, create an empty one so we can open it!
        let isNewFile = false;
        if (!fs.existsSync(originalFilePath)) {
            isNewFile = true;
            fs.writeFileSync(originalFilePath, '', 'utf-8');
        }
        const originalUri = vscode.Uri.file(originalFilePath);
        let oldCode = '';
        let newCode = '';
        if (isFixMode) {
            // In fix mode, previewFilePath is the .bak file (old code).
            // originalFilePath is the already repaired file (new code).
            oldCode = fs.readFileSync(previewFilePath, 'utf-8');
            newCode = fs.readFileSync(originalFilePath, 'utf-8');
        }
        else {
            // In generate mode, previewFilePath is the .preview file (new code).
            // originalFilePath is the current file (old code).
            if (fs.existsSync(originalFilePath)) {
                oldCode = fs.readFileSync(originalFilePath, 'utf-8');
            }
            newCode = fs.readFileSync(previewFilePath, 'utf-8');
        }
        // Open the document (this is the repaired file in fix mode, or the old file in generate mode)
        const document = await vscode.workspace.openTextDocument(originalUri);
        const editor = await vscode.window.showTextDocument(document);
        if (!isFixMode) {
            // Apply a WorkspaceEdit to overwrite the file contents WITHOUT saving
            const edit = new vscode.WorkspaceEdit();
            const fullRange = new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length));
            edit.replace(originalUri, fullRange, newCode);
            const success = await vscode.workspace.applyEdit(edit);
            if (!success)
                return;
        }
        // Calculate diff bounds to highlight ONLY the changed lines
        const oldLines = oldCode.split('\n');
        const newLines = newCode.split('\n');
        let startLine = 0;
        let endLine = newLines.length - 1;
        // Find first differing line from top
        for (let i = 0; i < Math.min(oldLines.length, newLines.length); i++) {
            if (oldLines[i] !== newLines[i]) {
                startLine = i;
                break;
            }
        }
        // Find first differing line from bottom
        for (let i = 0; i < Math.min(oldLines.length, newLines.length); i++) {
            if (oldLines[oldLines.length - 1 - i] !== newLines[newLines.length - 1 - i]) {
                endLine = newLines.length - 1 - i;
                break;
            }
        }
        if (startLine > endLine) {
            endLine = startLine;
        }
        // Apply green highlight to the changed block
        const highlightRange = new vscode.Range(startLine, 0, endLine, 0);
        editor.setDecorations(this.greenDecoration, [highlightRange]);
        // Create the floating comment thread exactly at the start of the fix
        const threadRange = new vscode.Range(startLine, 0, startLine, 0);
        const thread = this.commentController.createCommentThread(originalUri, threadRange, []);
        thread.contextValue = 'ai-review';
        thread.canReply = false;
        // Add a single informational comment
        const comment = new AIReviewComment('✨ AI Test Studio has rewritten this test suite. Review the changes inline.', vscode.CommentMode.Preview, { name: 'AI Test Studio' });
        thread.comments = [comment];
        // Store metadata on the thread for Accept/Reject commands
        thread.oldCode = oldCode;
        thread.previewFilePath = previewFilePath;
        thread.highlightRange = highlightRange;
        thread.isNewFile = isNewFile;
        this.activeReviews.set(originalUri.fsPath, thread);
    }
    async acceptReview(thread) {
        // Find the active editor for this file
        const editor = vscode.window.visibleTextEditors.find(e => e.document.uri.fsPath === thread.uri.fsPath);
        if (editor) {
            // Remove the green background
            editor.setDecorations(this.greenDecoration, []);
        }
        // Clean up the .preview file
        const previewPath = thread.previewFilePath;
        if (previewPath && fs.existsSync(previewPath)) {
            fs.unlinkSync(previewPath);
        }
        // Remove the floating widget
        thread.dispose();
        this.activeReviews.delete(thread.uri.fsPath);
        vscode.window.showInformationMessage('✅ AI changes accepted! Remember to save the file.');
    }
    async rejectReview(thread) {
        const oldCode = thread.oldCode;
        const document = vscode.workspace.textDocuments.find(d => d.uri.fsPath === thread.uri.fsPath);
        if (document && oldCode !== undefined) {
            if (thread.isNewFile) {
                // It was a brand new file, so reject should just close it and delete it.
                await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
                if (fs.existsSync(thread.uri.fsPath)) {
                    fs.unlinkSync(thread.uri.fsPath);
                }
            }
            else {
                // Revert to old code using WorkspaceEdit (works for both unsaved and saved files)
                const edit = new vscode.WorkspaceEdit();
                const fullRange = new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length));
                edit.replace(document.uri, fullRange, oldCode);
                await vscode.workspace.applyEdit(edit);
                // If it was already saved to disk (like in fix mode), we also need to save the reversion
                await document.save();
            }
        }
        const editor = vscode.window.visibleTextEditors.find(e => e.document.uri.fsPath === thread.uri.fsPath);
        if (editor) {
            // Remove green background
            editor.setDecorations(this.greenDecoration, []);
        }
        // Clean up the .preview file
        const previewPath = thread.previewFilePath;
        if (previewPath && fs.existsSync(previewPath)) {
            fs.unlinkSync(previewPath);
        }
        // Remove the floating widget
        thread.dispose();
        this.activeReviews.delete(thread.uri.fsPath);
    }
}
exports.InlineReviewProvider = InlineReviewProvider;
class AIReviewComment {
    body;
    mode;
    author;
    contextValue;
    constructor(body, mode, author, contextValue) {
        this.body = body;
        this.mode = mode;
        this.author = author;
        this.contextValue = contextValue;
    }
}
//# sourceMappingURL=InlineReviewProvider.js.map