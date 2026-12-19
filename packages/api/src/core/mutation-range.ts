import { Position } from './position.js';

/**
 * Represents a range of mutants that the instrumenter should instrument
 */
export interface MutationRange {
  /**
   * The start of the range to instrument, by line and column number, inclusive
   */
  start: Position;

  /**
   * The end of the range to instrument, by line and number, inclusive
   */
  end: Position;

  /** If supplied, the node must also touch one of these sorted line numbers. */
  changedLines?: readonly number[];
}

/** Look up the first changed line on or after the node's start, without scanning the patch per node. */
export function touchesChangedLine(
  { changedLines }: MutationRange,
  { start, end }: MutationRange,
): boolean {
  if (!changedLines) {
    return true;
  }
  let low = 0;
  let high = changedLines.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (changedLines[mid] < start.line) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  const line = changedLines[low];
  // Syntax node ends are exclusive.
  return (
    line !== undefined &&
    (line < end.line || (line === end.line && end.column > 0))
  );
}
