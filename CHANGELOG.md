# Changelog

All notable changes to this project will be documented in this file.

## [1.0.3] - 2026-08-10

### 🚀 Features & Polish
- **Native Title Bar Navigation**: Replaced the custom HTML navbar with native VS Code title bar icons (Home / Settings) for a true, seamless editor experience.
- **Expanded Settings UI**: Fully fleshed out the Configuration view to support all CLI engine parameters directly from the UI, including:
  - Custom Base URLs and Custom Headers (Perfect for Ollama, Salad Cloud, and proxies).
  - Temperature control via an intuitive slider.
  - Granular control over Execution Parameters (`maxSteps`, `maxRetries`, `maxExplorationSteps`).
- **Responsive Layout Architecture**: Rewrote the CSS grid system for the Settings page to perfectly stack into a sleek, single-column vertical layout that fits elegantly within narrow sidebars.

### 🐛 Bug Fixes
- **CLI Synchronization**: Fixed a critical bug where multi-line "Custom Instructions" were being serialized with literal `\n` characters, ensuring your team guidelines are correctly passed to the Agentic engine.
- **Marketplace Web Rendering**: Fixed a bug where both Light and Dark mode logos would render simultaneously on the VS Code Marketplace webpage. The extension now uses a unified light-mode logo for universal web compatibility.
- **Dynamic Badges**: Replaced static Shields.io badges with live, dynamic `vsmarketplacebadges.dev` endpoints to accurately track real-time installs and ratings.

## [1.0.0] - 2026-08-09

### 🎉 Initial Release
- **Agentic Testing Sidebar**: Introduced the interactive UI for the AI Test Studio engine.
- **Inline Preview Diffs**: Implemented human-in-the-loop preview diffs for safely reviewing generated tests.
- **Live Progress Streaming**: Added real-time typewriter logs to watch the AI's autonomous reasoning.
