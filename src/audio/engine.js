import { CONFIG } from '../config.js';
import { SoundSource } from './soundSource.js';
import { makeImpulse } from './impulse.js';
import { buildDemoBand, buildRainAndBells, buildTestNoise, buildNightGarden } from './demoTracks.js';
import { createPathFollower } from './paths.js';
import { createTransport } from './transport.js';
import { createMasterFx } from './masterFx.js';
import { defaultParams, PARAMS } from './params.js';
import { sphericalToCartesian } from '../mapping/handToAudio.js';
import { worldToHead, isNeutral } from '../mapping/headPose.js';
import { buildRoomNodes } from './room.js';
import { SPEAKER_LAYOUT } from './speakerLayout.js';

const SPEAKER_DIST = 3; // metres from the listener

/**
 * The only audio surface other modules use.
 * Create via init() inside the Start click (browser autoplay rule).
 */
export const engine = {
  ctx: null,
  tracks: [],
  sources: new Map(),
  followers: new Map(), // id → path follower, for stems that move by themselves
  spatialMode: 'hrtf',
  outputMode: 'orbs', // 'orbs' | 'speakers' (club speakers; HRTF mode only)
  masterLevel: 0.8,
  speed: 1, // deck speed (0.5 to 2); speed and pitch both change the rate, like a record player
  transport: null, // the music clock for the loaded track
  _lastLoopAt: -1,
  roomAmount: 0, // 0 = no room ambience
  pose: null, // head pose; null = neutral (sounds move with the head)
  analysers: { master: null, perSource: new Map() },
  currentTrack: null, // the track that is loaded
  live: null, // { capture, track } while a browser tab is being listened to (LIVE_AUDIO_PLAN.md)
  liveHear: false, // false = just visualize (nothing is played), true = hear it here
  onLiveEnded: null, // called with the removed track index when the browser ends the sharing

  async init() {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.sourcesBus = new GainNode(ctx);
    this.masterGain = new GainNode(ctx, { gain: 0.8 });
    const master = new AnalyserNode(ctx, { fftSize: CONFIG.ANALYSER_FFT, smoothingTimeConstant: 0.8 });
    this.analysers.master = master;
    // Safety limiter, always on: commercial songs and live tabs are mastered close to full scale, so any boost after them
    // (mixer EQ, echo, HRTF, channel volume) would clip at the output and crackle. It only acts on peaks above −3 dB, so
    // normal playback passes untouched. It is a compressor, not a true peak limiter, so immersive (setLimiter) also leaves
    // 3 dB of headroom before it.
    this.limiter = new DynamicsCompressorNode(ctx, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.1 });
    this.fx = createMasterFx(ctx); // DJ effects for the whole mix (neutral = a straight path around it)
    this.sourcesBus.connect(this.fx.input);
    this.fx.output.connect(this.limiter).connect(this.masterGain).connect(master).connect(ctx.destination);
    // What each ear hears (for the headphone cups on the listener figure). A side tap only: the sound path is unchanged.
    const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
    this.analysers.left = new AnalyserNode(ctx, { fftSize: 256, smoothingTimeConstant: 0.4 });
    this.analysers.right = new AnalyserNode(ctx, { fftSize: 256, smoothingTimeConstant: 0.4 });
    this.masterGain.connect(split);
    split.connect(this.analysers.left, 0);
    split.connect(this.analysers.right, 1);
    this.impulse = makeImpulse(ctx);
    // Room ambience: every source sends a little here BEFORE its panner; the surround echo comes back un-panned,
    // so it stays still around the listener while sounds and the head move.
    this.roomBus = new GainNode(ctx);
    // The club's six speakers: one HRTF panner each, shared by all sounds, turning with the head.
    this.speakerBuses = SPEAKER_LAYOUT.map(() => new GainNode(ctx));
    this.speakerPanners = this.speakerBuses.map((bus) => {
      const p = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1 });
      bus.connect(p).connect(this.sourcesBus);
      return p;
    });
    this._aimSpeakers();
    // wall echoes (turn with the head) + a long tail, per world; see room.js
    this.room = buildRoomNodes(ctx, { input: this.roomBus, output: this.sourcesBus });
    this.room.setRoom('dj');
    // Don't wait for the browser's autoplay permission: without a click on this page the promise can stay
    // pending forever. main.js resumes the context on the visitor's first click or key press.
    ctx.resume().catch(() => {});
    this.tracks = await Promise.all([buildDemoBand(), buildRainAndBells(), buildTestNoise(), buildNightGarden()]);
  },

  /** Decodes a user file and appends it as a one-stem track. Rejects if it can't be decoded. */
  async addUploadedTrack(file) {
    const buffer = await this.ctx.decodeAudioData(await file.arrayBuffer());
    this.tracks.push({
      name: file.name.replace(/\.[^.]+$/, ''),
      stems: [{ name: 'Audio', buffer, az: 0, el: 0, dist: 1.5 }],
      defaults: { reverb: CONFIG.IMPORT_REVERB }, // a real recording already has its own space
    });
    return this.tracks.length - 1;
  },

  /**
   * Adds a live tab (from startLiveCapture) as the last track and returns its index.
   * `hear` false = the room reacts but nothing is played, so the original tab is not doubled.
   * Only one live track exists at a time; a new one replaces the old.
   */
  addLiveTrack(capture, { hear = false } = {}) {
    this.stopLive();
    const track = {
      name: capture.label,
      live: true,
      defaults: { reverb: CONFIG.IMPORT_REVERB },
      stems: [{ name: 'Live', stream: capture.stream, az: 0, el: 0, dist: 1.5 }],
    };
    this.tracks.push(track);
    this.live = { capture, track };
    this.liveHear = hear;
    // The user clicked the browser's "Stop sharing" (or closed the tab).
    capture.onEnded(() => {
      if (this.live?.capture !== capture) return;
      const i = this.stopLive();
      this.onLiveEnded?.(i);
    });
    return this.tracks.length - 1;
  },

  /** The starting value of a tone setting for the loaded track (imports and live tabs start dry), used by Reset. */
  paramDefault(key) {
    return this.currentTrack?.defaults?.[key] ?? PARAMS[key].default;
  },

  get isLive() {
    return !!this.live;
  },

  /** Hear the live sound (true) or only see it (false). */
  setLiveHear(on) {
    this.liveHear = on;
    for (const s of this.sources.values()) if (s.live) s.setHear(on);
  },

  /**
   * Ends the live capture: fades its sound out, stops the stream and removes the track. Returns the index it had, or -1.
   * The caller loads another track afterwards. The live track is always last, so no other index moves.
   */
  stopLive() {
    if (!this.live) return -1;
    const { capture, track } = this.live;
    this.live = null;
    for (const [id, s] of [...this.sources]) {
      if (!s.live) continue;
      s.stop(0.2);
      this.sources.delete(id);
      this.analysers.perSource.delete(id);
      this.followers.delete(id);
    }
    capture.stop();
    const i = this.tracks.indexOf(track);
    if (i >= 0) this.tracks.splice(i, 1);
    return i;
  },

  /**
   * What the live sound path is doing right now, for the echo check (liveEchoRisks) and the debug panel.
   * Reads the real gain values, so it shows what the graph does, not what the app meant to do.
   */
  liveDiagnostics() {
    const live = [...this.sources.values()].filter((s) => s.live);
    const max = (f) => live.reduce((m, s) => Math.max(m, f(s)), 0);
    const settings = this.live?.capture?.settings ?? {};
    return {
      live: !!this.live,
      hear: this.liveHear,
      tabSilenced: this.live ? (this.live.capture.silenced ?? null) : null,
      liveSources: live.length,
      maxOutGate: max((s) => s.outGate.gain.value),
      maxWet: max((s) => s.wet.gain.value),
      maxRoomSend: max((s) => s.roomSend.gain.value),
      roomAmount: this.roomAmount,
      mixerEcho: this.mixerState?.echoMix ?? 0,
      trackLatency: settings.latency ?? null,
      trackRate: settings.sampleRate ?? null,
      ctxRate: this.ctx?.sampleRate ?? null,
      outputLatency: this.ctx?.outputLatency ?? null,
    };
  },

  get latency() {
    if (!this.ctx) return { base: 0, output: 0 };
    return { base: this.ctx.baseLatency ?? 0, output: this.ctx.outputLatency ?? 0 };
  },

  /** Builds SoundSources for a track; returns source descriptors for the store. */
  loadTrack(index, { silent = false } = {}) {
    const track = this.tracks[index];
    // Leaving the live tab for a normal track ends the sharing, so the browser's indicator goes away.
    // (The live track is last, so `index` is still right after it is removed.)
    if (this.live && track !== this.live.track) this.stopLive();
    for (const s of this.sources.values()) s.stop(0.2);
    this.sources.clear();
    this.analysers.perSource.clear();
    this.followers.clear();
    this.currentTrack = track;
    const base = { ...defaultParams(), ...(track.defaults ?? {}) }; // this track's starting tone
    const startAt = this.ctx.currentTime + 0.05;
    // A live sound has no length, so no music clock: the deck is switched off for it.
    this.transport = track.live ? null : createTransport({ duration: Math.max(...track.stems.map((st) => st.buffer.duration)), speed: this.speed, now: startAt });
    this._lastLoopAt = -1;
    return track.stems.map((stem, id) => {
      const src = new SoundSource(this, { id, name: stem.name, buffer: stem.buffer, stream: stem.stream, hear: track.live ? this.liveHear : true, startAt, silent });
      src.setSpatialMode(this.spatialMode);
      src.setOutput(this.outputMode);
      src.setPosition(stem.az, stem.el, stem.dist);
      for (const [k, v] of Object.entries(base)) {
        if (silent && k === 'gain') continue; // stays silent
        src.setParam(k, v);
      }
      this.sources.set(id, src);
      this.analysers.perSource.set(id, src.analyser);
      if (stem.path) {
        this.followers.set(id, createPathFollower({ type: stem.path.type, params: { ...stem.path.params, centre: { az: stem.az, el: stem.el, dist: stem.dist } } }));
      }
      return { id, name: stem.name, az: stem.az, el: stem.el, dist: stem.dist, params: { ...base } };
    });
  },

  /**
   * Adds another voice playing the same stem as `fromId`, at `pos`, in time with the original and with the same tone.
   * Returns the descriptor for the store, or null if the original is gone.
   */
  cloneSource(fromId, id, name, pos, params) {
    const from = this.sources.get(fromId);
    if (!from) return null;
    const buffer = from.src.buffer;
    const startAt = this.ctx.currentTime + 0.02;
    // ask the original where it is (it knows its own speed and pitch), and aim for where it will be when the copy starts
    const offset = from.position(startAt);
    const src = new SoundSource(this, { id, name, buffer, startAt, offset });
    src.setSpatialMode(this.spatialMode);
    src.setOutput(this.outputMode);
    src.setPosition(pos.az, pos.el, pos.dist);
    for (const [k, v] of Object.entries(params)) src.setParam(k, v);
    src.setRoomSend(this.roomAmount);
    this.sources.set(id, src);
    this.analysers.perSource.set(id, src.analyser);
    return { id, name, az: pos.az, el: pos.el, dist: pos.dist, params: { ...params }, cloneOf: fromId };
  },

  /** Fades one voice out and forgets it. */
  removeSource(id) {
    const s = this.sources.get(id);
    if (!s) return;
    s.stop(0.2);
    this.sources.delete(id);
    this.analysers.perSource.delete(id);
    this.followers.delete(id);
  },

  /**
   * Moves the stems that have a path. `list` is the store's sources (their az/el/dist are updated in place).
   * A grabbed sound is paused by pathGrab, so this skips it.
   */
  updatePaths(list, nowMs) {
    if (!this.followers.size) return;
    const t = nowMs / 1000;
    for (const s of list) {
      const f = this.followers.get(s.id);
      if (!f || f.paused) continue;
      const p = f.position(t);
      s.az = p.az;
      s.el = p.el;
      s.dist = p.dist;
      this.sources.get(s.id)?.setPosition(p.az, p.el, p.dist);
    }
  },

  /** Shifts a moving sound's whole route (the auto orbit turns it round the listener without stopping its own movement). */
  nudgePath(id, delta) {
    this.followers.get(id)?.nudge(delta);
  },

  /** A moving sound stops while it is held. */
  pathGrab(id) {
    this.followers.get(id)?.grab();
  },

  /** Where it was dropped becomes the new centre of its path, so it never jumps. */
  pathDrop(id, pos, nowMs) {
    this.followers.get(id)?.drop(pos, nowMs / 1000);
  },

  // ----- the music clock (DJ_PLAN.md D1) -----

  /** Where the playhead is, in seconds of the track (0 if nothing is loaded). */
  position() {
    return this.transport ? this.transport.position(this.ctx.currentTime) : 0;
  },

  get duration() {
    return this.transport?.duration ?? 0;
  },

  /** Jumps every voice (clones too) to `pos` seconds, with a 30 ms cross-fade. */
  seek(pos) {
    if (!this.transport) return;
    const when = this.ctx.currentTime + 0.02;
    this.transport.seek(pos, when);
    const to = this.transport.position(when); // inside the loop, if there is one
    for (const s of this.sources.values()) s.restartAt(when, to, CONFIG.DJ.SEEK_XFADE_S);
  },

  /** Deck speed, 0.5 to 2 (also changes pitch). */
  setSpeed(x) {
    const v = Math.min(CONFIG.DJ.SPEED.MAX, Math.max(CONFIG.DJ.SPEED.MIN, x));
    this.speed = v;
    if (!this.transport) return;
    this.transport.setSpeed(v, this.ctx.currentTime);
    for (const s of this.sources.values()) s.setSpeed(v);
  },

  /** Loop A to B (seconds). Returns false if it is too short. */
  setLoop(a, b) {
    return !!this.transport?.setLoop(a, b, this.ctx.currentTime);
  },

  clearLoop() {
    this.transport?.clearLoop(this.ctx.currentTime);
  },

  get loop() {
    return this.transport?.loop ?? null;
  },

  /** Once per frame: when the playhead is about to reach the loop end, schedule the exact jump back. */
  tickTransport() {
    if (!this.transport) return;
    const due = this.transport.loopDue(this.ctx.currentTime, 0.08);
    if (!due || Math.abs(due.at - this._lastLoopAt) < 0.01) return;
    this._lastLoopAt = due.at;
    for (const s of this.sources.values()) s.restartAt(due.at, due.to, 0.005);
  },

  /** Re-aims the six speaker panners at the speakers' room positions (they turn with the head). */
  _aimSpeakers() {
    if (!this.speakerPanners) return;
    const t = this.ctx.currentTime;
    SPEAKER_LAYOUT.forEach((sp, i) => {
      const p = worldToHead(sphericalToCartesian(sp.az, 0, SPEAKER_DIST), this.pose && { ...this.pose, x: 0, y: 0, z: 0 });
      const n = this.speakerPanners[i];
      n.positionX.setTargetAtTime(p.x, t, 0.015);
      n.positionY.setTargetAtTime(p.y, t, 0.015);
      n.positionZ.setTargetAtTime(p.z, t, 0.015);
    });
  },

  /** 'orbs' (each sound comes from its own spot) or 'speakers' (the club's six speakers). Dips for ~100 ms, so no click. */
  setOutput(mode) {
    if (mode === this.outputMode) return;
    this.outputMode = mode;
    const g = this.masterGain.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0, t, 0.012);
    setTimeout(() => {
      for (const s of this.sources.values()) s.setOutput(mode);
      const t2 = this.ctx.currentTime;
      g.cancelScheduledValues(t2);
      g.setTargetAtTime(this.masterLevel, t2, 0.012);
    }, 60);
  },

  setSourcePosition(id, az, el, dist) {
    this.sources.get(id)?.setPosition(az, el, dist);
  },

  setSourceParam(id, key, value) {
    this.sources.get(id)?.setParam(key, value);
  },

  setSpatialMode(mode) {
    this.spatialMode = mode;
    for (const s of this.sources.values()) s.setSpatialMode(mode);
  },

  /** Head pose from the head-tracking add-on (null = off). Sounds stay fixed in the room. */
  setListenerPose(pose) {
    this.pose = isNeutral(pose) ? null : pose;
    this.room?.setPose(this.pose);
    this._aimSpeakers();
    for (const s of this.sources.values()) s.applyPose(this.pose);
  },

  /** Room az/el/dist → head-relative cartesian, for sounds that describe a place in the room (e.g. the cursor). */
  roomToHead(az, el, dist) {
    return worldToHead(sphericalToCartesian(az, el, dist), this.pose);
  },

  /** dB per source id (a Map), or null to switch look-to-listen off. */
  setAttention(dbById) {
    for (const [id, s] of this.sources) s.setAttentionDb(dbById?.get(id) ?? 0);
  },

  /** Which room the sound lives in: 'dj' (club) or 'lake'. Fades over about a second. */
  setWorld(name) {
    this.room?.setRoom(name);
  },

  /** Immersive adds 3 dB of headroom before the limiter (its room echo and leaning in add level). The limiter itself is always on. */
  setLimiter(on) {
    if (!this.limiter) return;
    this.sourcesBus.gain.setTargetAtTime(on ? 0.708 : 1, this.ctx.currentTime, 0.05);
  },

  /** Room ambience amount 0..1 (0 = off). */
  setRoom(v) {
    this.roomAmount = v;
    for (const s of this.sources.values()) s.setRoomSend(v);
  },

  /** Pushes the DJ mixer settings (EQ, filter, echo, flanger, width) into the effects chain. */
  applyMixer(mixer, bpm = 0) {
    this.mixerState = mixer; // kept for liveDiagnostics
    this.fx?.apply(mixer, { bpm, speed: this.speed });
  },

  /** One sound's channel strip: mute and volume (1 = untouched). `solo`d sounds silence the others (decided by the caller). */
  setChannel(id, { gain = 1, muted = false } = {}) {
    this.sources.get(id)?.setChannel(muted ? 0 : gain);
  },

  setMasterGain(v) {
    this.masterLevel = v;
    this.masterGain?.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  },

  /**
   * Stereo tap of exactly what the listener hears (after the master analyser), for recording.
   * Created lazily; the speakers path is unchanged. Returns { stream, ctx, release }.
   */
  getRecordStream() {
    if (!this.recordDest) {
      this.recordDest = new MediaStreamAudioDestinationNode(this.ctx, { channelCount: 2, channelCountMode: 'explicit' });
    }
    this.analysers.master.connect(this.recordDest);
    return {
      stream: this.recordDest.stream,
      ctx: this.ctx,
      release: () => {
        try { this.analysers.master.disconnect(this.recordDest); } catch { /* already disconnected */ }
      },
    };
  },

  async togglePlay() {
    if (this.ctx.state === 'running') await this.ctx.suspend();
    else await this.ctx.resume();
    return this.ctx.state === 'running';
  },

  /** A short noise burst taken from the Test Noise track (for the localization test). */
  makeBurst() {
    const t = this.tracks.find((x) => x.name === 'Test Noise');
    const src = t.stems[0].buffer;
    const n = Math.floor(this.ctx.sampleRate * 0.27);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    buf.copyToChannel(src.getChannelData(0).subarray(0, n), 0);
    return buf;
  },

  /** Plays a buffer once at a position, using the current spatial mode. Resolves when it ends. */
  playOneShot(buffer, az, el = 0, dist = 1.5, { frame = 'head' } = {}) {
    const ctx = this.ctx;
    const src = new AudioBufferSourceNode(ctx, { buffer });
    let node;
    if (this.spatialMode === 'hrtf') {
      const p = frame === 'room' ? this.roomToHead(az, el, dist) : sphericalToCartesian(az, el, dist);
      node = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, positionX: p.x, positionY: p.y, positionZ: p.z });
    } else {
      node = new StereoPannerNode(ctx, { pan: Math.sin((az * Math.PI) / 180) });
    }
    src.connect(node).connect(this.masterGain);
    src.start();
    return new Promise((resolve) => {
      src.onended = () => {
        node.disconnect();
        resolve();
      };
    });
  },

  level(id) {
    return this.sources.get(id)?.getLevel() ?? 0;
  },
};
