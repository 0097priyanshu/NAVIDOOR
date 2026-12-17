// Keep a single request in flight and leave the camera idle between expensive
// scans. Durations include JPEG capture and transport, not just inference.
export class ScanPacing {
  private averageMs = 0;
  private quiet = 0;
  private errors = 0;
  private completed = 0;

  next(phone: boolean, elapsed: number, outcome: 'text' | 'quiet' | 'error' | 'skip') {
    if (outcome === 'error') this.errors = Math.min(4, this.errors + 1);
    if (outcome === 'text' || outcome === 'quiet') {
      this.completed++;
      this.averageMs = this.averageMs === 0 ? elapsed : 0.75 * this.averageMs + 0.25 * elapsed;
      this.quiet = outcome === 'text' ? 0 : Math.min(4, this.quiet + 1);
      this.errors = 0;
    }
    const minimum = phone ? 350 : 850;
    const rest = Math.min(350, Math.max(100, this.averageMs * 0.12));
    const retry = this.errors ? Math.min(6000, 500 * 2 ** this.errors) : 0;
    return Math.round(Math.max(rest, retry, minimum + this.quiet * 100 - elapsed));
  }

  snapshot() {
    return { completed: this.completed, meanMs: Math.round(this.averageMs), consecutiveErrors: this.errors };
  }
}
