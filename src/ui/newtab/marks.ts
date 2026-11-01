// The platforms' marks, drawn as ASCII over the new tab's box: one per
// platform being asked. Each cell is drawn the way the ocean draws a shark's
// hide (src/ui/vendor/ascii-sharks/renderer.ts): a covered cell is a tinted
// tile under a dark glyph from the same ramp, sparse where it is lit, dense
// in shadow; a part-covered cell at the edge is a light glyph with no tile;
// and colours re-roll on a staggered clock so the mark shimmers like a hide.
// The drawing itself is the shared one (ascii-art.ts); what is the platforms'
// own here is the traced art and each platform's tint.
import type { PlatformId } from '../../shared/platforms'
import { drawArt, type ArtFrame } from './ascii-art'
import { MARK_ART, type MarkId } from './marks-art'

export const MARK_COLS = MARK_ART.claude[0].length
export const MARK_ROWS = MARK_ART.claude.length

/** Multiplies a cell's brightness, the way a shark's skin tint does: the platform's colour. */
export const MARK_TINTS: Record<MarkId, [number, number, number]> = {
  claude: [1, 0.62, 0.36],
  deepseek: [0.42, 0.55, 1],
  kimi: [0.9, 0.92, 0.96],
  chatgpt: [0.45, 0.95, 0.68],
  doubao: [0.4, 0.78, 1],
  tongyi: [0.68, 0.56, 1],
  yuanbao: [0.35, 0.9, 0.84],
}

/** The mark a platform is drawn with: its own. */
export function markOf(id: PlatformId): MarkId {
  return id as MarkId
}

/** How long a chosen mark takes to fill in, cell by cell. */
export const APPEAR_MS = 420

export interface MarkFrame extends ArtFrame {
  /** The side the mark fills in from as it appears; the right by default. */
  from?: 'left' | 'right'
}

/** Draws `id`'s mark. The context's font is set by the caller, glyphs centred. */
export function drawMark(id: PlatformId, f: MarkFrame): void {
  drawArt(MARK_ART[markOf(id)], MARK_TINTS[markOf(id)], f)
}
