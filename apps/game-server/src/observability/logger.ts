import pino from "pino";

const REDACT_PATHS = [
  "reconnectToken",
  "reconnectTokenHash",
  "*.reconnectToken",
  "*.reconnectTokenHash",
  "options.reconnectToken",
  "headers.authorization"
];

export interface LoggerOptions {
  level?: string;
  destination?: pino.DestinationStream;
}

export function createLogger(opts: LoggerOptions = {}): pino.Logger {
  return pino(
    {
      level: opts.level ?? process.env.LOG_LEVEL ?? "info",
      redact: {
        paths: REDACT_PATHS,
        censor: "[REDACTED]"
      }
    },
    opts.destination
  );
}

export class TickMetricsTracker {
  private readonly samples: number[] = [];
  private readonly maxSamples: number;

  constructor(maxSamples = 600) {
    this.maxSamples = maxSamples;
  }

  record(durationMs: number): void {
    this.samples.push(durationMs);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }

  getSummary(): { count: number; avgMs: number; p95Ms: number; p99Ms: number; maxMs: number } {
    if (this.samples.length === 0) {
      return { count: 0, avgMs: 0, p95Ms: 0, p99Ms: 0, maxMs: 0 };
    }
    const sorted = [...this.samples].sort((a, b) => a - b);
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    const pct = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
    return {
      count: sorted.length,
      avgMs: Number((sum / sorted.length).toFixed(3)),
      p95Ms: Number(pct(0.95).toFixed(3)),
      p99Ms: Number(pct(0.99).toFixed(3)),
      maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(3))
    };
  }
}
