// What state is the webcam in? Drives the camera button in the toolbar.
// cameraStatus() is pure (tested); probeCamera() asks the browser what it knows without opening the camera.

/**
 * @param {{supported:boolean, hasDevice:boolean|null, permission:string|null, on:boolean, busy:boolean}} i
 *   hasDevice: null when unknown (browsers hide the device list until permission is given).
 *   permission: 'granted' | 'denied' | 'prompt' | null.
 * @returns {{state:'unsupported'|'blocked'|'none'|'ready'|'starting'|'on', label:string, title:string, canToggle:boolean}}
 */
export function cameraStatus({ supported, hasDevice, permission, on, busy }) {
  if (on) return { state: 'on', label: 'Camera on', title: 'Camera is in use. Click to turn it off.', canToggle: true };
  if (busy) return { state: 'starting', label: 'Starting…', title: 'Starting the camera…', canToggle: false };
  if (!supported) return { state: 'unsupported', label: 'No camera', title: 'This browser cannot use a camera here (it needs https or localhost).', canToggle: false };
  if (permission === 'denied') return { state: 'blocked', label: 'Blocked', title: 'Camera is blocked. Allow it in the address bar, then click to try again.', canToggle: true };
  if (hasDevice === false) return { state: 'none', label: 'No camera', title: 'No camera found. Plug one in, then click to try again.', canToggle: true };
  return { state: 'ready', label: 'Camera off', title: 'Camera is available. Click to turn it on for hand tracking.', canToggle: true };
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
