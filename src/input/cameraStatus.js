// What state is the webcam in? Drives the camera button in the toolbar.
// cameraStatus() is pure (tested); probeCamera() asks the browser what it knows without opening the camera.

/**
 * @param {{supported:boolean, hasDevice:boolean|null, permission:string|null, on:boolean, busy:boolean, use?:'head'|'hands'}} i
 *   hasDevice: null when unknown (browsers hide the device list until permission is given).
 *   permission: 'granted' | 'denied' | 'prompt' | null.
 * @returns {{state:'unsupported'|'blocked'|'none'|'ready'|'starting'|'on', label:string, title:string, canToggle:boolean}}
 */
export function cameraStatus({ supported, hasDevice, permission, on, busy, use = 'hands' }) {
  if (on) {
    const title = use === 'head'
      ? 'The camera is following your head (hand gestures are paused). Click to turn the camera off and use the mouse.'
      : 'The camera is following your hands. Click to turn it off and use the mouse.';
    return { state: 'on', label: 'Camera on', title, canToggle: true };
  }
  if (busy) return { state: 'starting', label: 'Starting…', title: 'Starting the camera…', canToggle: false };
  if (!supported) return { state: 'unsupported', label: 'No camera', title: 'This browser cannot use a camera here (it needs https or localhost).', canToggle: false };
  if (permission === 'denied') return { state: 'blocked', label: 'Blocked', title: 'Camera is blocked. Allow it in the address bar, then click to try again.', canToggle: true };
  if (hasDevice === false) return { state: 'none', label: 'No camera', title: 'No camera found. Plug one in, then click to try again.', canToggle: true };
  return { state: 'ready', label: 'Camera off', title: 'Click to turn the camera on and control the sounds with your hands. The mouse keeps working.', canToggle: true };
}

/** Reads what the browser will tell us without opening the camera. Never throws. */
export async function probeCamera() {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  const supported = !!md?.getUserMedia;
  let hasDevice = null;
  let permission = null;
  try {
    if (md?.enumerateDevices) {
      const list = await md.enumerateDevices();
      const cams = list.filter((d) => d.kind === 'videoinput');
      // before permission is given some browsers return no video entries even when a camera exists
      hasDevice = cams.length ? true : null;
      if (!cams.length && list.length && list.every((d) => d.label)) hasDevice = false;
    }
  } catch { /* unknown */ }
  try {
    const p = await navigator.permissions?.query({ name: 'camera' });
    permission = p?.state ?? null;
  } catch { /* not supported in this browser */ }
  return { supported, hasDevice, permission };
}

/**
 * The line on the camera preview: what the camera is doing for you right now.
 * @param {{inputMode:'camera'|'mouse', headOn:boolean}} s
 */
export function cameraUseLabel({ inputMode, headOn }) {
  if (headOn) return 'Head tracking · hands paused';
  return inputMode === 'camera' ? 'Hands · mouse works too' : 'Mouse mode';
}
