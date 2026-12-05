import { HAND_CONNECTIONS } from '../gestures/features.js';
import { token, alpha } from '../ui/tokens.js';

// Skeleton colours come from the theme. The right hand (the one that grabs) is drawn in the accent, because a
// tracked hand is "live" state; the left hand (parameter hand) in the text colour, so the two never get confused.
// Flat 1.5 px lines, no glow: it is a measurement overlay on a 160 px thumbnail, not a decoration.
const COLOR_TOKEN = { right: 'accent', left: 'text' };

/** Camera-card overlay: draws the hand skeletons (mirrored coords already) over the video. */
export function createOverlay(canvas) {
  const ctx = canvas.getContext('2d');
  const fade = { left: 0, right: 0 };

  return {
    render(frame, gests) {
      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      for (const side of ['right', 'left']) {
        const hand = frame?.[side];
        fade[side] += ((hand ? 1 : 0) - fade[side]) * 0.25;
        if (!hand || fade[side] < 0.03) continue;
        const col = token(COLOR_TOKEN[side]);
        const a = (hand.stale ? 0.4 : 1) * fade[side];
        const lm = hand.lm;
        const pinching = gests?.[side]?.state === 'pinching';

        ctx.lineCap = 'round';
        ctx.strokeStyle = alpha(col, 0.9 * a);
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (const [i, j] of HAND_CONNECTIONS) {
          ctx.moveTo(lm[i].x * W, lm[i].y * H);
          ctx.lineTo(lm[j].x * W, lm[j].y * H);
        }
        ctx.stroke();

        ctx.fillStyle = alpha(col, a);
        for (const p of lm) {
          ctx.beginPath();
          ctx.arc(p.x * W, p.y * H, 3, 0, Math.PI * 2);
          ctx.fill();
        }

        if (pinching) {
          ctx.strokeStyle = alpha(token('text'), a);
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(lm[4].x * W, lm[4].y * H);
          ctx.lineTo(lm[8].x * W, lm[8].y * H);
          ctx.stroke();
          ctx.fillStyle = alpha(col, a);
          ctx.beginPath();
          ctx.arc(((lm[4].x + lm[8].x) / 2) * W, ((lm[4].y + lm[8].y) / 2) * H, 9, 0, Math.PI * 2);
          ctx.fill();
        }

        if (side === 'left' && gests?.left) {
          ctx.font = `500 28px ${token('font-mono')}`;
          ctx.fillStyle = alpha(col, a);
          ctx.fillText(String(gests.left.count), lm[0].x * W + 12, lm[0].y * H + 8);
        }
      }
    },
  };
}
