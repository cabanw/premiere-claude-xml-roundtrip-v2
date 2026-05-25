/**
 * xmlWriter.js
 * ─────────────
 * Writes a modified Sequence object back to FCP XML format
 * that Premiere Pro can import via File > Import.
 *
 * Usage:
 *   import { writeXML } from './core/xmlWriter.js';
 *   writeXML(sequence, 'output_sequence.xml');
 */

import fs from "fs";
import path from "path";

// ─────────────────────────────────────────────
// PUBLIC ENTRY POINT
// ─────────────────────────────────────────────

/**
 * Write a Sequence to an FCP XML file.
 * @param {import('./timelineModel.js').Sequence} sequence
 * @param {string} outputPath
 * @returns {string} The output path
 */
export function writeXML(sequence, outputPath) {
  const xml = buildDocument(sequence);
  fs.writeFileSync(outputPath, xml, "utf-8");
  return outputPath;
}

// ─────────────────────────────────────────────
// DOCUMENT BUILDER
// ─────────────────────────────────────────────

function buildDocument(sequence) {
  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push("<!DOCTYPE xmeml>");
  lines.push('<xmeml version="5">');
  lines.push(...indent(buildSequence(sequence), 2));
  lines.push("</xmeml>");
  return lines.join("\n") + "\n";
}

function buildSequence(seq) {
  const tb    = Math.round(seq.framerate);
  const ntsc  = isNtsc(seq.framerate) ? "TRUE" : "FALSE";
  const durTk = secondsToTicks(seq.duration, seq.framerate);

  return [
    `<sequence id="${esc(seq.sequenceId)}">`,
    `  <uuid>${esc(seq.sequenceId)}</uuid>`,
    `  <duration>${durTk}</duration>`,
    `  <name>${esc(seq.name)}</name>`,
    `  <rate>`,
    `    <timebase>${tb}</timebase>`,
    `    <ntsc>${ntsc}</ntsc>`,
    `  </rate>`,
    `  <in>-1</in>`,
    `  <out>-1</out>`,
    `  <media>`,
    ...indent(buildVideoSection(seq), 4),
    ...indent(buildAudioSection(seq), 4),
    `  </media>`,
    ...seq.markers.map(m => indent(buildMarker(m, seq.framerate), 2)).flat(),
    `  <timecode>`,
    `    <rate><timebase>${tb}</timebase><ntsc>${ntsc}</ntsc></rate>`,
    `    <string>00:00:00:00</string>`,
    `    <frame>0</frame>`,
    `    <displayformat>NDF</displayformat>`,
    `  </timecode>`,
    `</sequence>`,
  ];
}

function buildVideoSection(seq) {
  const tb   = Math.round(seq.framerate);
  const ntsc = isNtsc(seq.framerate) ? "TRUE" : "FALSE";
  return [
    `<video>`,
    `  <format>`,
    `    <samplecharacteristics>`,
    `      <rate><timebase>${tb}</timebase><ntsc>${ntsc}</ntsc></rate>`,
    `      <width>${seq.width}</width>`,
    `      <height>${seq.height}</height>`,
    `      <anamorphic>FALSE</anamorphic>`,
    `      <pixelaspectratio>square</pixelaspectratio>`,
    `      <fielddominance>none</fielddominance>`,
    `    </samplecharacteristics>`,
    `  </format>`,
    ...seq.videoTracks.map(t => indent(buildTrack(t, seq.framerate), 2)).flat(),
    `</video>`,
  ];
}

function buildAudioSection(seq) {
  return [
    `<audio>`,
    `  <format>`,
    `    <samplecharacteristics>`,
    `      <depth>16</depth>`,
    `      <samplerate>48000</samplerate>`,
    `    </samplecharacteristics>`,
    `  </format>`,
    ...seq.audioTracks.map(t => indent(buildTrack(t, seq.framerate), 2)).flat(),
    `</audio>`,
  ];
}

function buildTrack(track, framerate) {
  return [
    `<track>`,
    `  <enabled>${track.isMuted ? "FALSE" : "TRUE"}</enabled>`,
    `  <locked>${track.isLocked ? "TRUE" : "FALSE"}</locked>`,
    ...track.clips.map(c => indent(buildClipItem(c, framerate), 2)).flat(),
    `</track>`,
  ];
}

function buildClipItem(clip, framerate) {
  const tb    = Math.round(framerate);
  const ntsc  = isNtsc(framerate) ? "TRUE" : "FALSE";
  const start = secondsToTicks(clip.startTime, framerate);
  const end   = secondsToTicks(clip.endTime,   framerate);
  const inPt  = secondsToTicks(clip.inPoint,   framerate);
  const outPt = secondsToTicks(clip.outPoint,  framerate);
  const srcDur= secondsToTicks(clip.sourceDuration, framerate);

  const lines = [
    `<clipitem id="${esc(clip.clipId)}">`,
    `  <name>${esc(clip.name)}</name>`,
    `  <enabled>TRUE</enabled>`,
    `  <duration>${srcDur}</duration>`,
    `  <rate><timebase>${tb}</timebase><ntsc>${ntsc}</ntsc></rate>`,
    `  <start>${start}</start>`,
    `  <end>${end}</end>`,
    `  <in>${inPt}</in>`,
    `  <out>${outPt}</out>`,
  ];

  // Source file reference
  if (clip.mediaPath) {
    const fileDur = clip.mediaDuration ? secondsToTicks(clip.mediaDuration, framerate) : srcDur;
    const fileUrl = clip.mediaPath.startsWith("/")
      ? `file://localhost${clip.mediaPath}`
      : `file://localhost/${clip.mediaPath}`;
    lines.push(
      `  <file id="file_${esc(clip.clipId)}">`,
      `    <name>${esc(clip.mediaName ?? path.basename(clip.mediaPath))}</name>`,
      `    <pathurl>${fileUrl}</pathurl>`,
      `    <rate><timebase>${tb}</timebase><ntsc>${ntsc}</ntsc></rate>`,
      `    <duration>${fileDur}</duration>`,
      `  </file>`,
    );
  }

  // Still frame
  if (clip.isImage) {
    lines.push(`  <stillframe>TRUE</stillframe>`);
  }

  // Color label
  if (clip.colorLabel) {
    lines.push(`  <labels><label2>${esc(clip.colorLabel)}</label2></labels>`);
  }

  // Scene / take / comment
  if (clip.scene || clip.take || clip.comment) {
    if (clip.scene)   lines.push(`  <scene>${esc(clip.scene)}</scene>`);
    if (clip.take)    lines.push(`  <take>${esc(clip.take)}</take>`);
    if (clip.comment) lines.push(`  <comments><mastercomment1>${esc(clip.comment)}</mastercomment1></comments>`);
  }

  lines.push(`</clipitem>`);
  return lines;
}

function buildMarker(marker, framerate) {
  return [
    `<marker>`,
    `  <name>${esc(marker.name)}</name>`,
    `  <comment>${esc(marker.comment)}</comment>`,
    `  <in>${secondsToTicks(marker.time, framerate)}</in>`,
    `  <out>${secondsToTicks(marker.time + marker.duration, framerate)}</out>`,
    `  <color>${esc(marker.color)}</color>`,
    `</marker>`,
  ];
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

function secondsToTicks(seconds, framerate) {
  return Math.round(seconds * framerate);
}

function isNtsc(framerate) {
  return [23.976, 29.97, 59.94].some(r => Math.abs(framerate - r) < 0.01);
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function indent(lines, spaces) {
  const pad = " ".repeat(spaces);
  return lines.map(l => pad + l);
}
