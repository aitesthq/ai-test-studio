import React, { useState, useEffect } from 'react';
import Sidebar from './Sidebar';
import Settings from './Settings';

export default function SidebarApp() {
    const [activeTab, setActiveTab] = useState<'home' | 'settings'>('home');

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const message = event.data;
            if (message.type === 'openTab') {
                setActiveTab(message.tab);
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, []);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100%' }}>
            <div style={{ flex: 1, overflowY: 'auto' }}>
                {activeTab === 'home' ? <Sidebar /> : <Settings />}
            </div>
        </div>
    );
}
