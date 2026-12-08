#!/bin/bash
# Builds Open Page for Linux (.AppImage and .deb) into ./dist
cd "$(dirname "$0")" && npm install && npm run dist:linux
