# Troubleshooting — XML Round-Trip

---

### ❌ "No module named anthropic"

```bash
pip install -r requirements.txt
```

If that fails on Windows:
```bat
python -m pip install -r requirements.txt
```

---

### ❌ "ANTHROPIC_API_KEY not set"

Set it before running:

**Mac/Linux:**
```bash
export ANTHROPIC_API_KEY="sk-ant-..."
python main.py --input ...
```

**Windows:**
```bat
set ANTHROPIC_API_KEY=sk-ant-...
python main.py --input ...
```

---

### ❌ "No <sequence> element found in XML"

Cause: You exported the wrong thing, or the XML is from a bin, not a sequence.

Fix:
1. In Premiere, click your sequence in the **Timeline panel** (not Project panel)
2. Go to **File > Export > Final Cut Pro XML**
3. Make sure the dialog shows your sequence name, not a bin name

---

### ❌ "Unrecognized XML format"

Cause: The file is not a Premiere/FCP XML. It might be an AAF, OMF, or other format.

Fix: Only use **File > Export > Final Cut Pro XML** from Premiere Pro.  
Do not use File > Export > Media or any other export option.

---

### ❌ Claude returns no operations / empty JSON block

Cause: Claude analyzed the timeline but decided no edits were needed, or the task was unclear.

Fix: Be more specific in your `--task` argument:
```bash
# Too vague:
python main.py --input seq.xml --task "edit this"

# Better:
python main.py --input seq.xml --task "Build a rough assembly. Reorder clips chronologically. Add markers for each scene change. Remove any clip shorter than 2 seconds."
```

---

### ❌ Imported XML causes Premiere to show "Media Offline"

Cause: The media paths in the XML don't match where the files are on your machine.

Fix:
1. Import the XML into Premiere
2. Premiere will show the Link Media dialog
3. Click **Locate** and find one file — Premiere will often auto-locate the rest
4. Or move all your media to the same folder before exporting XML

---

### ❌ Python version error

This tool requires Python 3.10+.

```bash
python --version   # Check version
```

If below 3.10, download the latest from https://python.org

---

### ❌ "pip is not recognized" on Windows

Fix:
```bat
python -m pip install -r requirements.txt
```

Or reinstall Python with "Add to PATH" checked.

---

### Getting More Help

Open an issue on GitHub with:
- Your OS and Python version (`python --version`)
- The error message
- The first 50 lines of your XML file
