import { PARAMS, PARAM_KEYS } from '../audio/params.js';

const BY_FINGERS = Object.fromEntries(PARAM_KEYS.filter((k) => PARAMS[k].fingers).map((k) => [PARAMS[k].fingers, k]));

const SHORTCUT_KEYS = new Set([...'pgjksmtzlinordvc', ' ', '<', '>', '[', ']', '=', ',', 'r']);

/** Global shortcuts. Ignored while typing in an input. `actions.state()` returns the store state. */
export function installKeyboard(actions) {
  window.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^Digit[1-5]$/.test(e.code) && actions.state().started) { // Alt+1…5: open a tool
      actions.openTool(Number(e.code.slice(5)) - 1);
      e.preventDefault();
      return;
    }
    const tag = e.target?.tagName;
    if (tag === 'TEXTAREA' || (tag === 'INPUT' && e.target.type !== 'range') || e.ctrlKey || e.metaKey || e.altKey) return;
    const st = actions.state();
    if (!st.started) return;
    if (e.shiftKey && /^Digit[123]$/.test(e.code)) { // Shift+1/2/3: kill low / mid / high
      actions.killBand(['low', 'mid', 'high'][Number(e.code.slice(5)) - 1]);
      e.preventDefault();
      return;
    }
    const key = e.key.toLowerCase();
    if (SHORTCUT_KEYS.has(key)) actions.trackShortcut?.(key === ' ' ? 'space' : key); // which shortcut, never what was typed elsewhere
    switch (key) {
      case 'p': actions.openMixer(); break;
      case ' ':
        if (tag === 'BUTTON' || tag === 'SELECT') return;
        e.preventDefault();
        actions.togglePlay();
        break;
      case 'g': actions.toggleSpin(); break;
      case 'j': actions.skip(-10); break;
      case 'k': actions.skip(10); break;
      case '<': actions.nudgeSpeed(-1); break;
      case '>': actions.nudgeSpeed(1); break;
      case '[': actions.changeTrack(-1); break;
      case ']': actions.changeTrack(1); break;
      case 's': actions.toggleSpatial(); break;
      case 'm': actions.toggleInput(); break;
      case 't': actions.toggleHead(); break;
      case 'z': actions.recentreHead(); break;
      case 'l': actions.toggleAttention(); break;
      case 'i': actions.toggleImmersive(); break;
      case 'n': actions.cycleWorld(); break;
      case 'o': actions.toggleOutput(); break;
      case '+':
      case '=': actions.cloneFocused(); break;
      case 'delete':
      case 'backspace':
        if (tag === 'BUTTON' || tag === 'SELECT') return;
        actions.removeFocused();
        break;
      case 'r': actions.toggleRecord(); break;
      case ',': actions.showSettings(); break;
      case 'd': actions.toggleDebug(); break;
      case 'v': actions.swapView(); break;
      case 'c': actions.startCalibration(); break;
      case 'a': actions.toggleA11y(); break;
      case 'x': actions.toggleScreenOff(); break;
      case 'f': if (!actions.fb('front')) actions.toggleWatch(); break; // F answers a front/back trial; otherwise it is Watch mode
      case 'b': actions.fb('back'); break;
      case 'enter':
        if (tag === 'BUTTON' || tag === 'SELECT') return;
        actions.giveUp();
        break;
      case 'escape':
        if (actions.skipStory()) break; // the first Esc ends First Night; a second one leaves immersive mode
        actions.stopIntro();
        actions.cancelCountdown();
        if (st.immersive) actions.setImmersive(false);
        if (st.watch) actions.setWatch(false);
        actions.cancelCalibration();
        actions.cancelStudy();
        break;
      case 'h':
      case '?': actions.showHelp(); break;
      case '1': case '2': case '3': case '4': case '5':
        if (st.inputMode !== 'mouse') actions.selectParam(BY_FINGERS[key]);
        break;
      case 'arrowup':
      case 'arrowdown': {
        if (tag === 'INPUT') return; // let a focused slider handle it
        e.preventDefault();
        const def = PARAMS[st.selectedParam];
        const f = st.sources.find((s) => s.id === st.focusedSourceId);
        if (f) actions.setParam(st.selectedParam, f.params[st.selectedParam] + (key === 'arrowup' ? 1 : -1) * def.step * (def.max - def.min > 5 ? 2 : 5));
        break;
      }
      case 'arrowleft':
      case 'arrowright': {
        if (tag === 'INPUT') return;
        e.preventDefault();
        const f = st.sources.find((s) => s.id === st.focusedSourceId);
        if (f) actions.setPosition(f.id, { az: f.az + (key === 'arrowright' ? 10 : -10) });
        break;
      }
      default: break;
    }
  });
}
