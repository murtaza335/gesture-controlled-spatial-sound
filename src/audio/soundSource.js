import { CONFIG } from '../config.js';
import { PARAMS } from './params.js';
import { expMap, sphericalToCartesian, clamp } from '../mapping/handToAudio.js';
import { worldToHead, stereoPan, isNeutral, nearGain } from '../mapping/headPose.js';
import { roomSendScale } from './room.js';
import { speakerGains } from './speakerLayout.js';
import { analyseDue } from '../perf/frameBudget.js';

const EPS = 1e-4;

/**
 * One stem: buffer → tone chain → reverb split → spatializer (HRTF or stereo) → analyser → hear gate → bus.
 * A live sound (`stream`, from another browser tab, see LIVE_AUDIO_PLAN.md) starts from the stream instead of a buffer:
 * it cannot seek, loop or change speed, so those do nothing. `hear` false = the visuals move but nothing is played.
 */
export class SoundSource {
  constructor(engine, { id, name, buffer = null, stream = null, hear = true, startAt, offset = 0, silent = false }) {
    const ctx = engine.ctx;
    this.engine = engine;
    this.ctx = ctx;
    this.id = id;
    this.name = name;
    this.mode = 'hrtf'; // spatial mode: 'hrtf' | 'stereo'
    this.output = 'orbs'; // 'orbs' (sound comes from its own spot) | 'speakers' (club speakers, HRTF mode only)
    this.routed = 'hrtf'; // 'hrtf' | 'stereo' | 'spk': which path is connected right now
    this.last = {};
    this.az = 0;
    this.el = 0;
    this.dist = 1;
    this.pose = engine.pose ?? null; // head pose (room → head); null = sounds move with the head, as before

    // Playback: buffer source → voice gain → tone chain. A source can't seek, so a jump starts a fresh source at the new
    // place and fades the old one out (restartAt). `voice` is that per-source fade; sourceGain stays the user's volume.
    this.buffer = buffer;
    this.live = !!stream;
    this.hear = hear;
    this.speed = engine.speed ?? 1; // global speed (DJ deck); pitch below multiplies it
    this.pitchSt = 0; // semitones
    this.rate = this.speed;
    this.anchorTime = startAt; // where the playhead was (in this buffer, seconds) at what context time
    this.anchorPos = offset;
    this.src = stream
      ? new MediaStreamAudioSourceNode(ctx, { mediaStream: stream })
      : new AudioBufferSourceNode(ctx, { buffer, loop: true, playbackRate: this.rate });
    this.voice = new GainNode(ctx);
    this.chan = new GainNode(ctx); // the mixer channel's volume / mute (1 = untouched)

    this.bass = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 200 });
    this.mid = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1000, Q: 1 });
    this.treble = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 4000 });
    this.lowpass = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.7 });
    this.dry = new GainNode(ctx);
    this.convolver = new ConvolverNode(ctx, { buffer: engine.impulse });
    this.wet = new GainNode(ctx);
    this.sourceGain = new GainNode(ctx, { gain: 0 });
    this.roomAmount = engine.roomAmount;
    this.roomSend = new GainNode(ctx, { gain: 0 }); // near sounds are drier, far ones roomier (roomSendScale)

    this.panner = new PannerNode(ctx, {
      panningModel: 'HRTF',
      distanceModel: 'inverse',
      refDistance: 1,
      maxDistance: 10,
      rolloffFactor: 1,
      coneInnerAngle: 360,
    });
    this.stereo = new StereoPannerNode(ctx);
    this.distGain = new GainNode(ctx);
    this.outGate = new GainNode(ctx, { gain: hear ? 1 : 0 }); // after the analyser: closed = visualize only, nothing is played
    this.attentionGain = new GainNode(ctx); // look to listen: faced sound up, others down
    this.outGate.connect(this.attentionGain);
    this.nearGain = new GainNode(ctx); // leaning in: extra loudness below 1 m (HRTF path only)

    // Speakers path: level by the sound's own distance, then 6 gains into the shared speaker buses.
    // The analyser and attention gain come BEFORE the 6 gains, because the shared speakers can't tell sounds apart.
    this.spkLevel = new GainNode(ctx);
    this.spkGains = engine.speakerBuses ? engine.speakerBuses.map((bus) => new GainNode(ctx, { gain: 0 })) : [];
    this.spkGains.forEach((g, i) => g.connect(engine.speakerBuses[i]));

    // read at ANALYSE_HZ (visual-only): the smoothing is per read, so it is raised to the power that keeps 0.6 at 60 reads a second
    this.analyser = new AnalyserNode(ctx, { fftSize: CONFIG.SOURCE_ANALYSER_FFT, smoothingTimeConstant: 0.6 ** (60 / CONFIG.PERF.ANALYSE_HZ) });
    this._buf = new Uint8Array(this.analyser.fftSize);
    this._lvl = 0;
    this._lvlAt = -Infinity;

    this.src.connect(this.voice).connect(this.chan).connect(this.bass).connect(this.mid).connect(this.treble).connect(this.lowpass);
    this.lowpass.connect(this.dry).connect(this.sourceGain);
    this.lowpass.connect(this.convolver).connect(this.wet).connect(this.sourceGain);
    this.stereo.connect(this.distGain).connect(this.analyser);
    this.panner.connect(this.nearGain).connect(this.analyser);
    this.analyser.connect(this.outGate);
    this.attentionGain.connect(engine.sourcesBus);
    this.sourceGain.connect(this.panner);
    this.sourceGain.connect(this.roomSend).connect(engine.roomBus);

    if (this.live) {
      // fade the stream in, so a loud tab never arrives with a bang
      this.voice.gain.setValueAtTime(0, startAt);
      this.voice.gain.linearRampToValueAtTime(CONFIG.LIVE.START_GAIN, startAt + CONFIG.LIVE.RAMP_S);
    } else {
      this.src.start(startAt, offset); // a clone starts part-way in, so it stays in time with the original
    }
    // Fade in so track start never clicks. (`silent`: stay at 0 until someone raises the gain, e.g. the First Night story.)
    if (silent) this.last.gain = 0;
    else this.sourceGain.gain.setTargetAtTime(1, startAt, 0.05);
  }

  _set(param, key, target, tc, now = this.ctx.currentTime) {
    if (this.last[key] !== undefined && Math.abs(this.last[key] - target) < EPS) return;
    this.last[key] = target;
    param.setTargetAtTime(target, now, tc);
  }

  /** Smooth position update (degrees / metres). The values are ROOM coordinates; the head pose is applied here. */
  setPosition(az, el, dist) {
    this.az = az;
    this.el = el;
    this.dist = dist;
    this._applyPosition(CONFIG.AUDIO_RAMP_TC_POS);
  }

  /** New head pose (or null). Re-aims the sound at the ears without moving it in the room. */
  applyPose(pose) {
    this.pose = isNeutral(pose) ? null : pose;
    this._applyPosition(CONFIG.HEAD.RAMP_TC);
  }

  /** Never sets `.value` directly: every change is a short ramp. */
  _applyPosition(tc) {
    const room = sphericalToCartesian(this.az, this.el, this.dist);
    const p = worldToHead(room, this.pose);
    if (this.panner.positionX) {
      this._set(this.panner.positionX, 'px', p.x, tc);
      this._set(this.panner.positionY, 'py', p.y, tc);
      this._set(this.panner.positionZ, 'pz', p.z, tc);
    } else {
      this.panner.setPosition(p.x, p.y, p.z);
    }
    this._set(this.stereo.pan, 'pan', stereoPan(p), tc);
    const d = Math.max(Math.hypot(p.x, p.y, p.z), CONFIG.HEAD.MIN_DIST);
    this._set(this.distGain.gain, 'dg', clamp(1 / d, 0, 1.5), tc);
    this._applySpeakers(tc);
    const h = CONFIG.HEAD;
    const near = this.pose ? nearGain(Math.hypot(p.x, p.y, p.z), this.dist, { min: h.NEAR_GAIN_MIN, max: h.NEAR_GAIN_MAX, minDist: h.MIN_DIST }) : 1;
    this._set(this.nearGain.gain, 'near', near, tc);
    this._applyRoomSend(tc);
  }

  /** Speakers path: loudness from the sound's own distance, direction from the room azimuth between the two nearest speakers. */
  _applySpeakers(tc) {
    if (!this.spkGains.length) return;
    this._set(this.spkLevel.gain, 'spkLevel', clamp(1 / Math.max(this.dist, CONFIG.HEAD.MIN_DIST), 0, 1.5), tc);
    speakerGains(this.az).forEach((g, i) => this._set(this.spkGains[i].gain, `spk${i}`, g, tc));
  }

  /** Look-to-listen level in dB (0 = off). Slow ramp so it never sounds like a switch. */
  setAttentionDb(db) {
    this._set(this.attentionGain.gain, 'att', Math.pow(10, db / 20), CONFIG.HEAD.ATTENTION.TC);
  }

  setRoomSend(amount) {
    this.roomAmount = amount;
    this._applyRoomSend(CONFIG.AUDIO_RAMP_TC_PARAM);
  }

  _applyRoomSend(tc) {
    this._set(this.roomSend.gain, 'room', this.hear ? this.roomAmount * CONFIG.HEAD.ROOM.SEND * roomSendScale(this.dist) : 0, tc);
  }

  setParam(key, v) {
    const tc = CONFIG.AUDIO_RAMP_TC_PARAM;
    switch (key) {
      case 'bass': this._set(this.bass.gain, key, v, tc); break;
      case 'mid': this._set(this.mid.gain, key, v, tc); break;
      case 'treble': this._set(this.treble.gain, key, v, tc); break;
      case 'pitch': this.pitchSt = v; this._applyRate(); break;
      case 'filter': this._set(this.lowpass.frequency, key, expMap(v, 200, 20000), tc); break;
      case 'reverb':
        this._set(this.wet.gain, 'wet', v, tc);
        this._set(this.dry.gain, 'dry', 1 - 0.5 * v, tc);
        break;
      case 'gain': this._set(this.sourceGain.gain, key, v, tc); break;
      default: break;
    }
  }

  /** Play it (true) or only show it (false). The analyser sits before the gate, so the visuals keep moving. Room echo follows. */
  setHear(on) {
    this.hear = on;
    this.outGate.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.03);
    this._applyRoomSend(CONFIG.AUDIO_RAMP_TC_PARAM);
  }

  /** Where this sound's playhead is now, in seconds of its own buffer. A live sound has none. */
  position(now = this.ctx.currentTime) {
    if (this.live) return 0;
    const dur = this.buffer.duration;
    const p = this.anchorPos + Math.max(0, now - this.anchorTime) * this.rate;
    return ((p % dur) + dur) % dur;
  }

  /** Playback rate = global speed × pitch. The position is re-anchored first, so it never jumps. */
  _applyRate() {
    if (this.live) return; // a stream plays at its own speed
    const target = this.speed * Math.pow(2, this.pitchSt / 12);
    if (Math.abs(target - this.rate) < EPS) return;
    const t = Math.max(this.ctx.currentTime, this.anchorTime); // a source that has not started yet is still at its anchor
    this.anchorPos = this.position(t);
    this.anchorTime = t;
    this.rate = target;
    this._set(this.src.playbackRate, 'rate', target, CONFIG.AUDIO_RAMP_TC_PARAM);
  }

  /** The deck's speed (0.5 to 2). */
  setSpeed(v) {
    this.speed = v;
    this._applyRate();
  }

  /** Channel volume 0..1.5 (0 = muted), smoothed. */
  setChannel(v) {
    this.chan.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  /**
   * Jumps to `offset` seconds into the buffer at context time `when`: a new source starts there and the old one fades
   * out over `fade` seconds, so there is no click. Used for seeking and for loop jumps.
   */
  restartAt(when, offset, fade = 0.03) {
    if (this.live) return; // nothing to jump to
    const dur = this.buffer.duration;
    const off = ((offset % dur) + dur) % dur;
    const old = this.src;
    const oldVoice = this.voice;
    const src = new AudioBufferSourceNode(this.ctx, { buffer: this.buffer, loop: true, playbackRate: this.rate });
    const voice = new GainNode(this.ctx, { gain: 0 });
    src.connect(voice).connect(this.chan);
    src.start(when, off);
    voice.gain.setValueAtTime(0, when);
    voice.gain.linearRampToValueAtTime(1, when + fade);
    oldVoice.gain.cancelScheduledValues(when);
    oldVoice.gain.setValueAtTime(1, when);
    oldVoice.gain.linearRampToValueAtTime(0, when + fade);
    old.stop(when + fade + 0.02);
    old.onended = () => { old.disconnect(); oldVoice.disconnect(); };
    this.src = src;
    this.voice = voice;
    this.anchorTime = when;
    this.anchorPos = off;
    this.last.rate = this.rate;
  }

  setSpatialMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this._route();
  }

  /** 'orbs' or 'speakers'. Speakers only apply in HRTF mode; plain stereo ignores them. */
  setOutput(output) {
    if (output === this.output) return;
    this.output = output;
    this._route();
  }

  /** Connects only the path in use, so the room send keeps running. */
  _route() {
    const want = this.mode === 'hrtf' && this.output === 'speakers' && this.spkGains.length ? 'spk' : this.mode;
    if (want === this.routed) return;
    const node = { hrtf: this.panner, stereo: this.stereo, spk: this.spkLevel };
    this.sourceGain.disconnect(node[this.routed]);
    this.sourceGain.connect(node[want]);
    if (this.routed === 'spk') {
      this.spkLevel.disconnect(this.analyser);
      this.spkLevel.disconnect(this.outGate);
      this.attentionGain.disconnect();
      this.analyser.connect(this.outGate);
      this.attentionGain.connect(this.engine.sourcesBus);
    }
    if (want === 'spk') {
      this.analyser.disconnect(this.outGate); // the meter is a side tap now
      this.attentionGain.disconnect();
      this.spkLevel.connect(this.analyser);
      this.spkLevel.connect(this.outGate);
      for (const g of this.spkGains) this.attentionGain.connect(g);
      this._applySpeakers(CONFIG.AUDIO_RAMP_TC_POS);
    }
    this.routed = want;
  }

  /** RMS level 0..1 for visual pulsing. Re-read at most CONFIG.PERF.ANALYSE_HZ times a second (audio time); the last value in between. */
  getLevel() {
    const t = this.ctx.currentTime;
    if (!analyseDue(t, this._lvlAt, CONFIG.PERF.ANALYSE_HZ)) return this._lvl;
    this._lvlAt = t;
    this._lvl = this._readLevel();
    return this._lvl;
  }

  _readLevel() {
    this.analyser.getByteTimeDomainData(this._buf);
    let sum = 0;
    for (let i = 0; i < this._buf.length; i++) {
      const v = (this._buf[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / this._buf.length);
  }

  stop(fadeSec = 0.2) {
    const now = this.ctx.currentTime;
    this.sourceGain.gain.cancelScheduledValues(now);
    this.sourceGain.gain.setTargetAtTime(0, now, fadeSec / 4);
    setTimeout(() => {
      try { this.src.stop(); } catch { /* already stopped */ }
      this.analyser.disconnect();
      this.attentionGain.disconnect();
      this.outGate.disconnect();
      this.sourceGain.disconnect();
      this.spkLevel.disconnect();
      for (const g of this.spkGains) g.disconnect();
      this.roomSend.disconnect();
      this.src.disconnect();
      this.voice.disconnect();
      this.chan.disconnect();
    }, fadeSec * 1000 + 100);
  }
}
