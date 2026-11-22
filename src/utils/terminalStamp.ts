export const SCRAMBLE_CHARSET = '0123456789ABCDEF#/+=-_:';

export interface TerminalStampFrame {
  text: string;
  lockedCount: number;
  locked: boolean;
}

/**
 * Builds a deterministic sequence of monospace "Terminal Stamp" frames where
 * each character scrambles through `scramblesPerChar` (default 4) hex/ASCII
 * glyphs before locking left-to-right into the final target string.
 */
export function buildTerminalStampFrames(
  target: string,
  scramblesPerChar = 4,
  seed = 17
): TerminalStampFrame[] {
  if (target.length === 0) {
    return [{ text: '', lockedCount: 0, locked: true }];
  }

  const cycles = Math.max(1, Math.min(6, Math.round(scramblesPerChar)));
  // Lock characters left-to-right, advancing 1 character every frame after initial scramble
  const totalSteps = target.length + cycles;
  const frames: TerminalStampFrame[] = [];

  for (let step = 0; step <= totalSteps; step++) {
    const lockedCount = Math.max(0, Math.min(target.length, step - cycles));
    let out = '';

    for (let i = 0; i < target.length; i++) {
      const ch = target[i];
      if (ch === ' ') {
        out += ' ';
        continue;
      }
      if (i < lockedCount) {
        out += ch;
        continue;
      }
      // Deterministic pseudo-random hex/ASCII glyph that never stalls on the target char
      const hash = Math.abs((seed * 31 + step * 17 + i * 53 + ch.charCodeAt(0) * 7) | 0);
      let glyph = SCRAMBLE_CHARSET[hash % SCRAMBLE_CHARSET.length];
      if (glyph === ch) {
        glyph = SCRAMBLE_CHARSET[(hash + 1) % SCRAMBLE_CHARSET.length];
      }
      out += glyph;
    }

    frames.push({
      text: out,
      lockedCount,
      locked: lockedCount === target.length,
    });
  }

  return frames;
}
