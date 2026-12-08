#!/bin/bash
# Double-click on a Mac (or run in Terminal) to build Open Page .dmg installers.
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Node.js is required: https://nodejs.org"; read -p "Press Enter"; exit 1; }
npm install && npm run dist:mac && open dist
