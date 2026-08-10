export const PROGRESS_STYLES = `
    :root {
        --neon-green: rgba(0, 230, 118, 0.85);
        --emerald: rgba(16, 185, 129, 0.85);
        --dark-bg: rgba(0, 0, 0, 0.2);
        --glass-border: rgba(255, 255, 255, 0.08);
    }
    
    .progress-container {
        padding: 16px 8px;
        color: var(--vscode-foreground);
        font-family: var(--vscode-font-family);
        display: flex;
        flex-direction: column;
        gap: 16px;
        min-height: 100vh;
        box-sizing: border-box;
    }

    .empty-state {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        opacity: 0.5;
        margin-top: 40px;
    }

    .status-card {
        background: var(--dark-bg);
        padding: 16px;
        border-radius: 8px;
        border: 1px solid var(--glass-border);
        text-align: center;
    }
    
    .status-card h3 {
        margin: 0 0 12px 0;
        font-size: 14px;
        font-weight: 600;
        color: var(--vscode-foreground);
    }

    .progress-bar-container {
        width: 100%;
        height: 6px;
        background: rgba(255,255,255,0.1);
        border-radius: 3px;
        overflow: hidden;
        margin-bottom: 12px;
    }

    .progress-bar {
        height: 100%;
        background: var(--vscode-progressBar-background);
        transition: all 0.5s ease-out;
        border-radius: 3px;
    }

    .status-text {
        font-size: 11.5px;
        opacity: 0.7;
        font-weight: 500;
        font-family: monospace;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
    }

    .spinner {
        display: inline-block;
        width: 12px;
        height: 12px;
        border: 2px solid rgba(255,255,255,0.1);
        border-top-color: var(--vscode-progressBar-background);
        border-radius: 50%;
        animation: spin 1s linear infinite;
    }
    
    @keyframes spin { 
        to { transform: rotate(360deg); } 
    }

    .log-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
        flex: 1;
        overflow-y: auto;
        padding-right: 4px;
    }
    
    .log-list::-webkit-scrollbar { width: 4px; }
    .log-list::-webkit-scrollbar-track { background: transparent; }
    .log-list::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }

    .log-item {
        display: flex;
        gap: 12px;
        align-items: flex-start;
        animation: fadein 0.4s forwards;
        padding: 4px 0;
    }
    
    @keyframes fadein {
        from { opacity: 0; transform: translateY(10px); }
        to { opacity: 1; transform: translateY(0); }
    }

    .thought-block {
        font-size: 11px;
        font-family: monospace;
        color: rgba(255, 255, 255, 0.8);
        border-left: 2px solid var(--emerald);
        padding: 0 0 0 8px;
        margin-top: 4px;
        white-space: pre-wrap;
        line-height: 1.4;
    }

    .detail-box {
        font-size: 11.5px;
        opacity: 0.8;
        font-family: monospace;
        white-space: pre-wrap;
        line-height: 1.4;
        background: rgba(255,255,255,0.05);
        padding: 6px 8px;
        border-radius: 4px;
        margin-top: 4px;
    }

    .btn {
        width: 100%;
        padding: 12px;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        font-weight: 600;
        font-size: 13px;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 8px;
    }

    .btn-danger {
        background-color: transparent;
        color: #ff5252;
        border: 1px solid rgba(255, 82, 82, 0.3);
    }
    .btn-danger:hover {
        background-color: rgba(255, 82, 82, 0.1);
    }

    .footer {
        margin-top: auto;
        padding-top: 24px;
        font-size: 11px;
        opacity: 0.5;
        text-align: center;
        font-weight: 500;
        letter-spacing: 0.2px;
    }
`;

export const SIDEBAR_STYLES = `
    :root {
        --neon-green: rgba(0, 230, 118, 0.85);
        --dark-bg: rgba(0, 0, 0, 0.2);
        --glass-border: rgba(255, 255, 255, 0.08);
    }
    
    .sidebar-container {
        padding: 16px 8px;
        color: var(--vscode-foreground);
        font-family: var(--vscode-font-family);
        background-color: transparent;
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
        color: var(--vscode-foreground);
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
        border-radius: 50%;
        background-color: var(--neon-green);
        box-shadow: 0 0 8px var(--neon-green);
        animation: pulse 2s infinite;
    }
    
    @keyframes pulse {
        0% { box-shadow: 0 0 0 0 rgba(0, 230, 118, 0.4); }
        70% { box-shadow: 0 0 0 6px rgba(0, 230, 118, 0); }
        100% { box-shadow: 0 0 0 0 rgba(0, 230, 118, 0); }
    }

    .btn {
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
    .btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .btn-primary {
        background-color: var(--vscode-button-background);
        color: var(--vscode-button-foreground);
        border: 1px solid var(--vscode-button-border, transparent);
    }
    .btn-primary:hover:not(:disabled) {
        background-color: var(--vscode-button-hoverBackground);
    }

    .btn-secondary {
        background-color: var(--vscode-button-secondaryBackground, rgba(255,255,255,0.05));
        color: var(--vscode-button-secondaryForeground, var(--vscode-foreground));
        border: 1px solid var(--vscode-button-border, var(--glass-border));
    }
    .btn-secondary:hover:not(:disabled) {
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
`;


