// What the visual code map shows: each screen, how to reach it, and the components on it.
//
// Component: [name, where, extra]
//   where   a CSS selector, or a box [left, top, width, height] in % of the picture (for things drawn on a canvas)
//   extra   { layout, does, color }: 'file|text to find' (or a list). The line is looked up, never typed by hand.
// Filled in automatically: the studio.html line of a '#id', its click handler in ui.js, the action in main.js, and the
// CSS rules that win for that element.

const UI = 'src/ui/ui.js|';
const MAIN = 'src/main.js|';
const ROOM = 'src/dj/roomFeature.js|';
const MIX = 'src/dj/mixerFeature.js|';
const SPIN = 'src/dj/spinFeature.js|';
const VIS = 'src/dj/visFeature.js|';
const LEG = 'src/dj/legendFeature.js|';
const DECK = 'src/dj/transportFeature.js|';
const WATCH = 'src/ui/watchMode.js|';
const S2D = 'src/visuals/stage2d.js|';
const S3D = 'src/visuals/scene3d.js|';
const DJW = 'src/visuals/three/worlds/djSpace.js|';
const LAKE = 'src/visuals/three/worlds/stillLake.js|';
const HALL = 'src/visuals/three/worlds/stoneHall.js|';
const AVATAR = 'src/visuals/three/listenerAvatar.js|';
const LAND = 'index.html|';
const HTML = 'studio.html|';

const HUES = 'src/visuals/sourceColors.js|const HUES';
const SLIDER_HANDLE = "src/ui/retro.css|.sl input[type='range']::-webkit-slider-thumb";

const byText = (sel, text) => `${sel} >> ${text}`; // "the one containing this text"

const openTool = (id) => async (p) => { await p.click(`.rail-btn:has-text("${id}")`); await p.mouse.move(700, 60); await p.waitForTimeout(700); };
const openSetup = (tab) => async (p) => {
  await p.click('#btnSettings');
  await p.click(`.dr-tab[data-tab="${tab}"]`);
  await p.evaluate(() => document.querySelectorAll('#drawer details').forEach((d) => { d.open = true; }));
  await p.waitForTimeout(700);
};
const bigWorld = (w) => async (p) => {
  await p.keyboard.press('v');
  await p.evaluate((m) => document.querySelector(`#worldSeg [data-mode="${m}"]`).click(), w);
  await p.waitForTimeout(6500);
};

const REACT = 'src/visuals/reactivity.js|export function';
const TOAST = UI + '  function toast(msg';
const CARD = UI + '  function card({';
const TIPS = 'src/ui/tips.js|';
const freeze = (p) => p.evaluate(() => { const real = window.setTimeout; window.setTimeout = (f, ms, ...a) => (ms >= 600 ? 0 : real(f, ms, ...a)); });
const PALETTE = "src/visuals/roomStyles.js|cyber: ['#19e6ff'";
const IN_ROOM = [ // the same in every 3D room
  ["Listener's head", [46.5, 47, 11.5, 23], { layout: AVATAR + '// ----- head: a lathe', does: AVATAR + 'function apply(', color: AVATAR + 'SKIN' }],
  ['Headphones', [47.3, 43, 11, 4], { layout: AVATAR + '// ----- headphones: band', does: AVATAR + 'function apply(', color: "src/state/djSettings.js|phones: color('" }],
  ['Sound object', [43.5, 43.5, 4.7, 6], { layout: 'src/visuals/three/soundObjects.js|function shellGeometry', does: S3D + 'function addNode', color: HUES }],
  ['Sound name label', [40.2, 38.5, 3.8, 3], { layout: S3D + '// 2D overlay: labels' }],
];

