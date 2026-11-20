// Piscadas via EAR (Eye Aspect Ratio) sobre os landmarks do MediaPipe, a ~25 fps.
// Por que no front? Uma piscada dura ~150 ms; com 1 frame/s no backend ela é invisível.
const LEFT_EYE = [362, 385, 387, 263, 373, 380];
const RIGHT_EYE = [33, 160, 158, 133, 153, 144];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function eyeEAR(lm, idx, w, h) {
  const p = idx.map((i) => ({ x: lm[i].x * w, y: lm[i].y * h })); // pixels: corrige o aspect ratio
  return (dist(p[1], p[5]) + dist(p[2], p[4])) / (2 * dist(p[0], p[3]));
}

export class BlinkTracker {
  constructor({ threshold, minClosedFrames, windowMs }) {
    Object.assign(this, { threshold, minClosedFrames, windowMs });
    this.reset();
  }

  reset() {
    this.closedFrames = 0;
    this.blinks = [];
    this.startedAt = null;
    this.ear = null;
  }

  update(landmarks, w, h, now) {
    this.startedAt ??= now;
    this.ear = (eyeEAR(landmarks, LEFT_EYE, w, h) + eyeEAR(landmarks, RIGHT_EYE, w, h)) / 2;
    if (this.ear < this.threshold) {
      this.closedFrames++;
    } else {
      if (this.closedFrames >= this.minClosedFrames) this.blinks.push(now);
      this.closedFrames = 0;
    }
  }

  stats(now) {
    this.blinks = this.blinks.filter((t) => now - t <= this.windowMs);
    const observedMs = this.startedAt == null ? 0 : Math.min(now - this.startedAt, this.windowMs);
    const observed_s = Math.round(observedMs / 1000);
    return {
      count: this.blinks.length,
      observed_s,
      bpm: observed_s > 0 ? +((this.blinks.length * 60) / observed_s).toFixed(1) : null,
      ear: this.ear == null ? null : +this.ear.toFixed(3),
    };
  }
}
