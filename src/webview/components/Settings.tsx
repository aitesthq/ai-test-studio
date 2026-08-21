import React, { useState, useEffect } from 'react';

import { vscode } from '../utils/vscode';

interface SettingsState {
    provider: string;
    model: string;
    baseURL: string;
    customHeaders: string;
    customInstructions: string;
    temperature: number;
    maxRetries: number;
    maxSteps: number;
    maxExplorationSteps: number;
    autoFix: boolean;
}

export default function Settings() {
    const [state, setState] = useState<SettingsState>({
        provider: 'gemini',
        model: '',
        baseURL: '',
        customHeaders: '',
        customInstructions: '',
        temperature: 0.1,
        maxRetries: -1,
        maxSteps: 50,
        maxExplorationSteps: 5,
        autoFix: true
    });
    
    const [apiKey, setApiKey] = useState('');
    const [isCLIActive, setIsCLIActive] = useState(false);

    useEffect(() => {
        // @ts-ignore
        if (window.initialData) {
            // @ts-ignore
            setState(window.initialData);
        }

        const handleMessage = (event: MessageEvent) => {
            const message = event.data;
            if (message.type === 'cliStatusUpdate') {
                setIsCLIActive(message.isActive);
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, []);

    const handleSave = () => {
        vscode.postMessage({
            type: 'saveConfig',
            ...state,
            apiKey
        });
        // @ts-ignore
        window.initialData = { ...window.initialData, ...state };
    };

    return (
        <div style={{ padding: '16px 8px', fontFamily: 'var(--vscode-font-family)', color: 'var(--vscode-foreground)' }}>
            <h1 style={{ marginBottom: '24px', fontWeight: 500, fontSize: '16px', textAlign: 'center' }}>Configuration</h1>
            
            <h2 style={{ marginTop: '24px', marginBottom: '16px', fontWeight: 500, fontSize: '14px', borderBottom: '1px solid var(--vscode-widget-border)', paddingBottom: '8px' }}>Core LLM Settings</h2>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '20px' }}>
                <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', opacity: 0.9 }}>LLM Provider</label>
                    <select 
                        value={state.provider} 
                        onChange={(e) => setState({ ...state, provider: e.target.value })}
                        style={{ boxSizing: 'border-box', width: '100%', padding: '8px', background: 'var(--vscode-input-background)', color: 'var(--vscode-input-foreground)', border: '1px solid var(--vscode-input-border)', borderRadius: '4px' }}
                    >
                        <option value="openai">OpenAI</option>
                        <option value="anthropic">Anthropic</option>
                        <option value="deepseek">DeepSeek</option>
                        <option value="gemini">Gemini</option>
                        <option value="ollama">Ollama (Local)</option>
                        <option value="custom">Custom (OpenAI Compatible)</option>
                    </select>
                </div>
                <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', opacity: 0.9 }}>Model Name</label>
                    <input 
                        type="text" 
                        value={state.model} 
                        onChange={(e) => setState({ ...state, model: e.target.value })}
                        placeholder="e.g. gpt-4o, claude-3-5-sonnet-latest"
                        style={{ boxSizing: 'border-box', width: '100%', padding: '8px', background: 'var(--vscode-input-background)', color: 'var(--vscode-input-foreground)', border: '1px solid var(--vscode-input-border)', borderRadius: '4px' }}
                    />
                </div>
            </div>

            <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', opacity: 0.9 }}>API Key</label>
                <input 
                    type="password" 
                    value={apiKey} 
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Leave blank to keep existing key securely stored"
                    style={{ boxSizing: 'border-box', width: '100%', padding: '8px', background: 'var(--vscode-input-background)', color: 'var(--vscode-input-foreground)', border: '1px solid var(--vscode-input-border)', borderRadius: '4px' }}
                />
            </div>

            <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', opacity: 0.9 }}>Base URL (Optional)</label>
                <input 
                    type="text" 
                    value={state.baseURL} 
                    onChange={(e) => setState({ ...state, baseURL: e.target.value })}
                    placeholder="e.g. http://localhost:11434/v1"
                    style={{ boxSizing: 'border-box', width: '100%', padding: '8px', background: 'var(--vscode-input-background)', color: 'var(--vscode-input-foreground)', border: '1px solid var(--vscode-input-border)', borderRadius: '4px' }}
                />
            </div>

            <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', opacity: 0.9 }}>Custom Headers (JSON - Optional)</label>
                <textarea 
                    value={state.customHeaders}
                    onChange={(e) => setState({ ...state, customHeaders: e.target.value })}
                    placeholder='{"Authorization": "Bearer token"}'
                    style={{ boxSizing: 'border-box', width: '100%', padding: '8px', minHeight: '60px', background: 'var(--vscode-input-background)', color: 'var(--vscode-input-foreground)', border: '1px solid var(--vscode-input-border)', borderRadius: '4px', resize: 'vertical' }}
                />
            </div>

            <h2 style={{ marginTop: '32px', marginBottom: '16px', fontWeight: 500, fontSize: '14px', borderBottom: '1px solid var(--vscode-widget-border)', paddingBottom: '8px' }}>Execution Parameters</h2>
            
            <div style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
                <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', opacity: 0.9 }}>Temperature ({state.temperature})</label>
                    <input 
                        type="range" 
                        min="0" max="1" step="0.1"
                        value={state.temperature} 
                        onChange={(e) => setState({ ...state, temperature: parseFloat(e.target.value) })}
                        style={{ width: '100%' }}
                    />
                </div>
                <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', paddingBottom: '8px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}>
                        <input 
                            type="checkbox" 
                            checked={state.autoFix}
                            onChange={(e) => setState({ ...state, autoFix: e.target.checked })}
                        />
                        Enable Auto-Fix
                    </label>
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '20px' }}>
                <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '11px', opacity: 0.9 }}>Max Steps</label>
                    <input 
                        type="number" 
                        value={state.maxSteps} 
                        onChange={(e) => setState({ ...state, maxSteps: parseInt(e.target.value) || 50 })}
                        style={{ boxSizing: 'border-box', width: '100%', padding: '6px', background: 'var(--vscode-input-background)', color: 'var(--vscode-input-foreground)', border: '1px solid var(--vscode-input-border)', borderRadius: '4px' }}
                    />
                </div>
                <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '11px', opacity: 0.9 }}>Max Retries</label>
                    <input 
                        type="number" 
                        value={state.maxRetries} 
                        onChange={(e) => setState({ ...state, maxRetries: parseInt(e.target.value) || -1 })}
                        style={{ boxSizing: 'border-box', width: '100%', padding: '6px', background: 'var(--vscode-input-background)', color: 'var(--vscode-input-foreground)', border: '1px solid var(--vscode-input-border)', borderRadius: '4px' }}
                    />
                </div>
                <div>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '11px', opacity: 0.9 }}>Exploration Steps</label>
                    <input 
                        type="number" 
                        value={state.maxExplorationSteps} 
                        onChange={(e) => setState({ ...state, maxExplorationSteps: parseInt(e.target.value) || 5 })}
                        style={{ boxSizing: 'border-box', width: '100%', padding: '6px', background: 'var(--vscode-input-background)', color: 'var(--vscode-input-foreground)', border: '1px solid var(--vscode-input-border)', borderRadius: '4px' }}
                    />
                </div>
            </div>

            <h2 style={{ marginTop: '32px', marginBottom: '16px', fontWeight: 500, fontSize: '14px', borderBottom: '1px solid var(--vscode-widget-border)', paddingBottom: '8px' }}>Team Guidelines</h2>
            <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', opacity: 0.9 }}>Custom Instructions (One rule per line)</label>
                <textarea 
                    value={state.customInstructions}
                    onChange={(e) => setState({ ...state, customInstructions: e.target.value })}
                    placeholder="e.g. Never use Enzyme\nAlways mock DB"
                    style={{ boxSizing: 'border-box', width: '100%', padding: '8px', minHeight: '100px', background: 'var(--vscode-input-background)', color: 'var(--vscode-input-foreground)', border: '1px solid var(--vscode-input-border)', borderRadius: '4px', resize: 'vertical' }}
                />
            </div>

            <button 
                onClick={handleSave}
                disabled={isCLIActive}
                style={{ width: '100%', background: 'var(--vscode-button-background)', color: 'var(--vscode-button-foreground)', border: 'none', padding: '10px 20px', borderRadius: '4px', cursor: isCLIActive ? 'not-allowed' : 'pointer', fontWeight: 600, transition: 'background-color 0.2s', opacity: isCLIActive ? 0.5 : 1 }}
            >
                Save Settings
            </button>
        </div>
    );
}