export const SCREENS = [
  {
    id: 'home', group: 'Landing page', title: 'Top of the page', url: '/', size: [1440, 900],
    items: [
      ['Top bar', '#topbar'],
      ['Brand name', '.brand', { layout: LAND + '<a class="brand"' }],
      ['Menu links', '.nav nav', { layout: LAND + '<nav aria-label="Main">' }],
      ['Hanging fringe', '#fringe', { does: LAND + "fr=document.getElementById('fringe')" }],
      ['Headline', '.hero h1', { layout: LAND + '<h1>SOUND<br>' }],
      ['"PLACE." in lime', '.hero h1 .l', { layout: LAND + '<h1>SOUND<br>' }],
      ['Sub-heading', '.hero .sub', { layout: LAND + '<p class="sub">' }],
      ['Open the studio button', '.hero .btn.lime', { layout: LAND + '<a class="btn lime"', does: LAND + '// Open the studio in this tab' }],
      ['Works with Spotify / YouTube', '.hero .conn', { layout: LAND + '<div class="cta conn">' }],
      ['CD case', '.case', { layout: LAND + '<div class="case">' }],
      ['CD', '.cd', { layout: LAND + '<div class="cd">' }],
      ['3D AUDIO sticker', '.sticker', { layout: LAND + '<div class="sticker">' }],
      ['Track list text', '.tracks', { layout: LAND + '<div class="tracks">' }],
      ['System sounds window', '.win.sys', { layout: LAND + '<div class="win sys">' }],
      ['Star', '.bigspark', { layout: LAND + '<svg class="spark bigspark"', color: LAND + '.spark{fill' }],
    ],
  },
  {
    id: 'home-waves', group: 'Landing page', title: 'Pinch, Move, Release', url: '/', size: [1440, 1000], scroll: '#waves',
    items: [
      ['Ribbons of light', '#waves svg', { layout: LAND + '<!-- ribbons of light -->', color: LAND + '<stop offset="0" stop-color="#ff9bb5"/>' }],
      ['"Pinch"', byText('#waves .word', 'Pinch'), { layout: LAND + '">Pinch</div>', color: LAND + '">Pinch</div>' }],
      ['"Move"', byText('#waves .word', 'Move'), { layout: LAND + '">Move</div>', color: LAND + '">Move</div>' }],
      ['"Release"', byText('#waves .word', 'Release'), { layout: LAND + '">Release</div>', color: LAND + '">Release</div>' }],
    ],
  },
  {
    id: 'home-poster', group: 'Landing page', title: 'Headphones poster', url: '/', size: [1440, 820], scroll: '#limezone',
    items: [
      ['Poster background', '#limezone', { color: LAND + '<div id="limezone"' }],
      ['"You deserve the beat"', '#limezone text', { layout: LAND + 'YOU DESERVE THE BEAT</textPath>', color: LAND + 'YOU DESERVE THE BEAT</textPath>' }],
      ['Headphone cup (left)', '#limezone rect[x="40"]', { layout: LAND + '<rect x="40" y="215"', color: LAND + '<rect x="40" y="215"' }],
      ['Headphone cup (right)', '#limezone rect[x="504"]', { layout: LAND + '<rect x="504" y="215"', color: LAND + '<rect x="504" y="215"' }],
      ['Vinyl record', '#limezone > div > svg > circle', { layout: LAND + '<circle cx="320" cy="350" r="150" fill="#1b1030"/>', color: LAND + '<circle cx="320" cy="350" r="150" fill="#1b1030"/>' }],
      ['Record label', '#limezone .disc circle[r="52"]', { layout: LAND + '<circle cx="320" cy="350" r="52" fill="#e24fc4"/>', color: LAND + '<circle cx="320" cy="350" r="52" fill="#e24fc4"/>' }],
    ],
  },
  {
    id: 'home-music', group: 'Landing page', title: 'Bring your own music', url: '/', size: [1440, 900], scroll: '#connect',
    items: [
      ['Heading', '#connect h2', { layout: LAND + '<h2 class="big">Bring your', color: LAND + '<h2 class="big">Bring your' }],
      ['Intro text', '#connect .lead', { layout: LAND + '<p class="lead">' }],
      ['Spotify card', '.card.sp', { layout: LAND + '<a class="card sp"' }],
      ['YouTube card', '.card.yt', { layout: LAND + '<a class="card yt"' }],
      ['Small print', '#connect .fine', { layout: LAND + '<p class="fine">' }],
    ],
  },
  {
    id: 'home-3d', group: 'Landing page', title: 'Your studio, in 3D', url: '/', size: [1440, 1000], scroll: '#screen',
    items: [
      ['Curved screen', '#screen .pano', { layout: LAND + '<div class="pano"', color: LAND + '<div class="pano"' }],
      ['Light beams', [38, 9, 25, 31], { layout: LAND + '<!-- light beams -->', color: LAND + '<!-- light beams -->' }],
      ['Bass / Mid / High meters', [38, 5.4, 24, 3.6], { layout: LAND + '<!-- meters -->', color: LAND + '<span style="color:#ffb25e">Bass' }],
      ['Waves of light', [1, 29, 23, 8], { layout: LAND + '<!-- waves of light -->', color: LAND + '<!-- waves of light -->' }],
      ['Sound label and dot', [36, 27.5, 4.5, 7], { layout: LAND + '<!-- sounds -->', color: LAND + '<!-- sounds -->' }],
      ['Listener', [44.5, 39, 11, 17], { layout: LAND + '<!-- listener, seen from behind -->', color: LAND + '<radialGradient id="hd"' }],
      ['Floor rings', [19, 40, 22, 17], { layout: LAND + '<!-- ripples -->', color: LAND + '<!-- ripples -->' }],
      ['Speaker (left)', '#screen .pano > div[style*="left:5%;top:16%"]', { layout: LAND + '<div style="position:absolute;left:5%;top:16%', color: LAND + 'border:3px solid #ff9bb5' }],
      ['Speaker (right)', '#screen .pano > div[style*="right:5%;top:16%"]', { layout: LAND + '<div style="position:absolute;right:5%;top:16%', color: LAND + 'border:3px solid #5ee0c8' }],
      ['Wall equaliser', '#screen .pano > div:has(> .xb)', { layout: LAND + '<!-- wall equaliser -->', color: LAND + '<div class="xb" style="flex:1;height:45%' }],
    ],
  },
  {
    id: 'home-end', group: 'Landing page', title: 'Headphones on', url: '/', size: [1440, 900], scroll: '.final',
    items: [
      ['Heading', '.final h2', { layout: LAND + '<h2>HEADPHONES ON.' }],
      ['Open the studio button', '.final .btn.lime', { layout: LAND + '<section class="final dark">', does: LAND + '// Open the studio in this tab' }],
      ['Usage stats checkbox', '.final label', { layout: LAND + 'id="anaOpt"', does: LAND + "anaOpt.addEventListener('change'" }],
      ['Rising and falling wave', '#wf', { does: LAND + '// Full-width rising and falling wave footer', color: LAND + "const stops = ['#f2d57a'" }],
    ],
  },

  {
    id: 'studio', group: 'Studio', title: 'Main screen (2D map)', url: '/studio.html', size: [1440, 900],
    items: [
      ['Top bar', '#toolbar'],
      ['Brand name', '.tb-brand', { layout: HTML + 'class="tb-brand"' }],
      ['Previous track', '#btnPrev'], ['Track menu', '#trackSelect', { does: [UI + 'els.trackSelect.addEventListener', MAIN + '  setTrack(i', 'src/audio/engine.js|buildDemoBand(), '] }], ['Next track', '#btnNext'],
      ['Add your own file', '#btnUpload', { does: [UI + "els.fileInput.addEventListener('change'", MAIN + '  async upload(file)'] }],
      ['Play / Pause', '#btnPlay', { does: [UI + 'els.btnPlay.addEventListener', MAIN + '  async togglePlay()'] }],
      ['Record', '#btnRecord'],
      ['Camera button', '#btnCam', { does: [MAIN + "camBtn?.addEventListener('click'", MAIN + '  async toggleCamera()', MAIN + 'function renderCam()'] }],
      ['Watch button', '#btnWatch'], ['Help button', '#btnHelp', { does: UI + 'function showHelp' }],
      ['Play from Spotify / YouTube', '#btnLiveCta'],
      ['Tool rail', '#rail', { does: 'src/ui/toolPanels.js|export const TOOLS' }],
      ...['Sounds', 'Move', 'Mix', 'Scene', 'Lights'].map((t) => [`${t} tool button`, `.rail-btn:has-text("${t}")`, { layout: `src/ui/toolPanels.js|label: '${t}'`, does: 'src/ui/toolPanels.js|export function createToolPanels' }]),
      ['2D map', '#stage', { does: [S2D + 'export function createStage', 'src/input/mouseSimulator.js|export function createMouseSimulator'], color: [S2D + "'rgba(228,255,79,0.30)'", 'src/ui/layout.css|.main { grid-area'] }],
      ...[['Lead', [14.5, 32, 7.5, 13]], ['Bass', [29, 45, 8, 13]], ['Drums', [48, 42, 9, 16]], ['Pad', [78, 45, 8.5, 13]]].map(([t, box]) => [`Sound ball: ${t}`, box, { layout: S2D + '  function radiusFor', does: ['src/controller/controller.js|export function createController', S2D + 'export function createStage'], color: [HUES, 'src/visuals/sourceColors.js|return `hsla('] }]),
      ['Pointer / hand cursor', [46.5, 62, 8, 11], { layout: S2D + 'ctx.strokeStyle = `rgba(90,169,255,${a})`', color: S2D + 'ctx.strokeStyle = `rgba(90,169,255,${a})`' }],
      ['Left / Front / Right labels', '.stage-legend', { layout: HTML + 'class="stage-legend"' }],
      ['3D view (small)', '#sceneWrap', { does: S3D + 'export async function createScene3d' }],
      ['Swap view', '#btnSwapB'],
      ['Camera card', '#camCard', { does: 'src/input/camera.js|export async function startCamera' }],
      ['Hand skeleton', [87.5, 17.5, 6, 8], { layout: HTML + 'id="overlay"', does: 'src/visuals/overlay2d.js|export function createOverlay', color: 'src/visuals/overlay2d.js|const COLOR_TOKEN' }],
      ['Tone bubble', '#toneBubble', { does: 'src/ui/toneFlyout.js|export function createToneFlyout' }],
      ['Setup bubble', '#btnSettings', { does: UI + 'function showSettings(' }],
      ['Deck', '#deck', { does: 'src/ui/deck.js|const head = h(' }],
      ['Show / hide deck', '.deck-fold', { layout: 'src/ui/deck.js|const toggleBtn' }],
      ['Back 10 seconds', '.deck-skip >> nth=0', { layout: DECK + 'els.back = button', does: 'src/audio/engine.js|seek(' }],
      ['Forward 10 seconds', '.deck-skip >> nth=1', { layout: DECK + 'els.fwd = button', does: 'src/audio/engine.js|seek(' }],
      ['Timeline', '.deck-track', { layout: DECK + 'els.line = h(', color: 'src/ui/dj.css|.deck-line {' }],
      ['Loop A–B', '.deck-loopbox', { layout: DECK + 'els.btnA = button', color: 'src/ui/dj.css|.deck-loop.on' }],
      ['Speed', '.deck-knobs .sl', { layout: DECK + 'speedCtl = slider(', color: SLIDER_HANDLE }],
      ['Waveform', '#wave', { does: 'src/visuals/scope.js|export function createScope', color: "src/visuals/scope.js|grad.addColorStop(0, '#e4ff4f')" }],
      ['Spectrum', '#spectrum', { does: 'src/visuals/scope.js|export function createScope', color: 'src/visuals/scope.js|sctx.fillStyle = `hsl(' }],
    ],
  },
  {
    id: 'sounds', group: 'Tool panels (left)', title: 'Sounds', url: '/studio.html', size: [1440, 900], clip: '#toolPanel', setup: openTool('Sounds'),
    items: [
      ['Panel', '#toolPanel', { does: 'src/ui/toolPanels.js|export function createToolPanels' }],
      ['Title and intro', '[data-tool="sounds"] .tool-head', { layout: HTML + 'id="th-sounds"' }],
      ['Sound row (picked)', '.source.focused', { layout: UI + '  function renderSources()', does: UI + '  function renderSources()' }],
      ['Sound row', '.source:not(.focused)', { layout: UI + '  function renderSources()', does: UI + '  function renderSources()' }],
      ['Colour dot', '.source.focused .swatch', { layout: UI + '  function renderSources()', color: HUES }],
      ['Copy sound', '#btnCloneSound', { does: 'src/controller/controller.js|cloneSource' }],
      ['Add a file', '#btnAddFile', { does: MAIN + '  async upload(file)' }],
      ['Listen to a tab', '#btnListenTab'],
    ],
  },
  {
    id: 'move', group: 'Tool panels (left)', title: 'Move', url: '/studio.html', size: [1440, 900], clip: '#toolPanel',
    setup: async (p) => { await openTool('Move')(p); await p.click('[data-tool="move"] .toggle >> nth=0'); await p.waitForTimeout(600); },
    items: [
      ['Title and intro', '#th-move'],
      ['Auto-orbit switch', '[data-tool="move"] .toggle:has-text("Auto-orbit")', { layout: SPIN + "label: 'Auto-orbit'", does: SPIN + 'function toggleSpin' }],
      ['Direction', '[data-tool="move"] .field:has-text("Direction")', { layout: SPIN + "label: 'Direction'", does: 'src/mapping/spin.js|export function targetDegPerSec', color: 'src/ui/retro.css|.dj-chip.on' }],
      ['Rate', '[data-tool="move"] .sl', { layout: SPIN + "label: 'Rate'", does: ['src/config.js|LAP_MIN_S', 'src/mapping/spin.js|export function lapSeconds'], color: SLIDER_HANDLE }],
      ['Which sounds orbit', '[data-tool="move"] .field:has-text("Sources")', { layout: SPIN + "label: 'Sources'", does: 'src/mapping/spin.js|export function spinnerIds', color: 'src/ui/retro.css|.dj-chip.on' }],
      ['Rise and fall', '.toggle:has-text("Rise and fall")', { layout: SPIN + "label: 'Rise and fall'", does: 'src/mapping/spin.js|export function waveOffsets' }],
      ['Move in and out', '.toggle:has-text("Move in and out")', { layout: SPIN + "label: 'Move in and out'", does: 'src/mapping/spin.js|export function waveOffsets' }],
      ['Orbit while paused', '.toggle:has-text("Orbit while paused")', { layout: SPIN + "label: 'Orbit while paused'", does: SPIN + 'const holdPaused' }],
      ['Spread evenly', '.btn:has-text("Spread evenly")', { layout: SPIN + "label: 'Spread evenly'", does: SPIN + 'function spread()' }],
    ],
  },
  {
    id: 'mix', group: 'Tool panels (left)', title: 'Mix', url: '/studio.html', size: [1440, 1900], clip: '#toolPanel',
    setup: async (p) => { await openTool('Mix')(p); await p.evaluate(() => document.querySelectorAll('[data-tool="mix"] details').forEach((d) => { d.open = true; })); await p.waitForTimeout(500); },
    items: [
      ['Title and intro', '#th-mix'],
      ['Master meter', '.master-meter', { layout: MIX + "class: 'master-meter'", does: MIX + 'ctl.meter.parentElement' }],
      ...['EQ', 'Filter', 'Echo', 'Flanger', 'Stereo', 'Tempo and cues', 'Saved mixes'].map((t) => [`${t} section`, `[data-tool="mix"] .fold:has(.fold-title:text-is("${t}"))`, { layout: MIX + `fold('${t}'`, does: ['src/audio/masterFx.js|export function createMasterFx', 'src/ui/dom.js|export function fold('] }]),
      ['Kill low / mid / high', '.kill-row', { layout: MIX + 'const killRow', does: MIX + 'function kill(' }],
      ['Tap tempo and reset', '[data-tool="mix"] .field:has-text("Tap")', { layout: MIX + "field('Tempo'", does: 'src/audio/mixMath.js|export function tapTempo' }],
      ['Beat jump', '[data-tool="mix"] .field:has-text("Beat jump")', { layout: MIX + "field('Beat jump'", does: 'src/audio/mixMath.js|export function beatJumpTo' }],
      ['Hot cues', '[data-tool="mix"] .field:has-text("Hot cues")', { layout: MIX + "field('Hot cues'", does: 'src/audio/mixMath.js|export function cueAction' }],
      ['Original sound', '.original-btn', { layout: MIX + "label: '↺ Original sound'", does: MAIN + '  resetSound() {' }],
      ['Mix presets', '.mix-presets', { layout: MIX + "label: 'Mix presets'", does: 'src/dj/mixPresets.js|export const MIX_PRESETS', color: 'src/ui/retro.css|.dj-chip.on' }],
    ],
  },
  {
    id: 'scene', group: 'Tool panels (left)', title: 'Scene', url: '/studio.html', size: [1440, 2700], clip: '#toolPanel',
    setup: async (p) => { await openTool('Scene')(p); await p.evaluate(() => document.querySelectorAll('[data-tool="scene"] details').forEach((d) => { d.open = true; })); await p.waitForTimeout(500); },
    items: [
      ['Title and intro', '#th-scene'],
      ['Outside / Inside', '#camSeg', { color: 'src/ui/retro.css|.seg-thumb { background' }],
      ['DJ Space card', '.world-card[data-mode="dj"]', { layout: HTML + 'wc-dj', does: MAIN + '  setWorld(w', color: 'src/ui/layout.css|.wc-dj' }],
      ['Still Lake card', '.world-card[data-mode="lake"]', { layout: HTML + 'wc-lake', does: MAIN + '  setWorld(w', color: 'src/ui/layout.css|.wc-lake' }],
      ['Stone Hall card', '.world-card[data-mode="hall"]', { layout: HTML + 'wc-hall', does: MAIN + '  setWorld(w', color: 'src/ui/layout.css|.wc-hall' }],
      ['Room echo', '.head-room', { layout: HTML + 'id="roomAmount"', does: [UI + "$('roomAmount').addEventListener", MAIN + '  setRoom(v)', 'src/audio/room.js|ROOMS'], color: SLIDER_HANDLE }],
      ['Room style', '[aria-label="Room style"]', { layout: ROOM + "label: 'Room style'", does: 'src/visuals/roomStyles.js|STYLE_DEFS' , color: 'src/ui/retro.css|.dj-chip.on' }],
      ['Room colours', '[aria-label="Colours"]', { layout: ROOM + "label: 'Colours'", color: ["src/visuals/roomStyles.js|cyber: ['#19e6ff'", 'src/ui/retro.css|.dj-chip.on'] }],
      ['Colours drift with the music', '.toggle:has-text("Colours drift")', { layout: ROOM + "label: 'Colours drift with the music'", does: DJW + 'function setHue' }],
      ['Haze', '.sl:has-text("Haze")', { layout: ROOM + "label: 'Haze'", does: DJW + '// ----- haze -----', color: SLIDER_HANDLE }],
      ['Floor', '[aria-label="Floor"]', { layout: ROOM + "label: 'Floor'", does: DJW + 'const FLOOR_FRAG' }],
      ['Parts of the room', '.group:has(> .group-label:has-text("Parts of the room")) .dj-stack .dj-stack', { layout: ROOM + 'const partsBox', does: 'src/visuals/layerInfo.js|LAYERS' }],
      ['Crowd size', '.sl:has-text("Crowd size")', { layout: ROOM + "label: 'Crowd size'", does: DJW + '// ----- the crowd', color: SLIDER_HANDLE }],
      ['Screen shows', '[aria-label="Screen shows"]', { layout: ROOM + "label: 'Screen shows'", does: DJW + '// ----- LED screen' }],
      ['Reset room', '.btn:has-text("Reset room")', { layout: ROOM + "label: 'Reset room'" }],
      ['Listener size', '[data-tool="scene"] .sl:has-text("Size"):not(:has-text("Crowd"))', { layout: ROOM + "label: 'Size'", does: AVATAR + 'function apply(', color: SLIDER_HANDLE }],
      ['Skin tone', '[aria-label="Skin tone"]', { layout: ROOM + "label: 'Skin tone'", color: AVATAR + 'SKIN' }],
      ['Headphones colour', '.dj-color:has-text("Headphones")', { layout: ROOM + "label: 'Headphones'", color: "src/state/djSettings.js|phones: color('", does: AVATAR + 'function apply(' }],
      ['Show which way you face', '.toggle:has-text("Show which way")', { layout: ROOM + "label: 'Show which way you face'", does: AVATAR + '// ----- on the floor' }],
      ['Small view of yourself', '.toggle:has-text("Small view of yourself")', { layout: ROOM + "label: 'Small view of yourself", does: S3D + 'function drawPip' }],
      ['Reset listener', '.btn:has-text("Reset listener")', { layout: ROOM + "label: 'Reset listener'" }],
    ],
  },
  {
    id: 'lights', group: 'Tool panels (left)', title: 'Lights', url: '/studio.html', size: [1440, 2700], clip: '#toolPanel',
    setup: async (p) => { await openTool('Lights')(p); await p.evaluate(() => document.querySelectorAll('[data-tool="lights"] details').forEach((d) => { d.open = true; })); await p.waitForTimeout(500); },
    items: [
      ['Title and intro', '#th-lights'],
      ['Lights brightness', '[data-tool="lights"] .sl:has-text("Lights")', { layout: ROOM + "label: 'Lights'", does: DJW + 'function applyVis', color: SLIDER_HANDLE }],
      ['Neon glow', '.sl:has-text("Neon glow")', { layout: ROOM + "label: 'Neon glow'", does: DJW + 'function applyVis', color: SLIDER_HANDLE }],
      ['"What is what" row', '.lg-row >> nth=0', { layout: LEG + "const row = h(", does: 'src/visuals/layerInfo.js|LAYERS', color: 'src/visuals/layerInfo.js|DRIVERS' }],
      ['Find button', '.lg-find >> nth=0', { layout: LEG + "label: 'Find'", does: LEG + 'findFor' }],
      ['Show all', '.btn:has-text("Show all")', { layout: LEG + "label: 'Show all'" }],
      ['Bass ends', '.sl:has-text("Bass ends")', { layout: LEG + "label: 'Bass ends'", color: SLIDER_HANDLE }],
      ['High starts', '.sl:has-text("High starts")', { layout: LEG + "label: 'High starts'", color: SLIDER_HANDLE }],
      ['Meters on the 3D view', '.toggle:has-text("Show Bass / Mid")', { layout: LEG + "label: 'Show Bass / Mid / High", does: LEG + "class: 'mini-legend'" }],
      ['Response section', '[data-fold="lights.response"]', { layout: VIS + "fold('Response'", does: REACT }],
      ['Band response section', '[data-fold="lights.trim"]', { layout: VIS + "fold('Band response'", does: REACT }],
    ],
  },
  {
    id: 'tone', group: 'Tone and Setup (right)', title: 'Tone sliders', url: '/studio.html', size: [1440, 900],
    setup: async (p) => { await p.click('#toneBubble'); await p.waitForFunction(() => document.querySelector('#panel').getBoundingClientRect().right <= innerWidth + 1); await p.waitForTimeout(700); },
    items: [
      ['Tone panel', '#panel', { does: 'src/ui/toneFlyout.js|export function createToneFlyout' }],
      ['Panel label', '#panel .group-label', { layout: HTML + '<div class="group-label">Tone' }],
      ...[['Bass', 'bass'], ['Treble', 'treble'], ['Pitch', 'pitch'], ['Filter', 'filter'], ['Reverb', 'reverb'], ['Mid', 'mid'], ['Volume', 'gain']].map(([t, k]) => [`${t} slider`, `#sliders .sl:has(label:text-is("${t}"))`, { layout: `src/audio/params.js|  ${k}: {`, does: [UI + '  function buildSliders()', 'src/audio/soundSource.js|setParam'], color: SLIDER_HANDLE }]),
      ['Tone bubble', '#toneBubble', { does: 'src/ui/toneFlyout.js|export function createToneFlyout' }],
    ],
  },
  {
    id: 'setup-control', group: 'Tone and Setup (right)', title: 'Setup: Control', url: '/studio.html', size: [1440, 1000], clip: '#drawer', setup: openSetup('control'),
    items: [
      ['Setup title', '.dr-head', { layout: HTML + 'class="dr-head"' }], ['Close', '#drawerClose'],
      ...[['Control', 'control'], ['Sound', 'hear'], ['Look', 'look'], ['More', 'access']].map(([t, k]) => [`${t} tab`, `.dr-tab[data-tab="${k}"]`, { layout: HTML + `role="tab" data-tab="${k}"`, does: UI + 'function showSettingsTab' }]),
      ['Mouse / Hands', '#inputSeg', { does: [UI + 'els.inputSeg.addEventListener', MAIN + '  setInputMode(mode'], color: 'src/ui/retro.css|.seg-thumb { background' }],
      ['Sounds stay in the room', '#tglHead'], ['Recentre', '#btnHeadCentre'], ['Head tracking status', '#headStatus', { does: UI + 'function renderHead' }],
      ['Enter immersive mode', '#btnImmersive'], ['Calibrate', '#btnCalibrate'], ['Reset calibration', '#btnCalibReset'],
    ],
  },
  {
    id: 'setup-sound', group: 'Tone and Setup (right)', title: 'Setup: Sound', url: '/studio.html', size: [1440, 900], clip: '#drawer', setup: openSetup('hear'),
    items: [
      ['Headphones / Speakers', '#spatialSeg', { does: [UI + 'els.spatialSeg.addEventListener', MAIN + '  setSpatialMode(mode)'], color: 'src/ui/retro.css|.seg-thumb { background' }],
      ['Each sound / Club speakers', '#outputSeg', { does: [UI + 'els.outputSeg.addEventListener', MAIN + '  setOutput(mode)'], color: 'src/ui/retro.css|.seg-thumb { background' }],
      ['Look to listen', '#tglAttention'],
    ],
  },
  {
    id: 'setup-look', group: 'Tone and Setup (right)', title: 'Setup: Look', url: '/studio.html', size: [1440, 900], clip: '#drawer', setup: openSetup('look'),
    items: [
      ['Full 3D / Light', '#qualitySeg', { does: MAIN + '  setQuality(q', color: 'src/ui/retro.css|.seg-thumb { background' }],
      ['Detail', '#detailSeg', { does: [MAIN + '  setDetail(mode)', 'src/visuals/qualityGovernor.js|export function createQualityGovernor'], color: 'src/ui/retro.css|.seg-thumb { background' }],
      ['Demo labels', '#tglHud', { does: [MAIN + "$('tglHud').addEventListener", 'src/ui/demoHud.js|export function createDemoHud'] }],
    ],
  },
  {
    id: 'setup-more', group: 'Tone and Setup (right)', title: 'Setup: More', url: '/studio.html', size: [1440, 1100], clip: '#drawer', setup: openSetup('access'),
    items: [
      ['Audio cues and speech', '#tglA11y', { does: MAIN + '  toggleA11y()' }], ['Screen off', '#tglScreen', { does: MAIN + '  toggleScreenOff()' }],
      ['Quick tour', '#btnTour', { does: 'src/ui/tour.js|tourSteps' }], ['Shortcuts', '#btnHelpKeys', { does: 'src/ui/keyboard.js|export function installKeyboard' }],
      ['Head intro', '#btnIntro'], ['First Night', '#btnStory'],
      ['Usage stats checkbox', 'label:has(#anaOpt)', { layout: HTML + 'id="anaOpt"', does: MAIN + "anaOpt.addEventListener('change'" }],
      ['Recording options', '#recordGroup', { does: UI + 'function renderRecording' }],
    ],
  },

  {
    id: 'dj', group: '3D worlds', title: 'DJ Space', url: '/studio.html', size: [1440, 900], setup: bigWorld('dj'), canvas: true,
    items: [
      ['3D view', '#scene3d', { does: S3D + 'export async function createScene3d', color: PALETTE }],
      ['2D map (small)', '#stageWrap'], ['Swap view', '#btnSwapA'],
      ['Speaker (left)', [32, 14, 8, 19], { layout: DJW + '// ----- speakers -----', does: DJW + 'function pump(', color: DJW + 'function recolor(tint)' }],
      ['Speaker (right)', [62.5, 14, 6, 19], { layout: DJW + '// ----- speakers -----', does: DJW + 'function pump(', color: DJW + 'function recolor(tint)' }],
      ['DJ booth', [41.5, 26, 19, 8.5], { layout: DJW + '// ----- stage + booth -----' }],
      ['Spectrum wall', [28, 9, 43, 22], { layout: DJW + '// ----- spectrum wall', color: PALETTE }],
      ['Laser', [24.5, 8.5, 2, 26], { layout: DJW + '// ----- lasers from the ceiling', color: PALETTE }],
      ['Wave rings', [14, 33, 20, 15], { layout: DJW + '// wave rings: a pool', color: PALETTE }],
      ['Waveform ribbon', [6, 49, 38, 10], { layout: DJW + '// ----- waveform ribbons -----', does: DJW + 'function updateRibbons', color: PALETTE }],
      ['Floor', [6, 66, 25, 13], { layout: DJW + 'const FLOOR_FRAG', color: PALETTE }],
      ...IN_ROOM,
    ],
  },
  {
    id: 'lake', group: '3D worlds', title: 'Still Lake', url: '/studio.html', size: [1440, 900], setup: bigWorld('lake'), canvas: true,
    items: [['3D view', '#scene3d', { does: S3D + 'export async function createScene3d', color: LAKE + 'const HORIZON' }],
      ['Sky and stars', [5.3, 8, 78, 5], { layout: LAKE + '// stars: only', color: LAKE + 'const ZENITH' }],
      ['Hills', [5.3, 13, 78, 7.5], { layout: LAKE + '// hills: two ranges', color: LAKE + '// hills: two ranges' }],
      ['Water', [5.3, 21, 78, 13], { layout: LAKE + 'const FLOOR_FRAG', color: LAKE + '// faint sky reflection' }],
      ['Ripples', [24, 62, 17, 15], { layout: LAKE + 'const FLOOR_FRAG' }],
      ['Frequency ring', [42.5, 51, 20.5, 26], { layout: S3D + '// frequency ring (outside view only)' }],
      ...IN_ROOM],
  },
  {
    id: 'hall', group: '3D worlds', title: 'Stone Hall', url: '/studio.html', size: [1440, 900], setup: bigWorld('hall'), canvas: true,
    items: [['3D view', '#scene3d', { does: S3D + 'export async function createScene3d', color: HALL + 'const WARM' }],
      ['Columns', [5.3, 8, 14.5, 52], { layout: HALL + '// columns: two rows', color: HALL + '// columns: two rows' }],
      ['Light shafts', [38, 8, 14, 12], { layout: HALL + '// light shafts:', color: HALL + 'const WARM' }],
      ['Walls', [20, 13, 8, 15], { layout: HALL + 'const SHELL_FRAG', color: HALL + 'const SHELL_FRAG' }],
      ['Stone floor', [11, 60, 28, 19], { layout: HALL + '// stone slabs', color: HALL + '// stone slabs' }],
      ['Dark red runner', [39, 71, 27, 8], { layout: HALL + '// a darker runner', color: HALL + '// a darker runner' }],
      ...IN_ROOM],
  },
  {
    id: 'watch', group: '3D worlds', title: 'Watch mode', url: '/studio.html', size: [1440, 900],
    setup: async (p) => { await p.keyboard.press('f'); await p.waitForTimeout(2500); await p.mouse.move(700, 400); await p.mouse.move(720, 420); await p.waitForTimeout(500); },
    items: [
      ['3D room', '#scene3d', { does: MAIN + '  async setWatch(on)', color: PALETTE }],
      ['Leave Watch mode', '.wm-leave', { layout: WATCH + 'const leave', does: MAIN + '  async setWatch(on)' }],
      ['Bass / Mid / High meters', '.wm-meters', { layout: WATCH + 'const meterBox' }],
      ['Control island', '.wm-island', { layout: WATCH + 'const island' }],
      ['Play button', '.wm-play', { layout: WATCH + 'wm-play', does: MAIN + '  async togglePlay()' }],
      ['Track name and time', '.wm-info', { layout: WATCH + 'const trackName' }],
      ['React slider', '.wm-react', { layout: WATCH + 'const sens = h(' }],
      ['Room buttons', '.wm-rooms', { layout: WATCH + "class: 'wm-pill', type: 'button', 'data-world'", color: 'src/ui/layout.css|.wm-pill.on' }],
      ['Orbit button', '#wmOrbit', { layout: WATCH + 'const orbit = h(' }],
    ],
  },

  {
    id: 'camera-offer', group: 'Pop-ups', title: 'Camera offer', url: '/studio.html', size: [1440, 900], keepOffer: true,
    items: [
      ['Card', '.co-card', { layout: HTML + 'class="co-card"' }],
      ['Hand icon', '.co-icon', { layout: HTML + 'class="co-icon"' }],
      ['Title', '#camOfferTitle'],
      ['Continue with camera', '#coYes', { does: MAIN + 'yes.onclick = async' }],
      ['Keep using mouse', '#coNo', { does: MAIN + 'no.onclick = close' }],
    ],
  },
  {
    id: 'tour', group: 'Pop-ups', title: 'Quick tour', url: '/studio.html', size: [1440, 900],
    setup: async (p) => { await p.click('#btnSettings'); await p.click('.dr-tab[data-tab="access"]'); await p.click('#btnTour'); await p.waitForTimeout(1200); },
    items: [
      ['Tour card', '.tour', { layout: 'src/ui/tour.js|const card = h(' }],
      ['Step title and text', '.tour-text', { layout: 'src/ui/tour.js|tourSteps' }],
      ['Next', '.tour .btn.primary', { layout: 'src/ui/tour.js|const next = h(' }],
      ['Skip tour', '.tour .btn:not(.primary)', { layout: 'src/ui/tour.js|const skip = h(' }],
    ],
  },
  {
    id: 'help', group: 'Pop-ups', title: 'Help', url: '/studio.html', size: [1440, 900],
    setup: async (p) => { await p.click('#btnHelp'); await p.waitForTimeout(700); },
    items: [
      ['Help card', '.help-card', { layout: HTML + 'class="help-card"', does: UI + 'function showHelp' }],
      ['Title', '#helpTitle'], ['Search box', '#helpSearch', { does: UI + "helpSearch.addEventListener('input'" }],
      ['Help text', '#helpList', { does: [UI + 'function renderHelp', 'src/ui/helpData.js|export'] }], ['Close', '#helpClose'],
    ],
  },
  {
    id: 'inside', group: 'Pop-ups', title: 'Step inside (immersive)', url: '/studio.html', size: [1440, 900],
    setup: async (p) => { await p.keyboard.press('i'); await p.waitForTimeout(700); },
    items: [
      ['Card', '.help-card:has(#entryTitle)', { layout: 'src/ui/entryCard.js|<div class="help-card">', does: MAIN + '  async setImmersive(on' }],
      ['Title', '#entryTitle', { layout: 'src/ui/entryCard.js|id="entryTitle"' }],
      ['Head / Hands / Mouse choices', '.entry-modes', { layout: 'src/ui/entryCard.js|<div class="entry-modes"', does: 'src/mapping/entryMode.js|ENTRY_MODES' }],
    ],
  },
  // Notifications. `freeze` stops the timers that hide messages, so they are still there for the picture.
  {
    id: 'note-short', group: 'Notifications', title: 'Short messages', url: '/studio.html', size: [1440, 900],
    setup: async (p) => { await freeze(p); for (const k of [' ', 's', 'l']) { await p.keyboard.press(k); await p.waitForTimeout(400); } },
    items: [
      ['"Paused"', byText('.toast', 'Paused'), { layout: MAIN + "'Playing' : 'Paused'", does: TOAST }],
      ['"Plain stereo"', byText('.toast', 'Plain stereo'), { layout: MAIN + "'Plain stereo: left and right only'", does: TOAST }],
      ['Warning message', '.toast.warn', { layout: MAIN + "'Turn on head tracking first (T)'", does: TOAST }],
    ],
  },
  {
    id: 'note-cards', group: 'Notifications', title: 'Notification cards', url: '/studio.html', size: [1440, 900], freshTips: true,
    setup: async (p) => {
      await freeze(p);
      await p.waitForSelector('.ncard.hint', { timeout: 60000 }); // the "Move a sound" hint comes after 25 s without a move
      await p.keyboard.press('g');
      await p.evaluate(() => document.querySelector('#qualitySeg [data-mode="low"]').click());
      await p.keyboard.press('v');
      await p.waitForTimeout(900);
    },
    items: [
      ['Hint card (you look stuck)', '.ncard.hint', { layout: TIPS + '  firstMove: {', does: ['src/ui/coach.js|export const COACH_RULES', MAIN + 'function runCoach', CARD] }],
      ['Tip card (first time you use something)', '.ncard.tip', { layout: TIPS + '  spin: {', does: [SPIN + "'Auto-orbit on' : 'Auto-orbit off'", TIPS + 'export function createTips', CARD] }],
      ['Warning card', '.ncard.warn', { layout: MAIN + 'Light mode is on, so only the flat map', does: [MAIN + 'const needs3dCard', CARD] }],
      ['Hint title', '.ncard.hint .ncard-title', { layout: TIPS + '  firstMove: {', does: CARD }],
      ['Hint text', '.ncard.hint .ncard-text', { layout: TIPS + '  firstMove: {', does: CARD }],
      ['Tip title bar', '.ncard.tip .ncard-bar', { layout: UI + "bar.className = 'ncard-bar'" }],
      ['Tip label ("New")', '.ncard.tip .ncard-tag', { layout: UI + "tag.textContent = {", color: 'src/ui/layout.css|.ncard-tag {' }],
      ['Close button', '.ncard.tip .ncard-x', { layout: UI + "x.className = 'ncard-x'", does: UI + "x.addEventListener('click', close)" }],
      ['Tip icon', '.ncard.tip .ncard-tile', { layout: UI + "tile.className = 'ncard-tile'", does: 'src/ui/icons.js|export' }],
      ['Tip title', '.ncard.tip .ncard-title', { layout: TIPS + '  spin: {', does: CARD }],
      ['Tip text', '.ncard.tip .ncard-text', { layout: TIPS + '  spin: {', does: CARD }],
      ['Tip countdown line', '.ncard.tip .ncard-timer', { layout: UI + "timer.className = 'ncard-timer'", color: 'src/ui/layout.css|.ncard-timer i {' }],
      ['Warning text', '.ncard.warn .ncard-text', { layout: MAIN + 'Light mode is on, so only the flat map', does: CARD }],
      ['"Turn on 3D" button', '.ncard.warn .ncard-btn', { layout: MAIN + 'Light mode is on, so only the flat map', does: MAIN + '  setQuality(q' }],
    ],
  },
  {
    id: 'note-music', group: 'Notifications', title: 'Music tab and recording timer', url: '/studio.html', size: [1440, 900],
    // needs the Chrome extension and a real recording, so the real elements are simply switched on here
    setup: (p) => p.evaluate(() => { document.getElementById('tabPromptText').textContent = 'Spotify is playing: your song'; for (const id of ['tabPrompt', 'recInd']) document.getElementById(id).hidden = false; }),
    items: [
      ['"Spotify is playing"', '#tabPrompt', { does: UI + '  function renderMusicTabs' }],
      ['Music tab text', '#tabPromptText', { does: UI + "$('tabPromptText').textContent" }],
      ['Connect', '#btnTabConnect'], ['Not now', '#btnTabDismiss'],
      ['Recording timer', '#recInd', { does: UI + 'function renderRecording' }],
    ],
  },
  {
    id: 'note-count', group: 'Notifications', title: 'Recording countdown', url: '/studio.html', size: [1440, 900],
    setup: (p) => p.evaluate(() => { document.getElementById('recCount').hidden = false; }),
    items: [
      ['Countdown screen', '#recCount', { does: [UI + 'function renderRecording', MAIN + 'countdownTimer = setInterval'] }],
      ['Countdown number', '#recCountNum', { does: 'src/config.js|COUNTDOWN_S' }],
      ['"Best with headphones"', '.rec-count-line', { layout: HTML + 'class="rec-count-line"' }],
      ['"Esc to cancel"', '.rec-count-sub', { layout: HTML + 'class="rec-count-sub"', does: MAIN + '  cancelCountdown()' }],
    ],
  },
  {
    id: 'note-calib', group: 'Notifications', title: 'Calibration card', url: '/studio.html', size: [1440, 900],
    setup: async (p) => { await p.keyboard.press('c'); await p.waitForSelector('#calib:not([hidden])'); await p.waitForTimeout(800); },
    items: [
      ['Calibration card', '#calib', { does: [UI + 'function showCalibration', 'src/gestures/calibration.js|export function createCalibration'] }],
      ['Step ring', '#calibRing'], ['Instruction', '#calibPrompt', { does: 'src/gestures/calibration.js|prompt:' }], ['Note', '#calibNote', { does: 'src/gestures/calibration.js|note' }],
      ['Step dots', '#calibDots'], ['Cancel', '#calibCancel'],
    ],
  },
  {
    id: 'note-drop', group: 'Notifications', title: 'Drop a file', url: '/studio.html', size: [1440, 900],
    setup: (p) => p.evaluate(() => document.getElementById('dropzone').classList.add('on')),
    items: [['Drop area', '#dropzone', { does: [UI + "els.dropzone.classList.add('on')", MAIN + '  async upload(file)'] }]],
  },
];

