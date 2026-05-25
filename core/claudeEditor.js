/**
 * claudeEditor.js
 * ────────────────
 * The AI brain of the XML Round-Trip workflow.
 *
 * Sends the full timeline to Claude claude-sonnet-4-6, receives structured
 * edit operations as JSON, and applies them to produce a new Sequence.
 *
 * Edit operations Claude can return:
 *   reorder_clips    — Reorder clips on a track by clip_id list
 *   set_clip_times   — Move / trim a clip to new timeline positions
 *   remove_clip      — Remove a clip from the timeline
 *   add_marker       — Add a named marker at a time
 *   set_sequence_name — Rename the output sequence
 *   set_clip_label   — Change a clip's color label
 *   add_gap          — Shift clips to create a gap / black at a position
 */

import Anthropic from "@anthropic-ai/sdk";
import { Clip, Marker, Sequence, Track } from "./timelineModel.js";
import { structuredClone as cloneDeep } from "node:v8";   // deep clone

const MODEL      = "claude-sonnet-4-6";
const MAX_TOKENS = 8096;

// ─────────────────────────────────────────────
// PUBLIC ENTRY POINT
// ─────────────────────────────────────────────

/**
 * Send a sequence to Claude for editorial analysis and return a modified sequence.
 * @param {Sequence} sequence   - Parsed sequence from xmlParser
 * @param {string}   task       - What Claude should do
 * @param {object}   [skill]    - Skill JSON loaded from /skills/
 * @param {boolean}  [verbose]  - Print progress
 * @returns {Promise<Sequence>} - Modified sequence
 */
export async function editSequence(sequence, task, skill = null, verbose = true) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY environment variable is not set.\n" +
      "Windows: set ANTHROPIC_API_KEY=sk-ant-...\n" +
      "Mac/Linux: export ANTHROPIC_API_KEY=sk-ant-..."
    );
  }

  const client = new Anthropic({ apiKey });

  if (verbose) {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`  Sending to Claude: ${sequence.name}`);
    console.log(`  Task: ${task}`);
    if (skill) console.log(`  Skill: ${skill.name}`);
    console.log(`${"=".repeat(60)}\n`);
    console.log("  Waiting for Claude's editorial analysis...\n");
  }

  const systemPrompt = buildSystemPrompt(skill);
  const userMessage  = buildUserMessage(sequence, task);

  const response = await client.messages.create({
    model:      MODEL,
    max_tokens: MAX_TOKENS,
    system:     systemPrompt,
    messages:   [{ role: "user", content: userMessage }],
  });

  const responseText = response.content[0].text;

  if (verbose) {
    console.log(`${"─".repeat(60)}`);
    console.log(responseText.slice(0, 2500));
    if (responseText.length > 2500) {
      console.log(`  ... [${responseText.length - 2500} more characters]`);
    }
    console.log(`${"─".repeat(60)}\n`);
  }

  const operations = extractOperations(responseText);

  if (verbose) console.log(`  Extracted ${operations.length} edit operations.`);

  const modified = applyOperations(sequence, operations, verbose);

  if (verbose) {
    console.log(`\n  ✅ Edit complete.`);
    console.log(`     Original : ${sequence.totalClips} clips, ${sequence.duration.toFixed(1)}s`);
    console.log(`     Modified : ${modified.totalClips} clips, ${modified.duration.toFixed(1)}s`);
    console.log(`     Markers  : ${modified.markers.length} (was ${sequence.markers.length})`);
  }

  return modified;
}

// ─────────────────────────────────────────────
// PROMPT BUILDERS
// ─────────────────────────────────────────────

