import { describe, it, expect } from 'vitest';
import { tourSteps, shouldShowTour } from '../src/ui/tour.js';

describe('first-run tour', () => {
  it('has six short tips, each pointing at something', () => {
    const steps = tourSteps('mouse');
    expect(steps).toHaveLength(6);
    for (const s of steps) {
      expect(s.target).toMatch(/^[#.]/);
      expect(['center', 'right', 'below', 'left']).toContain(s.place);
      expect(s.text.length).toBeLessThan(140);
    }
  });
  it('never tells a hands user to drag, or a mouse user to pinch', () => {
    expect(tourSteps('camera')[0].text).not.toMatch(/drag|mouse|wheel/i);
    expect(tourSteps('mouse')[0].text).not.toMatch(/pinch|hand/i);
  });
  it('shows once, and never in the way of something else', () => {
    const base = { seen: false, studyRunning: false, immersive: false, headIntroActive: false };
    expect(shouldShowTour(base)).toBe(true);
    expect(shouldShowTour({ ...base, seen: true })).toBe(false);
    expect(shouldShowTour({ ...base, studyRunning: true })).toBe(false);
    expect(shouldShowTour({ ...base, immersive: true })).toBe(false);
    expect(shouldShowTour({ ...base, headIntroActive: true })).toBe(false);
  });
});
