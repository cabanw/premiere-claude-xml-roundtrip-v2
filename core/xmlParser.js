/**
 * xmlParser.js
 * ─────────────
 * Parses Adobe Premiere Pro / Final Cut Pro XML files
 * into our Sequence / Track / Clip / Marker data models.
 *
 * Supports the format exported via:
 *   Premiere Pro → File > Export > Final Cut Pro XML
 *
 * Usage:
 *   import { parseXML } from './core/xmlParser.js';
 *   const sequence = await parseXML('my_sequence.xml');
 *   console.log(sequence.summary());
 */

import fs from "fs";
import path from "path";
import { XMLParser } from "fast-xml-parser";
import { Sequence, Track, Clip, Marker } from "./timelineModel.js";

// ─────────────────────────────────────────────
// PUBLIC ENTRY POINT
// ─────────────────────────────────────────────

/**
 * Parse a Premiere Pro or FCP XML file into a Sequence object.
 * @param {string} xmlPath - Path to the exported .xml file
 * @returns {Sequence}
 */
export function parseXML(xmlPath) {
  if (!fs.existsSync(xmlPath)) {
    throw new Error(`XML file not found: ${xmlPath}`);
  }

  const raw = fs.readFileSync(xmlPath, "utf-8");

  const parser = new XMLParser({
    ignoreAttributes:      false,
    attributeNamePrefix:   "@_",
    allowBooleanAttributes: true,
    parseAttributeValue:   true,
    parseTagValue:         true,
    isArray: (name) => ["track", "clipitem", "marker", "file"].includes(name),
  });

  const doc = parser.parse(raw);

  // Determine root format
  if (doc.xmeml) {
    return parseXmeml(doc.xmeml, path.basename(xmlPath, ".xml"));
  } else if (doc.fcpxml) {
    throw new Error(
      "This appears to be a native FCPXML file. Please export from Premiere Pro using:\n" +
      "File > Export > Final Cut Pro XML"
    );
  } else {
    throw new Error(
      `Unrecognized XML format. Please export using:\n` +
      `Premiere Pro → File > Export > Final Cut Pro XML`
    );
  }
}

// ─────────────────────────────────────────────
// XMEML PARSER (Premiere's FCP XML export format)
// ─────────────────────────────────────────────

function parseXmeml(xmeml, fallbackName) {
  // The sequence may be directly inside xmeml, or nested in a bin
  const seq = findSequence(xmeml);
  if (!seq) {
    throw new Error(
      "No <sequence> found in XML.\n" +
      "Make sure you have a sequence selected in Premiere before exporting."
    );
  }
  return buildSequence(seq, fallbackName);
}

function findSequence(node) {
  if (!node) return null;
  if (node.sequence) {
    return Array.isArray(node.sequence) ? node.sequence[0] : node.sequence;
  }
  // Search nested bins
  if (node.bin) {
    const bins = Array.isArray(node.bin) ? node.bin : [node.bin];
    for (const bin of bins) {
      const found = findSequence(bin.children || bin);
      if (found) return found;
    }
  }
  return null;
}

function buildSequence(seq, fallbackName) {
  const name = getText(seq, "name") ?? fallbackName;
  const id   = seq["@_id"] ?? name;

  // Framerate
  const { timebase, isNtsc } = parseRate(seq.rate ?? seq["rate"]);
  const framerate = calcFramerate(timebase, isNtsc);

  // Duration
  const durationTicks = toNum(seq.duration ?? 0);
  const duration      = ticksToSeconds(durationTicks, timebase, isNtsc);

  // Resolution
  const sampleChars = deepGet(seq, "media.video.format.samplecharacteristics");
  const width  = toNum(sampleChars?.width  ?? 1920);
  const height = toNum(sampleChars?.height ?? 1080);

  const sequence = new Sequence({ sequenceId: id, name, duration, framerate, width, height });

  // ── Video tracks ──────────────────────────
  const videoEl = deepGet(seq, "media.video");
  if (videoEl?.track) {
    const tracks = toArray(videoEl.track);
    tracks.forEach((trackEl, idx) => {
      const track = buildTrack(trackEl, idx, "video", timebase, isNtsc);
      sequence.videoTracks.push(track);
    });
  }

  // ── Audio tracks ──────────────────────────
  const audioEl = deepGet(seq, "media.audio");
  if (audioEl?.track) {
    const tracks = toArray(audioEl.track);
    tracks.forEach((trackEl, idx) => {
      const track = buildTrack(trackEl, idx, "audio", timebase, isNtsc);
      sequence.audioTracks.push(track);
    });
  }

  // ── Markers ───────────────────────────────
  if (seq.marker) {
    toArray(seq.marker).forEach((mEl, idx) => {
      const marker = buildMarker(mEl, idx, timebase, isNtsc);
      if (marker) sequence.markers.push(marker);
    });
  }

  return sequence;
}

// ─────────────────────────────────────────────
// TRACK BUILDER
// ─────────────────────────────────────────────