function buildSystemPrompt(skill) {
  const base = `You are an expert video editor AI assistant working with Adobe Premiere Pro timelines.

You receive a full timeline as a JSON object and a task from the editor.
Analyze the timeline and return a precise list of edit operations.

CRITICAL RULES:
1. Analyze the FULL timeline before deciding anything
2. Return edit operations as a JSON array inside a \`\`\`json code block
3. Every operation must reference exact clip_ids from the provided timeline
4. NEVER invent clip_ids — only use ones that exist in the data
5. Explain your editorial reasoning BEFORE the JSON block
6. Summarize what you did AFTER the JSON block

AVAILABLE OPERATIONS:

reorder_clips — Change clip order on a track (recalculates start times automatically):
  {"op":"reorder_clips","track_type":"video","track_index":0,"clip_ids":["id1","id2","id3"]}

set_clip_times — Move or trim a clip:
  {"op":"set_clip_times","clip_id":"clip_0_0","start_time":0.0,"end_time":5.5,"in_point":2.0,"out_point":7.5}

remove_clip — Remove a clip from the timeline:
  {"op":"remove_clip","clip_id":"clip_0_2"}

add_marker — Add a named marker:
  {"op":"add_marker","name":"ACT 1","time":0.0,"color":"Blue","comment":"Opening sequence"}

set_sequence_name — Rename the output sequence:
  {"op":"set_sequence_name","name":"Documentary_Assembly_v1"}

set_clip_label — Change a clip's color label:
  {"op":"set_clip_label","clip_id":"clip_0_0","color":"Red"}

add_gap — Insert black/silence gap (shifts all clips after the point):
  {"op":"add_gap","track_type":"video","track_index":0,"start_time":10.0,"duration":2.0}

MARKER COLORS: Red, Orange, Yellow, Green, Cyan, Blue, Purple, Pink

RESPONSE FORMAT:
1. Editorial analysis (what you see, what you plan to do and why)
2. \`\`\`json [operations array] \`\`\`
3. Summary of what was done`;

  if (!skill) return base;

  const skillSection = `

EDITING SKILL LOADED: ${skill.name}
Description: ${skill.description ?? ""}
Philosophy: ${skill.style?.philosophy ?? ""}

PACING RULES:
${JSON.stringify(skill.pacing ?? {}, null, 2)}

TRANSITION RULES:
${JSON.stringify(skill.transitions ?? {}, null, 2)}

AVOID:
${JSON.stringify(skill.avoid ?? [], null, 2)}

WORKFLOW STEPS:
${JSON.stringify(skill.workflow?.steps ?? [], null, 2)}

SKILL INSTRUCTIONS:
${skill.prompts?.systemInstructions ?? ""}

Apply all skill rules to every editorial decision.`;

  return base + skillSection;
}

function buildUserMessage(sequence, task) {
  const allClips = sequence.allVideoClips.map(c => ({
    clip_id:          c.clipId,
    name:             c.name,
    duration:         `${c.duration.toFixed(2)}s`,
    timeline_position:`${c.startTime.toFixed(2)}s → ${c.endTime.toFixed(2)}s`,
    source_in_out:    `${c.inPoint.toFixed(2)}s → ${c.outPoint.toFixed(2)}s`,
    track:            `V${c.trackIndex + 1}`,
    is_image:         c.isImage,
    color_label:      c.colorLabel,
    scene:            c.scene,
    take:             c.take,
    comment:          c.comment,
  }));

  return `TASK: ${task}

SEQUENCE OVERVIEW:
- Name      : ${sequence.name}
- Duration  : ${sequence.duration.toFixed(1)}s (${(sequence.duration / 60).toFixed(1)} min)
- Framerate : ${sequence.framerate} fps
- Resolution: ${sequence.width}x${sequence.height}
- V Tracks  : ${sequence.videoTracks.length}
- A Tracks  : ${sequence.audioTracks.length}
- Total clips: ${sequence.totalClips}
- Markers   : ${sequence.markers.length}

VIDEO CLIP INVENTORY:
${JSON.stringify(allClips, null, 2)}

AUDIO TRACK SUMMARY:
${JSON.stringify(sequence.audioTracks.map(t => t.toDict()), null, 2)}

EXISTING MARKERS:
${JSON.stringify(sequence.markers.map(m => m.toDict()), null, 2)}

FULL TIMELINE DATA:
${JSON.stringify(sequence.toDict(), null, 2)}

Please analyze this timeline and perform the requested task.
Return edit operations as a JSON array in a \`\`\`json code block.
Only use clip_ids that appear in the data above.`;
}

// ─────────────────────────────────────────────
// OPERATION EXTRACTOR
// ─────────────────────────────────────────────

function extractOperations(responseText) {
  const match = responseText.match(/```json\s*([\s\S]*?)\s*```/i);
  if (!match) {
    console.warn("  ⚠️  No JSON operations block found in Claude's response. No edits applied.");
    return [];
  }
  try {
    const ops = JSON.parse(match[1].trim());
    if (!Array.isArray(ops)) {
      console.warn("  ⚠️  Expected JSON array, got:", typeof ops);
      return [];
    }
    return ops;
  } catch (e) {
    console.warn("  ⚠️  Failed to parse JSON operations:", e.message);
    return [];
  }
}

// ─────────────────────────────────────────────
// OPERATION APPLIER
// ─────────────────────────────────────────────

function applyOperations(sequence, operations, verbose) {
  // Deep clone so original is never mutated
  const modified = deepCloneSequence(sequence);
  const clipMap  = buildClipMap(modified);

  operations.forEach((op, i) => {
    if (verbose) console.log(`  [${i + 1}/${operations.length}] ${op.op}`);
    try {
      switch (op.op) {
        case "reorder_clips":     applyReorder(modified, op);              break;
        case "set_clip_times":    applySetTimes(modified, op, clipMap);    break;
        case "remove_clip":       applyRemoveClip(modified, op, clipMap);  break;
        case "add_marker":        applyAddMarker(modified, op);            break;
        case "set_sequence_name": modified.name = op.name ?? modified.name; break;
        case "set_clip_label":    applySetLabel(modified, op, clipMap);    break;
        case "add_gap":           applyAddGap(modified, op);               break;
        default: if (verbose) console.warn(`     ⚠️  Unknown op: ${op.op}`);
      }
    } catch (e) {
      if (verbose) console.error(`     ❌ Error in ${op.op}: ${e.message}`);
    }
  });

  // Recalculate sequence duration
  const allEnds = [
    ...modified.allVideoClips,
    ...modified.allAudioClips,
  ].map(c => c.endTime);
  if (allEnds.length) modified.duration = Math.max(...allEnds);

  return modified;
}

