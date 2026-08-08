const fs = require('fs');
let ext = fs.readFileSync('src/extension.ts', 'utf8');

// 1. Wrap body content in #homeView
ext = ext.replace(
    /<body>\\n\\s*<div class="header">/,
    '<body>\n            <div id="homeView">\n            <div class="header">'
);
ext = ext.replace(
    /<\/div>\\n\\s*<script>/,
    '</div>\n            </div>\n\n            <!-- PROGRESS VIEW -->\n            <div id="progressView" style="display: none;">\n                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--glass-border);">\n                    <h2 style="margin: 0; font-size: 16px; font-weight: 600;">Steps Progress</h2>\n                    <div id="stopBtn" style="cursor: pointer; color: #ff5252; background: rgba(255,82,82,0.1); border-radius: 50%; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center;" title="Cancel Run">\n                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect></svg>\n                    </div>\n                </div>\n                \n                <div style="height: 6px; background: rgba(255,255,255,0.1); border-radius: 3px; overflow: hidden; position: relative; margin-bottom: 16px;">\n                    <div id="progressBar" style="position: absolute; top: 0; left: 0; height: 100%; width: 0%; background: var(--neon-green); transition: width 0.4s cubic-bezier(0.4, 0, 0.2, 1); box-shadow: 0 0 8px var(--neon-green);"></div>\n                </div>\n\n                <ul id="stepsList" style="list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 12px;">\n                    <!-- Steps injected here -->\n                </ul>\n            </div>\n            <script>'
);

// 2. Add javascript event listener
const jsCode = `
                window.addEventListener('message', event => {
                    const message = event.data;
                    if (message.type === 'progress_start') {
                        document.getElementById('homeView').style.display = 'none';
                        document.getElementById('progressView').style.display = 'block';
                        document.getElementById('stepsList').innerHTML = '';
                        document.getElementById('progressBar').style.width = '10%';
                    } else if (message.type === 'progress_step') {
                        const li = document.createElement('li');
                        li.style = 'display: flex; align-items: center; gap: 10px; font-size: 12.5px; opacity: 0; transform: translateY(5px); animation: fadein 0.4s forwards; font-weight: 500;';
                        li.innerHTML = \`
                            <div style="color: var(--emerald); display: flex; align-items: center; background: rgba(16, 185, 129, 0.1); padding: 4px; border-radius: 50%;">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                            </div>
                            <span style="opacity: 0.9;">\${message.text}</span>
                            \${message.detail ? \`<span style="background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 4px; font-size: 10px; font-family: monospace;">\${message.detail}</span>\` : ''}
                        \`;
                        document.getElementById('stepsList').appendChild(li);
                        
                        let currWidth = parseInt(document.getElementById('progressBar').style.width) || 10;
                        document.getElementById('progressBar').style.width = Math.min(95, currWidth + 20) + '%';
                    } else if (message.type === 'progress_done' || message.type === 'progress_error') {
                        document.getElementById('progressBar').style.width = message.type === 'progress_error' ? '100%' : '100%';
                        if (message.type === 'progress_error') document.getElementById('progressBar').style.background = '#ff5252';
                        
                        setTimeout(() => {
                            document.getElementById('homeView').style.display = 'block';
                            document.getElementById('progressView').style.display = 'none';
                            document.getElementById('progressBar').style.background = 'var(--neon-green)';
                        }, message.type === 'progress_error' ? 2000 : 3500);
                    }
                });

                document.getElementById('stopBtn').addEventListener('click', () => {
                    vscode.postMessage({ type: 'stopProcess' });
                });
`;

ext = ext.replace(
    /const vscode = acquireVsCodeApi\(\);/,
    'const vscode = acquireVsCodeApi();\n' + jsCode
);

// 3. Add CSS keyframes
ext = ext.replace(
    /<\/style>/,
    '    @keyframes fadein { to { opacity: 1; transform: translateY(0); } }\n            </style>'
);

fs.writeFileSync('src/extension.ts', ext);
