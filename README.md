# 🎬 Premiere Claude XML Round-Trip — Node.js Edition (v2)

> **No Python required.** Same power as v1, runs entirely on Node.js.

---

## How It Works

```
Premiere Pro
    ↓  File > Export > Final Cut Pro XML
  sequence.xml
    ↓  node main.js --input sequence.xml --skill documentary
  Claude AI reads all clips, durations, names, structure
    ↓  Makes editorial decisions (reorder, trim, assemble, cut)
  sequence_edited.xml
    ↓  File > Import back into Premiere
Premiere Pro  ← your new AI-built assembly
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js v18+ (already installed if you used Approach 1)
- An Anthropic API key — [Get one](https://console.anthropic.com)

### Install

```cmd
git clone https://github.com/YOUR_USERNAME/premiere-claude-xml-roundtrip.git
cd premiere-claude-xml-roundtrip
npm install
```

### Set Your API Key

**Windows:**
```cmd
set ANTHROPIC_API_KEY=sk-ant-your-key-here
```

**Mac / Linux:**
```bash
export ANTHROPIC_API_KEY="sk-ant-your-key-here"
```

### Export XML from Premiere

1. Open your sequence in Premiere Pro
2. **File > Export > Final Cut Pro XML...**
3. Save the file

### Run

```cmd
node main.js --input my_sequence.xml --skill documentary
```

### Import Back Into Premiere

1. **File > Import**
2. Select `my_sequence_edited.xml`
3. Double-click the new sequence in your Project panel

---

## All Commands

```cmd
# Inspect your XML without calling Claude (free, no API key needed)
node main.js --input seq.xml --inspect

# Documentary rough assembly
node main.js --input seq.xml --skill documentary

# Wedding highlight with custom task
node main.js --input wedding.xml --skill wedding --task "Build a 3-minute highlight. Lead with the vows."

# Photo slideshow
node main.js --input photos.xml --skill photo-slideshow

# Music video
node main.js --input mv.xml --skill music-video --task "Beat-sync assembly. Mark verse/chorus/bridge."

# Specific output path
node main.js --input seq.xml --skill narrative --output v1_assembly.xml

# List all available skills
node main.js --list-skills

# Quiet mode (no verbose output)
node main.js --input seq.xml --skill documentary --quiet
```

---

## 🧠 Skill Templates

Skills define how Claude thinks and edits. Located in `/skills/`.

| Skill | Best For |
|---|---|
| `documentary` | Interviews, long-form non-fiction |
| `wedding` | Events, emotionally-driven |
| `music-video` | Beat-synced, high-energy |
| `social-media` | Reels, TikTok, Shorts |
| `narrative` | Short film, branded content |
| `photo-slideshow` | Still images, gallery videos |
| `custom-template` | Build your own |

To create your own skill: copy `skills/custom-template.json`, rename it, fill in each section.

---

## 💰 API Cost Estimate

| Timeline Size | Approx. Cost Per Run |
|---|---|
| 10–30 clips | ~$0.01–0.05 |
| 30–100 clips | ~$0.05–0.20 |
| 100–300 clips | ~$0.20–0.60 |

Check current pricing at [anthropic.com/pricing](https://anthropic.com/pricing).

---

## 📄 License

MIT — free for personal and commercial use.
