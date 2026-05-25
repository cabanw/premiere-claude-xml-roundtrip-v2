/**
 * timelineModel.js
 * ─────────────────
 * Data models representing a Premiere Pro / FCP XML timeline.
 *
 * These are plain JavaScript classes — no XML logic here.
 * The parser fills them in. The writer reads from them.
 * Claude works with the toDict() / toJSON() representation.
 */

// ─────────────────────────────────────────────
// CLIP
// ─────────────────────────────────────────────
export class Clip {
  /**
   * @param {object} opts
   * @param {string}  opts.clipId         Unique ID within the XML
   * @param {string}  opts.name           Display name
   * @param {number}  opts.trackIndex     0-based track index
   * @param {string}  opts.trackType      "video" | "audio"
   * @param {number}  opts.startTime      Timeline start (seconds)
   * @param {number}  opts.endTime        Timeline end (seconds)
   * @param {number}  opts.inPoint        Source in point (seconds)
   * @param {number}  opts.outPoint       Source out point (seconds)
   * @param {string}  [opts.mediaPath]    Absolute path to source file
   * @param {string}  [opts.mediaName]    Filename only
   * @param {number}  [opts.mediaDuration] Total source duration (seconds)
   * @param {boolean} [opts.isImage]      True if still photo/graphic
   * @param {string}  [opts.scene]        Scene metadata
   * @param {string}  [opts.take]         Take metadata
   * @param {string}  [opts.comment]      Comment/note
   * @param {string}  [opts.colorLabel]   Color label name
   */
  constructor(opts) {
    this.clipId        = opts.clipId;
    this.name          = opts.name;
    this.trackIndex    = opts.trackIndex;
    this.trackType     = opts.trackType;
    this.startTime     = opts.startTime;
    this.endTime       = opts.endTime;
    this.inPoint       = opts.inPoint;
    this.outPoint      = opts.outPoint;
    this.mediaPath     = opts.mediaPath     ?? null;
    this.mediaName     = opts.mediaName     ?? null;
    this.mediaDuration = opts.mediaDuration ?? null;
    this.isVideo       = opts.trackType === "video";
    this.isAudio       = opts.trackType === "audio";
    this.isImage       = opts.isImage       ?? false;
    this.scene         = opts.scene         ?? null;
    this.take          = opts.take          ?? null;
    this.comment       = opts.comment       ?? null;
    this.colorLabel    = opts.colorLabel    ?? null;
  }

  get duration()       { return this.endTime - this.startTime; }
  get sourceDuration() { return this.outPoint - this.inPoint; }

  toDict() {
    return {
      clip_id:          this.clipId,
      name:             this.name,
      track_index:      this.trackIndex,
      track_type:       this.trackType,
      timeline_start:   +this.startTime.toFixed(3),
      timeline_end:     +this.endTime.toFixed(3),
      duration:         +this.duration.toFixed(3),
      in_point:         +this.inPoint.toFixed(3),
      out_point:        +this.outPoint.toFixed(3),
      media_name:       this.mediaName,
      media_path:       this.mediaPath,
      is_video:         this.isVideo,
      is_audio:         this.isAudio,
      is_image:         this.isImage,
      scene:            this.scene,
      take:             this.take,
      comment:          this.comment,
      color_label:      this.colorLabel,
    };
  }
}

// ─────────────────────────────────────────────
// MARKER
// ─────────────────────────────────────────────
export class Marker {
  constructor({ markerId, name, time, duration = 0, comment = "", color = "Blue", markerType = "Comment" }) {
    this.markerId   = markerId;
    this.name       = name;
    this.time       = time;
    this.duration   = duration;
    this.comment    = comment;
    this.color      = color;
    this.markerType = markerType;
  }

  toDict() {
    return {
      marker_id: this.markerId,
      name:      this.name,
      time:      +this.time.toFixed(3),
      duration:  +this.duration.toFixed(3),
      comment:   this.comment,
      color:     this.color,
      type:      this.markerType,
    };
  }
}

// ─────────────────────────────────────────────
// TRACK
// ─────────────────────────────────────────────
export class Track {
  constructor({ trackIndex, trackType, name = "", isLocked = false, isMuted = false }) {
    this.trackIndex = trackIndex;
    this.trackType  = trackType;
    this.name       = name;
    this.isLocked   = isLocked;
    this.isMuted    = isMuted;
    this.clips      = [];        // Clip[]
  }

  get clipCount()     { return this.clips.length; }
  get totalDuration() {
    if (!this.clips.length) return 0;
    return Math.max(...this.clips.map(c => c.endTime));
  }

  toDict() {
    const prefix = this.trackType === "video" ? "V" : "A";
    return {
      track_index:    this.trackIndex,
      track_type:     this.trackType,
      name:           this.name || `${prefix}${this.trackIndex + 1}`,
      is_locked:      this.isLocked,
      is_muted:       this.isMuted,
      clip_count:     this.clipCount,
      total_duration: +this.totalDuration.toFixed(3),
      clips:          this.clips.map(c => c.toDict()),
    };
  }
}

// ─────────────────────────────────────────────
// SEQUENCE
// ─────────────────────────────────────────────
export class Sequence {
  constructor({ sequenceId, name, duration, framerate, width = 1920, height = 1080, xmlFormat = "fcpxml" }) {
    this.sequenceId  = sequenceId;
    this.name        = name;
    this.duration    = duration;
    this.framerate   = framerate;
    this.width       = width;
    this.height      = height;
    this.xmlFormat   = xmlFormat;
    this.videoTracks = [];    // Track[]
    this.audioTracks = [];    // Track[]
    this.markers     = [];    // Marker[]
  }

  get allVideoClips() {
    return this.videoTracks.flatMap(t => t.clips).sort((a, b) => a.startTime - b.startTime);
  }

  get allAudioClips() {
    return this.audioTracks.flatMap(t => t.clips).sort((a, b) => a.startTime - b.startTime);
  }

  get totalClips() {
    return this.allVideoClips.length + this.allAudioClips.length;
  }

  toDict() {
    return {
      sequence_id:       this.sequenceId,
      name:              this.name,
      duration:          +this.duration.toFixed(3),
      framerate:         this.framerate,
      resolution:        `${this.width}x${this.height}`,
      total_clips:       this.totalClips,
      video_track_count: this.videoTracks.length,
      audio_track_count: this.audioTracks.length,
      video_tracks:      this.videoTracks.map(t => t.toDict()),
      audio_tracks:      this.audioTracks.map(t => t.toDict()),
      markers:           this.markers.map(m => m.toDict()),
    };
  }

  summary() {
    return [
      `Sequence : ${this.name}`,
      `Duration : ${this.duration.toFixed(1)}s (${(this.duration / 60).toFixed(1)} min)`,
      `Framerate: ${this.framerate} fps`,
      `Size     : ${this.width}x${this.height}`,
      `V Tracks : ${this.videoTracks.length}`,
      `A Tracks : ${this.audioTracks.length}`,
      `Clips    : ${this.totalClips}`,
      `Markers  : ${this.markers.length}`,
    ].join("\n");
  }
}
