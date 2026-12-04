// The Room page (DJ_PLAN.md D5, D6): the listener figure's look now; the room style, colours and components next.
import { h, slider, toggle, chips, group, colorInput, button } from '../ui/dom.js';
import { SKINS } from '../state/djSettings.js';
import { SKIN } from '../visuals/three/listenerAvatar.js';

const SKIN_LABEL = { light: 'Light', warm: 'Warm', tan: 'Tan', brown: 'Brown', deep: 'Deep' };

export function roomFeature() {
  let dj;
  const ctl = {};

  function paint() {
    const l = dj.settings.room.listener;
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
      ctl.scale = slider({ label: 'Size', min: 1, max: 2.5, step: 0.05, value: 1.6, reset: 1.6, fmt: (v) => `${v.toFixed(2)}×`, title: 'How big the listener is in the 3D view', onInput: (v) => set({ scale: v }) });
      ctl.skin = chips({ label: 'Skin tone', options: SKINS.map((id) => ({ id, label: SKIN_LABEL[id], title: SKIN_LABEL[id] })), value: 'warm', onChange: (id) => set({ skin: id }) });
      ctl.phones = colorInput({ label: 'Headphones', value: '#3b4a8c', onInput: (v) => set({ phones: v }) });
      ctl.cue = toggle({ label: 'Show which way you face', title: 'A cone of light on the floor in front of the face', onChange: (on) => set({ faceCue: on }) });
      ctl.pip = toggle({ label: 'Small view of yourself when inside', title: 'A corner picture of the listener from the front, inside the room', onChange: (on) => set({ pip: on }) });

      const page = dj.drawer.addPage('room', 'Room');
      page.append(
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
      paint();
    },

    onSettings() { paint(); },
  };
}
