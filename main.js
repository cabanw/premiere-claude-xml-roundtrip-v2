#!/usr/bin/env node
/**
 * main.js
 * ────────
 * Premiere Claude XML Round-Trip — Node.js Edition
 * No Python required. Just Node.js + your Anthropic API key.
 *
 * Usage:
 *   node main.js --input my_sequence.xml --skill documentary
 *   node main.js --input my_sequence.xml --skill wedding --task "Build a 3-min highlight"
 *   node main.js --input photos.xml --skill photo-slideshow
 *   node main.js --input my_sequence.xml --inspect
 *   node main.js --list-skills
 *   node main.js --help
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import minimist from "minimist";

import { parseXML }      from "./core/xmlParser.js";
import { writeXML }      from "./core/xmlWriter.js";
import { editSequence }  from "./core/claudeEditor.js";

const __dirname   = path.dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR  = path.join(__dirname, "skills");

// ─────────────────────────────────────────────
// ARGUMENT PARSING
// ─────────────────────────────────────────────

const args = minimist(process.argv.slice(2), {
  string:  ["input", "output", "skill", "task", "skills-dir"],
  boolean: ["inspect", "list-skills", "quiet", "help"],
  alias:   { i: "input", o: "output", s: "skill", t: "task", q: "quiet", h: "help" },
  default: { "skills-dir": SKILLS_DIR },
});

if (args.help) {
  printHelp();
  process.exit(0);
}

// ─────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────

async function main() {
  const verbose    = !args.quiet;
  const skillsDir  = args["skills-dir"];

  // ── List skills ──────────────────────────
  if (args["list-skills"]) {
    listSkills(skillsDir);
    return;
  }

  // ── Require --input for all other commands
  if (!args.input) {
    printHelp();
    process.exit(1);
  }

  if (!fs.existsSync(args.input)) {
    console.error(`❌ Input file not found: ${args.input}`);
    process.exit(1);
  }

  // ── Parse XML ─────────────────────────────
  if (verbose) {
    console.log(`\n🎬 Premiere Claude XML Round-Trip (Node.js)`);
    console.log(`   Input: ${args.input}`);
  }

  let sequence;
  try {
    sequence = parseXML(args.input);
  } catch (e) {
    console.error(`\n❌ Failed to parse XML:\n   ${e.message}`);
    process.exit(1);
  }

  if (verbose) {
    console.log(`\n📋 Timeline parsed successfully:`);
    console.log(sequence.summary().split("\n").map(l => "   " + l).join("\n"));
  }

  // ── Inspect mode ─────────────────────────
  if (args.inspect) {
    printInspect(sequence);
    return;
  }

  // ── Require API key for editing ───────────
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error(`\n❌ ANTHROPIC_API_KEY is not set.`);
    console.error(`   Windows : set ANTHROPIC_API_KEY=sk-ant-...`);
    console.error(`   Mac/Linux: export ANTHROPIC_API_KEY=sk-ant-...`);
    process.exit(1);
  }

  // ── Load skill ────────────────────────────
  let skill = null;
  if (args.skill) {
    skill = loadSkill(args.skill, skillsDir);
    if (verbose) {
      console.log(`\n🧠 Skill loaded: ${skill.name}`);
      console.log(`   ${(skill.description ?? "").slice(0, 80)}`);
    }
  }

  // ── Determine task ────────────────────────
  const task = args.task
    || skill?.prompts?.assemblyPrompt
    || "Analyze this timeline and build a rough assembly. Add markers for major sections. Optimize pacing.";

  if (verbose) console.log(`\n📝 Task: ${task}`);

  // ── Run Claude ───────────────────────────
  let modified;
  try {
    modified = await editSequence(sequence, task, skill, verbose);
  } catch (e) {
    console.error(`\n❌ Claude edit failed:\n   ${e.message}`);
    process.exit(1);
  }

  // ── Write output XML ─────────────────────
  const inputPath  = path.resolve(args.input);
  const outputPath = args.output
    ? path.resolve(args.output)
    : path.join(path.dirname(inputPath), `${path.basename(inputPath, ".xml")}_edited.xml`);

  try {
    writeXML(modified, outputPath);
  } catch (e) {
    console.error(`\n❌ Failed to write output XML:\n   ${e.message}`);
    process.exit(1);
  }

  if (verbose) {
    console.log(`\n✅ Output saved: ${outputPath}`);
    console.log(`\n📌 NEXT STEPS IN PREMIERE PRO:`);
    console.log(`   1. File > Import`);
    console.log(`   2. Select: ${path.basename(outputPath)}`);
    console.log(`   3. The new sequence appears in your Project panel`);
    console.log(`   4. Double-click to open in the Timeline\n`);
  }
}

// ─────────────────────────────────────────────
// SKILL LOADER
// ─────────────────────────────────────────────

function loadSkill(skillName, skillsDir) {
  const skillPath = path.join(skillsDir, `${skillName}.json`);
  if (!fs.existsSync(skillPath)) {
    console.error(`❌ Skill not found: ${skillName}`);
    console.error(`   Expected at: ${skillPath}`);
    console.error(`   Run --list-skills to see available skills.`);
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(skillPath, "utf-8"));
}

function listSkills(skillsDir) {
  console.log(`\n📁 Available skills in ${skillsDir}:\n`);
  fs.readdirSync(skillsDir)
    .filter(f => f.endsWith(".json") && !f.startsWith("_"))
    .sort()
    .forEach(file => {
      try {
        const skill = JSON.parse(fs.readFileSync(path.join(skillsDir, file), "utf-8"));
        const name  = (skill.name ?? path.basename(file, ".json")).padEnd(22);
        const desc  = (skill.description ?? "").slice(0, 65);
        console.log(`  ${name} ${desc}`);
      } catch {
        console.log(`  ${file}`);
      }
    });
  console.log();
}

// ─────────────────────────────────────────────
// INSPECT PRINTER
// ─────────────────────────────────────────────

function printInspect(sequence) {
  console.log(`\n${"=".repeat(60)}`);
  console.log("  FULL TIMELINE CONTENTS");
  console.log(`${"=".repeat(60)}`);

  sequence.videoTracks.forEach((track, idx) => {
    console.log(`\n  Video Track ${idx + 1} (${track.clipCount} clips):`);
    track.clips.forEach(clip => {
      console.log(`    [${clip.clipId}] ${clip.name}`);
      console.log(`      Timeline : ${clip.startTime.toFixed(2)}s → ${clip.endTime.toFixed(2)}s (${clip.duration.toFixed(2)}s)`);
      console.log(`      Source   : ${clip.inPoint.toFixed(2)}s → ${clip.outPoint.toFixed(2)}s`);
      if (clip.mediaName)  console.log(`      File     : ${clip.mediaName}`);
      if (clip.colorLabel) console.log(`      Label    : ${clip.colorLabel}`);
      if (clip.isImage)    console.log(`      Type     : Still Image`);
    });
  });

  sequence.audioTracks.forEach((track, idx) => {
    console.log(`\n  Audio Track ${idx + 1} (${track.clipCount} clips):`);
    track.clips.forEach(clip => {
      console.log(`    [${clip.clipId}] ${clip.name} (${clip.duration.toFixed(2)}s)`);
    });
  });

  if (sequence.markers.length) {
    console.log(`\n  Markers (${sequence.markers.length}):`);
    sequence.markers.forEach(m => {
      console.log(`    [${m.color}] ${m.name} @ ${m.time.toFixed(2)}s`);
    });
  }

  console.log();
}

// ─────────────────────────────────────────────
// HELP
// ─────────────────────────────────────────────

function printHelp() {
  console.log(`
🎬 Premiere Claude XML Round-Trip — Node.js Edition

USAGE:
  node main.js [options]

OPTIONS:
  -i, --input   <file>    XML file exported from Premiere Pro  (required)
  -o, --output  <file>    Output XML path (default: input_edited.xml)
  -s, --skill   <name>    Editing skill to apply
  -t, --task    <text>    Editorial task for Claude
  -q, --quiet             Suppress verbose output
      --inspect           Show timeline contents, no Claude call
      --list-skills       List all available skills
      --skills-dir <dir>  Custom skills directory
  -h, --help              Show this help

EXAMPLES:
  node main.js --input seq.xml --skill documentary
  node main.js --input seq.xml --skill wedding --task "Build a 3-min highlight"
  node main.js --input photos.xml --skill photo-slideshow
  node main.js --input seq.xml --inspect
  node main.js --list-skills

AVAILABLE SKILLS:
  documentary    wedding    music-video
  social-media   narrative  photo-slideshow

WORKFLOW:
  1. Premiere Pro: File > Export > Final Cut Pro XML
  2. node main.js --input your_sequence.xml --skill documentary
  3. Premiere Pro: File > Import → select the _edited.xml output
  4. Double-click the new sequence in your Project panel
`);
}

// ─────────────────────────────────────────────
// RUN
// ─────────────────────────────────────────────

main().catch(e => {
  console.error("\n❌ Unexpected error:", e.message);
  process.exit(1);
});
