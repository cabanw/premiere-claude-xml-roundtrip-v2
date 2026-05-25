#!/bin/bash
set -e
echo "Installing Premiere Claude XML Round-Trip (Node.js v2)..."
node --version || { echo "Node.js not found. Install from https://nodejs.org"; exit 1; }
npm install
echo "Done! Set ANTHROPIC_API_KEY and run: node main.js --help"