/** The "Colours" page: [name, 'file|text to find'], shown with a swatch of every colour on that line. */
export const COLOURS = [
  ['Studio theme', [
    ['Lime (main accent)', 'src/ui/retro.css|  --lime:'], ['Accent (switches, sliders, canvas)', 'src/ui/layout.css|  --accent:'], ['Page background', 'src/ui/layout.css|  --bg:'],
    ['Panel background', 'src/ui/layout.css|  --panel:'], ['Text', 'src/ui/layout.css|  --text:'], ['Quieter text', 'src/ui/layout.css|  --muted:'], ['Button outlines', 'src/ui/layout.css|  --edge:'],
    ['Cream paper', 'src/ui/retro.css|  --paper:'], ['Black ink', 'src/ui/retro.css|  --ink:'], ['Warnings', 'src/ui/layout.css|  --danger:'], ['OK / looping green', 'src/ui/layout.css|  --ok:'],
  ]],
  ['Drawn in JavaScript (not CSS)', [
    ['Sound balls (hue numbers, 0–360)', HUES], ['Map: centre lines and grid', S2D + "'rgba(228,255,79,0.30)'"], ['Map: pointer', S2D + 'ctx.strokeStyle = `rgba(90,169,255,${a})`'],
    ['Waveform: start', "src/visuals/scope.js|grad.addColorStop(0, '#e4ff4f')"], ['Waveform: end', "src/visuals/scope.js|grad.addColorStop(1, '#8ff0c4')"],
    ['Bass / Mid / High', 'src/visuals/layerInfo.js|DRIVERS'],
  ]],
  ['3D rooms', [
    ...['cyber', 'sunset', 'acid', 'ice', 'mono', 'tungsten'].map((p) => [`DJ Space palette: ${p}`, `src/visuals/roomStyles.js|  ${p}: ['#`]),
    ['Still Lake sky (red, green, blue 0–1)', LAKE + 'const HORIZON'], ['Stone Hall light (red, green, blue 0–1)', HALL + 'const WARM'],
  ]],
  ['Landing page', [['All its colours, including lime', LAND + ':root{--ink'], ['Poster background', LAND + '<div id="limezone"'], ['Wave at the bottom', LAND + "const stops = ['#f2d57a'"]]],
];
