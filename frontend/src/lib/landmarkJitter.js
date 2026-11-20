// Tracks non-eye central landmarks after removing whole-face translation and scale.
// Output is a short-window RMS displacement normalized by face width.
const STABLE = [1, 4, 6, 10, 33, 133, 152, 168, 197, 263, 362];

export class LandmarkJitterTracker {
  constructor(windowSize = 8) {
    this.windowSize = windowSize;
    this.previous = null;
    this.values = [];
  }

  update(landmarks) {
    const xs = landmarks.map(p => p.x), ys = landmarks.map(p => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const width = Math.max(maxX - minX, 1e-5), height = Math.max(maxY - minY, 1e-5);
    const current = STABLE.map(i => {
      const p = landmarks[i];
      return p ? [(p.x - minX) / width, (p.y - minY) / height] : null;
    });
    if (this.previous) {
      const distances = current.map((p, i) => p && this.previous[i]
        ? Math.hypot(p[0] - this.previous[i][0], p[1] - this.previous[i][1]) : null)
        .filter(Number.isFinite).sort((a, b) => a - b);
      if (distances.length) {
        const median = distances[Math.floor(distances.length / 2)];
        this.values.push(median);
        if (this.values.length > this.windowSize) this.values.shift();
      }
    }
    this.previous = current;
    if (this.values.length < 3) return null;
    return Number(Math.sqrt(this.values.reduce((sum, v) => sum + v * v, 0) / this.values.length).toFixed(5));
  }

  reset() { this.previous = null; this.values = []; }
}
