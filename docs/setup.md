# Setup Guide — Premiere Claude XML Round-Trip

## Overview

This tool requires Python and an Anthropic API key.  
No Premiere extension needed. No real-time connection required.

Estimated setup time: **10 minutes**

---

## Step 1 — Install Python

1. Go to https://python.org/downloads
2. Download Python **3.10 or later** (3.12 recommended)
3. **Windows:** Check ✅ **"Add Python to PATH"** during install
4. Verify:
   ```bash
   python --version
   # Should output: Python 3.12.x
   ```

---

## Step 2 — Get the Code

```bash
git clone https://github.com/YOUR_USERNAME/premiere-claude-xml-roundtrip.git
cd premiere-claude-xml-roundtrip
```

Or download the ZIP from GitHub and extract it.

---

## Step 3 — Install Python Dependencies

```bash
pip install -r requirements.txt
```

This installs the Anthropic Python SDK. That's the only dependency.

---

## Step 4 — Get Your Anthropic API Key

1. Go to https://console.anthropic.com
2. Sign in or create an account
3. Click **API Keys** → **Create Key**
4. Copy the key (starts with `sk-ant-...`)
5. Set it as an environment variable:

**Mac / Linux:**
```bash
export ANTHROPIC_API_KEY="sk-ant-your-key-here"

# To make it permanent, add to ~/.zshrc or ~/.bash_profile:
echo 'export ANTHROPIC_API_KEY="sk-ant-your-key-here"' >> ~/.zshrc
```

**Windows (Command Prompt):**
```bat
set ANTHROPIC_API_KEY=sk-ant-your-key-here
```

**Windows (PowerShell):**
```powershell
$env:ANTHROPIC_API_KEY="sk-ant-your-key-here"
```

**Windows (Permanent):**
Search → "Edit environment variables" → User Variables → New  
Name: `ANTHROPIC_API_KEY`  
Value: `sk-ant-your-key-here`

---

## Step 5 — Export XML from Premiere Pro

1. Open your project in Premiere Pro
2. Open the sequence you want to edit
3. **File > Export > Final Cut Pro XML...**
4. Choose a location and save

> ⚠️ Make sure a **sequence** is selected (not a bin). If the option is grayed out, click on your sequence in the Timeline or Project panel first.

---

## Step 6 — Run Your First Edit

```bash
# Inspect what's in your XML (no Claude call, no API cost)
python main.py --input my_sequence.xml --inspect

# Run a documentary assembly
python main.py --input my_sequence.xml --skill documentary

# Wedding highlight with custom task
python main.py --input wedding.xml --skill wedding --task "Build a 3-minute highlight. Lead with the vows."

# Photo slideshow
python main.py --input photos.xml --skill photo-slideshow

# List available skills
python main.py --list-skills
```

---

## Step 7 — Import Back Into Premiere

1. In Premiere: **File > Import** (or Ctrl/Cmd+I)
2. Navigate to your output XML file (e.g. `my_sequence_edited.xml`)
3. Select and import it
4. The edited sequence appears in your **Project panel**
5. Double-click to open in the Timeline

---

## API Cost Estimate

Each run sends your full timeline JSON to Claude claude-sonnet-4-6.

| Timeline Size | Approx. Cost |
|---|---|
| 10–30 clips | ~$0.01–0.05 |
| 30–100 clips | ~$0.05–0.20 |
| 100–300 clips | ~$0.20–0.60 |

Costs are approximate. Check https://anthropic.com/pricing for current rates.

---

## Troubleshooting

See `docs/troubleshooting.md` for common issues.
