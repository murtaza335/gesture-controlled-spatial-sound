// The DJ effects chain for the whole mix (DJ_PLAN.md D7):
//   input ─┬─ direct ───────────────────────────────────────────────────────────────┬─ output
//          └─ EQ (3 bands + kills) → sweep filter → echo → flanger → stereo width ───┘
// When every setting is neutral the sound takes only the direct path (the chain is faded out), so untouched playback
// is exactly what it was before the mixer existed.
import { bandDb, filterFreqs, echoSeconds, widthMatrix, isNeutral, MAX_DELAY_S } from './mixMath.js';

const TC = 0.02; // seconds: smoothing for every change, so turning a knob never clicks

export function createMasterFx(ctx) {
  const input = new GainNode(ctx);
  const output = new GainNode(ctx);
  const direct = new GainNode(ctx, { gain: 1 });
  const chain = new GainNode(ctx, { gain: 0 });
  input.connect(direct).connect(output);
  input.connect(chain);

  const low = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 250 });
  const mid = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1000, Q: 0.6 });
  const high = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 3000 });
  const hp = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 10, Q: 0.707 });
  const lp = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.707 });
  chain.connect(low).connect(mid).connect(high).connect(hp).connect(lp);

  // echo: a send into a feedback delay, added back onto the signal
  const mixA = new GainNode(ctx);
  const echoSend = new GainNode(ctx, { gain: 0 });
  const delay = new DelayNode(ctx, { maxDelayTime: MAX_DELAY_S, delayTime: 0.375 });
  const feedback = new GainNode(ctx, { gain: 0.4 });
  lp.connect(mixA);
  lp.connect(echoSend).connect(delay).connect(mixA);
  delay.connect(feedback).connect(delay);

  // flanger: a very short delay swept by a slow oscillator
  const mixB = new GainNode(ctx);
  const flDelay = new DelayNode(ctx, { maxDelayTime: 0.02, delayTime: 0.003 });
  const flWet = new GainNode(ctx, { gain: 0 });
  const lfo = new OscillatorNode(ctx, { frequency: 0.4 });
  const lfoDepth = new GainNode(ctx, { gain: 0.001 });
  lfo.connect(lfoDepth).connect(flDelay.delayTime);
  lfo.start();
  mixA.connect(mixB);
  mixA.connect(flDelay).connect(flWet).connect(mixB);

  // width: a 2×2 mix of left and right
  const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
  const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
  const g = { ll: new GainNode(ctx), lr: new GainNode(ctx), rl: new GainNode(ctx), rr: new GainNode(ctx) };
  mixB.connect(split);
  split.connect(g.ll, 0); split.connect(g.lr, 0);
  split.connect(g.rl, 1); split.connect(g.rr, 1);
  g.ll.connect(merge, 0, 0); g.rl.connect(merge, 0, 0);
  g.lr.connect(merge, 0, 1); g.rr.connect(merge, 0, 1);
  merge.connect(output);
  // (the chain's output joins the direct path at `output`)
  // note: output also receives `direct`; only one of the two is audible at a time

  const set = (param, v) => param.setTargetAtTime(v, ctx.currentTime, TC);

  return {
    input,
    output,
    /** @param {object} mixer the `mixer` settings · @param {{bpm:number, speed:number}} tempo */
    apply(mixer, { bpm = 0, speed = 1 } = {}) {
      const neutral = isNeutral(mixer);
      set(direct.gain, neutral ? 1 : 0);
      set(chain.gain, neutral ? 0 : 1);
      low.gain.setTargetAtTime(bandDb(mixer, 'low'), ctx.currentTime, TC);
      mid.gain.setTargetAtTime(bandDb(mixer, 'mid'), ctx.currentTime, TC);
      high.gain.setTargetAtTime(bandDb(mixer, 'high'), ctx.currentTime, TC);
      const f = filterFreqs(mixer.filter);
      set(lp.frequency, f.lp);
      set(hp.frequency, f.hp);
      set(lp.Q, mixer.res);
      set(hp.Q, mixer.res);
      set(echoSend.gain, mixer.echoMix);
      set(delay.delayTime, echoSeconds({ beats: mixer.echoBeats, ms: mixer.echoMs, bpm, speed }));
      set(feedback.gain, mixer.echoFb);
      set(flWet.gain, mixer.flangMix);
      set(lfo.frequency, mixer.flangRate);
      set(lfoDepth.gain, 0.0015 * mixer.flangDepth);
      set(flDelay.delayTime, 0.0035);
      const w = widthMatrix(mixer.width);
      for (const k of Object.keys(g)) set(g[k].gain, w[k]);
    },
  };
}
