import React from 'react';
import { createRoot } from 'react-dom/client';
import Settings from './components/Settings';
import SidebarApp from './components/SidebarApp';
import Progress from './components/Progress';

const rootElement = document.getElementById('root');
if (rootElement) {
    const view = rootElement.getAttribute('data-view');
    const root = createRoot(rootElement);

    if (view === 'settings') {
        root.render(<Settings />);
    } else if (view === 'sidebar') {
        root.render(<SidebarApp />);
    } else if (view === 'progress') {
        root.render(<Progress />);
    } else {
        root.render(<div>Unknown view</div>);
    }
}