function buildTrack(trackEl, trackIdx, trackType, timebase, isNtsc) {
  const track = new Track({
    trackIndex: trackIdx,
    trackType,
    name:     getText(trackEl, "name") ?? "",
    isLocked: getText(trackEl, "locked") === "TRUE",
    isMuted:  getText(trackEl, "enabled") === "FALSE",
  });

  if (trackEl.clipitem) {
    toArray(trackEl.clipitem).forEach((clipEl, clipIdx) => {
      const clip = buildClip(clipEl, trackIdx, trackType, timebase, isNtsc, clipIdx);
      if (clip) track.clips.push(clip);
    });
  }

  return track;
}

// ─────────────────────────────────────────────
// CLIP BUILDER
// ─────────────────────────────────────────────

const IMAGE_EXTS = new Set([".jpg",".jpeg",".png",".tif",".tiff",".psd",".bmp",".gif",".heic",".webp",".raw",".cr2",".nef",".arw",".dng"]);

function buildClip(clipEl, trackIdx, trackType, timebase, isNtsc, clipIdx) {
  const id   = clipEl["@_id"] ?? `clip_${trackIdx}_${clipIdx}`;
  const name = getText(clipEl, "name") ?? "Untitled Clip";

  // Timeline position (ticks on the sequence)
  const startTicks = toNum(clipEl.start ?? 0);
  const endTicks   = toNum(clipEl.end   ?? 0);

  // Skip gap clips
  if (startTicks < 0 || endTicks <= startTicks) return null;

  const startTime = ticksToSeconds(startTicks, timebase, isNtsc);
  const endTime   = ticksToSeconds(endTicks,   timebase, isNtsc);

  // Source in/out
  const inTicks  = toNum(clipEl.in  ?? startTicks);
  const outTicks = toNum(clipEl.out ?? endTicks);
  const inPoint  = ticksToSeconds(inTicks,  timebase, isNtsc);
  const outPoint = ticksToSeconds(outTicks, timebase, isNtsc);

  // Source file
  let mediaPath = null, mediaName = null, mediaDuration = null;
  const fileEl = clipEl.file ? (Array.isArray(clipEl.file) ? clipEl.file[0] : clipEl.file) : null;
  if (fileEl) {
    const rawUrl = getText(fileEl, "pathurl") ?? getText(fileEl, "name");
    if (rawUrl) {
      mediaPath = rawUrl.replace(/^file:\/\/localhost/, "").replace(/^file:\/\//, "");
      mediaName = path.basename(mediaPath);
    }
    const durTicks = toNum(fileEl.duration ?? 0);
    if (durTicks > 0) mediaDuration = ticksToSeconds(durTicks, timebase, isNtsc);
  }

  // Still image detection
  const ext     = mediaName ? path.extname(mediaName).toLowerCase() : "";
  const isImage = IMAGE_EXTS.has(ext) || String(clipEl.stillframe) === "TRUE";

  // Optional metadata
  const comment    = getText(clipEl, "comments.mastercomment1") ?? getText(clipEl, "comment");
  const scene      = typeof clipEl.scene === "string" || typeof clipEl.scene === "number" ? String(clipEl.scene) : null;
  const take       = typeof clipEl.take  === "string" || typeof clipEl.take  === "number" ? String(clipEl.take)  : null;
  const colorLabel = deepGet(clipEl, "labels.label2") ?? deepGet(clipEl, "labels.label") ?? null;

  return new Clip({
    clipId: id, name, trackIndex: trackIdx, trackType,
    startTime, endTime, inPoint, outPoint,
    mediaPath, mediaName, mediaDuration,
    isImage, scene, take,
    comment:    comment    ? String(comment)    : null,
    colorLabel: colorLabel ? String(colorLabel) : null,
  });
}

// ─────────────────────────────────────────────
// MARKER BUILDER
// ─────────────────────────────────────────────

function buildMarker(mEl, idx, timebase, isNtsc) {
  try {
    const inTicks  = toNum(mEl.in  ?? 0);
    const outTicks = toNum(mEl.out ?? inTicks);
    return new Marker({
      markerId: `marker_${idx}_${inTicks}`,
      name:     String(mEl.name    ?? "Marker"),
      time:     ticksToSeconds(inTicks, timebase, isNtsc),
      duration: ticksToSeconds(outTicks - inTicks, timebase, isNtsc),
      comment:  String(mEl.comment ?? ""),
      color:    String(mEl.color   ?? "Blue"),
    });
  } catch { return null; }
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

function parseRate(rateEl) {
  if (!rateEl) return { timebase: 30, isNtsc: false };
  const timebase = toNum(rateEl.timebase ?? 30);
  const isNtsc   = String(rateEl.ntsc ?? "").toUpperCase() === "TRUE";
  return { timebase, isNtsc };
}

function calcFramerate(timebase, isNtsc) {
  return isNtsc ? +(timebase * 1000 / 1001).toFixed(3) : timebase;
}

function ticksToSeconds(ticks, timebase, isNtsc) {
  if (!timebase) return 0;
  return isNtsc ? ticks / (timebase * 1000 / 1001) : ticks / timebase;
}

function getText(obj, dotPath) {
  const val = deepGet(obj, dotPath);
  if (val === null || val === undefined) return null;
  return String(val);
}

function deepGet(obj, dotPath) {
  return dotPath.split(".").reduce((cur, key) => {
    if (cur === null || cur === undefined) return null;
    return cur[key] ?? null;
  }, obj);
}

function toNum(val) {
  const n = Number(val);
  return isNaN(n) ? 0 : n;
}

function toArray(val) {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}
