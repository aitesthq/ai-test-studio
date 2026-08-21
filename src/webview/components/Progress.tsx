import React, { useEffect, useState, useRef } from 'react';
import { vscode } from '../utils/vscode';
import { TypewriterText, resetTypingQueue } from './TypewriterText';
import { PROGRESS_STYLES } from '../styles';

export interface LogMessage {
    text?: string;
    message?: string;
    action?: string;
    file?: string;
    noAnimation?: boolean;
    step?: string;
    detail?: string;
    reasoning?: string;
    status?: string;
}

export default function Progress() {
    const [status, setStatus] = useState<'none' | 'running' | 'done' | 'error'>('none');
    const [logs, setLogs] = useState<LogMessage[]>([]);
    const [startedIndices, setStartedIndices] = useState<Set<number>>(new Set());
    const [openStates, setOpenStates] = useState<Record<number, boolean>>({});
    const listRef = useRef<HTMLUListElement>(null);

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data;
            if (message.type === 'progress_start') {
                resetTypingQueue();
                setStatus('running');
                setLogs([]);
                setStartedIndices(new Set());
                setOpenStates({});
            } else if (message.type === 'progress_step') {
                setLogs(prev => [...prev, message]);
            } else if (message.type === 'progress_detail') {
                setLogs(prev => {
                    if (prev.length === 0) return prev;
                    const newLogs = [...prev];
                    const lastLog = { ...newLogs[newLogs.length - 1] };
                    lastLog.reasoning = (lastLog.reasoning ? lastLog.reasoning + '\n' : '') + message.text;
                    newLogs[newLogs.length - 1] = lastLog;
                    return newLogs;
                });
            } else if (message.type === 'progress_done') {
                setStatus('done');
            } else if (message.type === 'progress_error') {
                setStatus('error');
            }
        };

        window.addEventListener('message', handleMessage);
        
        // Notify backend we are ready to receive state
        vscode.postMessage({ type: 'ready' });
        
        return () => window.removeEventListener('message', handleMessage);
    }, []);

    // Auto-scroll to bottom using MutationObserver to handle typewriter text expansion
    useEffect(() => {
        const list = listRef.current;
        if (!list) return;

        const observer = new MutationObserver(() => {
            if (list) list.scrollTop = list.scrollHeight;
            window.scrollTo(0, document.body.scrollHeight);
        });

        observer.observe(list, {
            childList: true,
            subtree: true,
            characterData: true
        });

        // Initial scroll
        if (list) list.scrollTop = list.scrollHeight;
        window.scrollTo(0, document.body.scrollHeight);

        return () => observer.disconnect();
    }, [logs.length > 0]);

    return (
        <div className="progress-container">
            <style>{PROGRESS_STYLES}</style>
            
            {status === 'none' && (
                <div className="empty-state">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '16px' }}>
                        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
                    </svg>
                    <h3 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 500 }}>No Active Tasks</h3>
                    <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.5 }}>Trigger an AI generation or fix task from the Left Sidebar to monitor agentic progress.</p>
                </div>
            )}
            
            {status !== 'none' && (
                <>
                    <div className="status-card">
                        <h3>Autonomous AI Task Active</h3>
                        
                        <div className="progress-bar-container">
                            <div className="progress-bar" style={{ 
                                width: status === 'done' || status === 'error' ? '100%' : '10%',
                                background: status === 'done' ? 'var(--neon-green)' : (status === 'error' ? 'var(--vscode-errorForeground)' : 'var(--vscode-progressBar-background)')
                            }}></div>
                        </div>
                        
                        <div className="status-text">
                            {status === 'running' && <span className="spinner"></span>}
                            <span>
                                {status === 'running' ? 'Agentic execution in progress...' : 
                                 status === 'done' ? 'Task completed successfully' : 'Task failed'}
                            </span>
                        </div>
                    </div>

                    {logs.length > 0 && (
                        <ul className="log-list" ref={listRef}>
                            {logs.map((log, i) => {
                                const icon = log.status === 'done' ? '✓' : (log.status === 'error' ? '✖' : '▶');
                                const iconColor = log.status === 'done' ? 'var(--neon-green)' : (log.status === 'error' ? 'var(--vscode-errorForeground)' : 'var(--vscode-progressBar-background)');
                                
                                return (
                                    <li key={i} className="log-item" style={{ 
                                        display: startedIndices.has(i) ? 'flex' : 'none',
                                        animation: log.noAnimation ? 'none' : 'fadein 0.4s forwards' 
                                    }}>
                                        <div style={{ color: iconColor, opacity: 0.6, marginTop: '2px', display: 'flex', alignItems: 'center' }}>
                                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                                        </div>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--vscode-foreground)', opacity: 0.9 }}>
                                                    <TypewriterText 
                                                        text={log.text || log.step || log.message || ''} 
                                                        noAnimation={log.noAnimation} 
                                                        speed={1} 
                                                        onStart={() => {
                                                            setStartedIndices(prev => {
                                                                const next = new Set(prev);
                                                                next.add(i);
                                                                return next;
                                                            });
                                                            setOpenStates(prev => {
                                                                const next = { ...prev };
                                                                for (let j = 0; j < i; j++) {
                                                                    next[j] = false;
                                                                }
                                                                next[i] = true;
                                                                return next;
                                                            });
                                                        }}
                                                    />
                                                </div>
                                                {log.detail && (
                                                    <span style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontFamily: 'monospace' }}>
                                                        {log.detail}
                                                    </span>
                                                )}
                                            </div>
                                            {log.reasoning && (
                                                <details 
                                                    open={openStates[i] ?? true} 
                                                    onToggle={(e) => {
                                                        const isOpen = (e.target as HTMLDetailsElement).open;
                                                        setOpenStates(prev => ({ ...prev, [i]: isOpen }));
                                                    }}
                                                    style={{ marginTop: '4px' }}
                                                >
                                                    <summary style={{ fontSize: '10.5px', opacity: 0.7, cursor: 'pointer', userSelect: 'none', padding: '2px 0', outline: 'none', fontWeight: 500 }}>
                                                        AI Reasoning & Actions
                                                    </summary>
                                                    <div className="thought-block">
                                                        <TypewriterText text={log.reasoning} noAnimation={log.noAnimation} speed={3} />
                                                    </div>
                                                </details>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}

                    {status === 'running' && (
                        <button 
                            className="btn btn-danger"
                            style={{ marginTop: 'auto' }}
                            onClick={() => vscode.postMessage({ type: 'stopProcess' })}
                        >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect></svg>
                            Stop Process
                        </button>
                    )}
                </>
            )}
            
            <div className="footer">
                Autonomous Intelligence built for QA
            </div>
        </div>
    );
}
