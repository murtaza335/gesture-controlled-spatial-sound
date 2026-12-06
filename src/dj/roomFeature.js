// The Room page (DJ_PLAN.md D5, D6): the listener figure's look now; the room style, colours and components next.
import { h, slider, toggle, chips, group, colorInput, button, fold } from '../ui/dom.js';
import { SKINS, STYLES, PALETTES, defaults } from '../state/djSettings.js';
import { STYLE_DEFS, PALETTE_COLORS, PALETTE_LABEL, COMPONENTS, componentsOn } from '../visuals/roomStyles.js';
import { LAYERS } from '../visuals/layerInfo.js';
import { SKIN } from '../visuals/three/listenerAvatar.js';

const SKIN_LABEL = { light: 'Light', warm: 'Warm', tan: 'Tan', brown: 'Brown', deep: 'Deep' };

export function roomFeature() {
  let dj;
  const ctl = {};
  const comps = new Map();
  const partLabel = Object.fromEntries(LAYERS.dj.map((l) => [l.id, l.label]));
  const setRoom = (patch) => dj.set({ room: patch });

  function paint() {
    const r = dj.settings.room;
    ctl.style.set(r.style);
    ctl.palette.set(r.palette);
    ctl.colorA.set(r.colorA);
    ctl.colorB.set(r.colorB);
    ctl.accent.set(r.accent);
    ctl.custom.hidden = r.palette !== 'custom';
    ctl.follow.set(r.followMusic);
    ctl.light.set(r.lightLevel);
    ctl.neon.set(r.neonLevel);
    ctl.haze.set(r.haze);
    ctl.floor.set(r.floor);
    ctl.crowd.set(r.crowd);
    ctl.screen.set(r.screenMode);
    const on = componentsOn(r);
    for (const [id, t] of comps) t.set(on[id]);
    const l = r.listener;
    ctl.scale.set(l.scale);
    ctl.skin.set(l.skin);
    ctl.phones.set(l.phones);
    ctl.cue.set(l.faceCue);
    ctl.pip.set(l.pip);
  }

  return {
    id: 'room',

    init(d) {
      dj = d;
      const set = (patch) => dj.set({ room: { listener: patch } });

      // style: also takes on that style's colour set and its own list of parts
      ctl.style = chips({
        label: 'Room style',
        options: STYLES.map((id) => ({ id, label: STYLE_DEFS[id].label })),
        value: 'neon',
        onChange: (id) => setRoom({ style: id, palette: STYLE_DEFS[id].palette, floor: 'auto', comp: { ...STYLE_DEFS[id].comp } }),
      });
      ctl.palette = chips({ label: 'Colours', options: PALETTES.map((id) => ({ id, label: PALETTE_LABEL[id], title: (PALETTE_COLORS[id] ?? []).join(' ') })), value: 'cyber', onChange: (id) => setRoom({ palette: id }) });
      ctl.colorA = colorInput({ label: 'Colour A', value: '#19e6ff', onInput: (v) => setRoom({ colorA: v }) });
      ctl.colorB = colorInput({ label: 'Colour B', value: '#ff26b3', onInput: (v) => setRoom({ colorB: v }) });
      ctl.accent = colorInput({ label: 'Accent', value: '#4dff59', onInput: (v) => setRoom({ accent: v }) });
      ctl.custom = h('div', { class: 'dj-stack' }, ctl.colorA.el, ctl.colorB.el, ctl.accent.el);
      ctl.follow = toggle({ label: 'Colours drift with the music', title: 'The room colours slowly turn round the colour wheel, faster when the mids are loud', onChange: (on) => setRoom({ followMusic: on }) });
      ctl.light = slider({ label: 'Lights', min: 0, max: 2, step: 0.05, value: 1, reset: 1, fmt: (v) => `${Math.round(v * 100)}%`, title: 'Brightness of the big coloured lights', onInput: (v) => setRoom({ lightLevel: v }) });
      ctl.neon = slider({ label: 'Neon glow', min: 0, max: 2, step: 0.05, value: 1, reset: 1, fmt: (v) => `${Math.round(v * 100)}%`, title: 'Strength of glowing strips, rims and lines', onInput: (v) => setRoom({ neonLevel: v }) });
      ctl.haze = slider({ label: 'Haze', min: 0, max: 2, step: 0.05, value: 1, reset: 1, fmt: (v) => `${Math.round(v * 100)}%`, title: 'How thick the smoke is', onInput: (v) => setRoom({ haze: v }) });
      ctl.floor = chips({ label: 'Floor', options: [{ id: 'auto', label: 'Auto' }, { id: 'tiles', label: 'Tiles' }, { id: 'grid', label: 'Grid' }, { id: 'lit', label: 'Lit' }, { id: 'plain', label: 'Plain' }], value: 'auto', onChange: (id) => setRoom({ floor: id }) });
      ctl.crowd = slider({ label: 'Crowd size', min: 0, max: 1, step: 0.05, value: 0.6, reset: 0.6, fmt: (v) => `${Math.round(v * 90)} people`, title: 'How many dancers (needs the Crowd part switched on)', onInput: (v) => setRoom({ crowd: v }) });
      ctl.screen = chips({ label: 'Screen shows', options: [{ id: 'spectrum', label: 'Bars' }, { id: 'wave', label: 'Wave' }, { id: 'pattern', label: 'Pattern' }], value: 'spectrum', onChange: (id) => setRoom({ screenMode: id }) });
      const partsBox = h('div', { class: 'dj-stack' });
      for (const id of COMPONENTS) {
        const t = toggle({ label: partLabel[id] ?? id, onChange: (on) => setRoom({ comp: { [id]: on } }) });
        comps.set(id, t);
        partsBox.append(t.el);
      }
      ctl.scale = slider({ label: 'Size', min: 1, max: 2.5, step: 0.05, value: 1.6, reset: 1.6, fmt: (v) => `${v.toFixed(2)}×`, title: 'How big the listener is in the 3D view', onInput: (v) => set({ scale: v }) });
      ctl.skin = chips({ label: 'Skin tone', options: SKINS.map((id) => ({ id, label: SKIN_LABEL[id], title: SKIN_LABEL[id] })), value: 'warm', onChange: (id) => set({ skin: id }) });
      ctl.phones = colorInput({ label: 'Headphones', value: '#3b4a8c', onInput: (v) => set({ phones: v }) });
      ctl.cue = toggle({ label: 'Show which way you face', title: 'A cone of light on the floor in front of the face', onChange: (on) => set({ faceCue: on }) });
      ctl.pip = toggle({ label: 'Small view of yourself when inside', title: 'A corner picture of the listener from the front, inside the room', onChange: (on) => set({ pip: on }) });

      const page = dj.drawer.addPage('room', 'Room');
      // the everyday look stays on top: the style, and the colours one fold away
      page.append(
        group('Room style', '', ctl.style.el),
        fold('Colours', { key: 'room.colours', open: false }, ctl.palette.el, ctl.custom, ctl.follow.el).el,
      );
      // everything finer lives under "More room options"
      const more = dj.drawer.addPage('roomMore', 'More');
      more.append(
        group('Haze and floor', '',
          h('div', { class: 'dj-stack' }, ctl.haze.el, h('div', { class: 'dj-grid' }, h('span', { class: 'dj-label', text: 'Floor' }), ctl.floor.el))),
        h('hr', { class: 'dj-sep' }),
        group('Parts of the room', 'switch each on or off',
          h('div', { class: 'dj-stack' }, partsBox, ctl.crowd.el, h('div', { class: 'dj-grid' }, h('span', { class: 'dj-label', text: 'Screen' }), ctl.screen.el),
            h('p', { class: 'dj-note', text: 'The strobe is off unless you turn it on. It never flashes more than three times a second, and not at all with reduced motion.' }),
            button({ label: 'Reset room', onClick: () => { const { listener, ...look } = defaults().room; setRoom({ ...look, comp: { ...STYLE_DEFS.neon.comp } }); } }))),
        h('hr', { class: 'dj-sep' }),
        group('Listener', 'the head with headphones',
          h('div', { class: 'dj-stack' },
            ctl.scale.el,
            h('div', { class: 'dj-grid' }, h('span', { class: 'dj-label', text: 'Skin tone' }), ctl.skin.el),
            ctl.phones.el,
            ctl.cue.el,
            ctl.pip.el,
            h('p', { class: 'dj-note', text: 'The left cup glows with what your left ear hears, the right cup with your right.' }),
            button({ label: 'Reset listener', onClick: () => set({ scale: 1.6, skin: 'warm', phones: '#3b4a8c', faceCue: true, pip: false }) }))),
      );
      // how bright the room is lives at the top of Scene › Lights, next to how it reacts to the music
      const lightsPage = dj.drawer.addPage('roomLights', 'Lights');
      lightsPage.append(
        group('Brightness', 'the big coloured lights and the neon',
          h('div', { class: 'dj-stack' }, ctl.light.el, ctl.neon.el)),
        h('hr', { class: 'dj-sep' }),
      );
      paint();
    },

    onSettings() { paint(); },
  };
}
