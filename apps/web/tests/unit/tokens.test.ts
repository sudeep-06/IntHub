import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The test runs with jsdom, where import.meta.url is not a file URL; use the package root.
const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');

function token(name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  const value = match?.[1];
  if (!value) throw new Error(`Token --${name} is missing from tokens.css`);
  return value;
}

function channels(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    Number.parseInt(value.slice(0, 2), 16) / 255,
    Number.parseInt(value.slice(2, 4), 16) / 255,
    Number.parseInt(value.slice(4, 6), 16) / 255,
  ];
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

interface Pair {
  foreground: string;
  background: string;
  minimum: number;
  usage: string;
}

const textPairs: Pair[] = [
  { foreground: 'ink', background: 'card', minimum: 7, usage: 'Headings and values on cards' },
  { foreground: 'body-text', background: 'card', minimum: 4.5, usage: 'Body copy on cards' },
  { foreground: 'body-text', background: 'canvas', minimum: 4.5, usage: 'Body copy on the canvas' },
  { foreground: 'match-fg', background: 'match-bg', minimum: 4.5, usage: 'Match badge' },
  { foreground: 'verified-fg', background: 'verified-bg', minimum: 4.5, usage: 'Verified badge' },
  { foreground: 'warning-fg', background: 'warning-bg', minimum: 4.5, usage: 'Warning badge and offline banner' },
  { foreground: 'danger-fg', background: 'danger-bg', minimum: 4.5, usage: 'Danger badge and error state' },
  { foreground: 'card', background: 'primary-strong', minimum: 4.5, usage: 'White text on a primary button' },
  { foreground: 'primary-strong', background: 'card', minimum: 4.5, usage: 'Primary text link on cards' },
  { foreground: 'card', background: 'primary-hover', minimum: 4.5, usage: 'White text on a pressed primary button' },
];

const nonTextPairs: Pair[] = [
  { foreground: 'primary', background: 'card', minimum: 3, usage: 'Primary underline, icon or ring' },
  { foreground: 'focus-ring', background: 'card', minimum: 3, usage: 'Focus outline on cards' },
];

describe('design token contrast', () => {
  it.each(textPairs)('$usage meets $minimum:1', ({ foreground, background, minimum }) => {
    const ratio = contrast(token(foreground), token(background));
    expect(ratio, `${foreground} on ${background} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimum);
  });

  it.each(nonTextPairs)('$usage meets $minimum:1 as a non-text element', ({ foreground, background, minimum }) => {
    const ratio = contrast(token(foreground), token(background));
    expect(ratio, `${foreground} on ${background} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimum);
  });

  it('keeps the bright primary off body text, and fills buttons with the stronger coral', () => {
    const brightOnCard = contrast(token('primary'), token('card'));
    const whiteOnStrong = contrast(token('card'), token('primary-strong'));

    // 3.42:1 is below AA for normal text, so --primary is never a text colour.
    expect(brightOnCard).toBeLessThan(4.5);
    expect(whiteOnStrong).toBeGreaterThanOrEqual(4.5);
  });

  it('records that faint text is decorative only', () => {
    const ratio = contrast(token('faint-text'), token('card'));
    // Placeholders and disabled labels only. Anything a user must read uses --body-text.
    expect(ratio).toBeLessThan(4.5);
  });
});
