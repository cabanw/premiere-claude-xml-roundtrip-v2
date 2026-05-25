# 🧠 Skill Templates — How They Work

Skills are **JSON configuration files** that tell Claude how to think and behave  
when editing your footage. They are **fully customizable by the end user**.

You do not need to know how to code. Just edit the JSON file like filling out a form.

---

## What a Skill Controls

| Section | What It Does |
|---|---|
| `name` | Skill identifier |
| `description` | What this skill is designed for |
| `style` | High-level editorial style description |
| `pacing` | Rules about cut rhythm, clip duration, breathing room |
| `transitions` | Preferred transition types and rules |
| `audio` | Audio mixing preferences and rules |
| `naming` | How Claude should name things (markers, clips, exports) |
| `workflow` | Order of operations — how Claude approaches an edit |
| `avoid` | Things Claude should never do in this style |
| `prompts` | Custom instructions Claude follows automatically with this skill |

---

## How to Load a Skill

### In Claude Desktop, just say:
> `"Load the documentary skill and read my timeline"`

### Or ask Claude to use a specific style:
> `"Use the wedding skill. Assemble a 3-minute highlight from the clips on V1."`

---

## How to Customize a Skill

1. Open any `.json` file in this folder in a text editor (Notepad, VS Code, TextEdit)
2. Edit the values to match your preferences
3. Save the file
4. Reload it in Claude

### Example — Changing pacing for documentary:

```json
"pacing": {
  "preferredClipDurationSeconds": 8,     ← Change this number
  "maxClipDurationSeconds": 45,          ← Maximum before a cut feels too long
  "minimumClipDurationSeconds": 2,       ← Minimum before it feels too fast
  "breathingRoom": true,                 ← Allow pauses / silence
  "preferLongTakes": true               ← Favor contemplative cuts
}
```

---

## How to Create a New Skill

1. Copy `custom-template.json`
2. Rename it to something descriptive: `corporate.json`, `travel.json`, etc.
3. Fill in each section
4. Tell Claude: `"Load my corporate skill and start editing"`

---

## Tips

- Be specific in `prompts.systemInstructions` — the more detail, the better Claude performs
- Use `avoid` to enforce your non-negotiables (e.g., no jump cuts, no black gaps)
- The `workflow` section controls Claude's *order of operations* — adjust it to match how you actually work
- You can have multiple custom skills for different clients or project types
