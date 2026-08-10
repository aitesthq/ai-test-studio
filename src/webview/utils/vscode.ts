// @ts-ignore
const vscodeApi = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;

export const vscode = {
    postMessage: (message: any) => {
        if (vscodeApi) {
            vscodeApi.postMessage(message);
        } else {
            console.warn('vscode api not available, message:', message);
        }
    }
};
