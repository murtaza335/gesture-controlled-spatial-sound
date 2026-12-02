// Puts the app back to the plain setup a study run expects: no immersive/inside view, the original
// club world, no extra room, and the current track's sounds back at their original spots.
// Called once by `_beginStudy`, so anything added later only needs to be undone here.

export function resetExperience({ state, actions }) {
  if (state.immersive) actions.setImmersive(false);
  if (state.head?.inside) actions.setInside(false);
  if (state.world !== 'dj') actions.setWorld('dj');
  if (state.room !== 0) actions.setRoom(0);
  if (state.outputMode && state.outputMode !== 'orbs') actions.setOutput('orbs');
  actions.setTrack(state.trackIndex); // reloads the track: sounds return to their original positions
}