function buildClipMap(sequence) {
  const map = new Map();
  for (const [tType, tracks] of [["video", sequence.videoTracks], ["audio", sequence.audioTracks]]) {
    tracks.forEach((track, tIdx) => {
      track.clips.forEach((clip, cIdx) => {
        map.set(clip.clipId, { trackType: tType, trackIndex: tIdx, clipIndex: cIdx });
      });
    });
  }
  return map;
}

function applyReorder(sequence, op) {
  const tracks = op.track_type === "video" ? sequence.videoTracks : sequence.audioTracks;
  const track  = tracks[op.track_index ?? 0];
  if (!track) return;

  const byId = new Map(track.clips.map(c => [c.clipId, c]));
  let cursor  = 0;
  track.clips = (op.clip_ids ?? [])
    .filter(id => byId.has(id))
    .map(id => {
      const clip = Object.assign(Object.create(Object.getPrototypeOf(byId.get(id))), byId.get(id));
      const dur  = clip.duration;
      clip.startTime = cursor;
      clip.endTime   = cursor + dur;
      cursor += dur;
      return clip;
    });
}

function applySetTimes(sequence, op, clipMap) {
  const loc = clipMap.get(op.clip_id);
  if (!loc) return;
  const clip = getClip(sequence, loc);
  if (!clip) return;
  if (op.start_time !== undefined) clip.startTime = +op.start_time;
  if (op.end_time   !== undefined) clip.endTime   = +op.end_time;
  if (op.in_point   !== undefined) clip.inPoint   = +op.in_point;
  if (op.out_point  !== undefined) clip.outPoint  = +op.out_point;
}

function applyRemoveClip(sequence, op, clipMap) {
  const loc = clipMap.get(op.clip_id);
  if (!loc) return;
  const tracks = loc.trackType === "video" ? sequence.videoTracks : sequence.audioTracks;
  tracks[loc.trackIndex].clips = tracks[loc.trackIndex].clips.filter(c => c.clipId !== op.clip_id);
}

function applyAddMarker(sequence, op) {
  const { randomUUID } = await import("node:crypto").catch(() => ({ randomUUID: () => Math.random().toString(36).slice(2) }));
  sequence.markers.push(new Marker({
    markerId: `marker_${Date.now()}`,
    name:     op.name     ?? "Marker",
    time:     +(op.time   ?? 0),
    duration: +(op.duration ?? 0),
    comment:  op.comment  ?? "",
    color:    op.color    ?? "Blue",
  }));
}

function applySetLabel(sequence, op, clipMap) {
  const loc = clipMap.get(op.clip_id);
  if (!loc) return;
  const clip = getClip(sequence, loc);
  if (clip) clip.colorLabel = op.color ?? "Blue";
}

function applyAddGap(sequence, op) {
  const tracks   = op.track_type === "video" ? sequence.videoTracks : sequence.audioTracks;
  const track    = tracks[op.track_index ?? 0];
  const insertAt = +(op.start_time ?? 0);
  const gapDur   = +(op.duration ?? 1);
  if (!track) return;
  for (const clip of track.clips) {
    if (clip.startTime >= insertAt) {
      clip.startTime += gapDur;
      clip.endTime   += gapDur;
    }
  }
}

function getClip(sequence, { trackType, trackIndex, clipIndex }) {
  const tracks = trackType === "video" ? sequence.videoTracks : sequence.audioTracks;
  return tracks[trackIndex]?.clips[clipIndex] ?? null;
}

// ─────────────────────────────────────────────
// DEEP CLONE (without losing class instances)
// ─────────────────────────────────────────────

function deepCloneSequence(seq) {
  const clone = new Sequence({
    sequenceId: seq.sequenceId,
    name:       seq.name,
    duration:   seq.duration,
    framerate:  seq.framerate,
    width:      seq.width,
    height:     seq.height,
    xmlFormat:  seq.xmlFormat,
  });

  clone.videoTracks = seq.videoTracks.map(t => deepCloneTrack(t));
  clone.audioTracks = seq.audioTracks.map(t => deepCloneTrack(t));
  clone.markers     = seq.markers.map(m => new Marker({ ...m }));

  return clone;
}

function deepCloneTrack(track) {
  const t = new Track({ trackIndex: track.trackIndex, trackType: track.trackType, name: track.name, isLocked: track.isLocked, isMuted: track.isMuted });
  t.clips = track.clips.map(c => new Clip({ ...c }));
  return t;
}
