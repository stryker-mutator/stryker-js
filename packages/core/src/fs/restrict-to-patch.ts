import path from 'path';

import { patchCoordinates } from '@mattbusel/throng-review/coordinates';
import type { FileDescriptions } from '@stryker-mutator/api/core';

/**
 * Keep the normal glob and target selection. Unchanged files still belong to
 * the project (tests may depend on them) but do not need instrumentation.
 */
export function restrictToPatch(files: FileDescriptions, patch: string): void {
  if (patch.trim() && !patch.startsWith('diff --git ')) {
    throw new Error('Expected a Git patch for mutateFromDiff.');
  }

  const additions = new Map<string, number[]>();
  for (const section of patch.split(/\n(?=diff --git )/)) {
    const hunk = section.indexOf('\n@@ ');
    if (hunk < 0) {
      continue;
    }
    const name = /^\+\+\+ (.+)$/m
      .exec(section.slice(0, hunk))?.[1]
      ?.replace(/\t$/, '');
    if (name === '/dev/null') {
      continue;
    }
    if (!name?.startsWith('b/')) {
      throw new Error(
        'Use git -c core.quotePath=false diff --default-prefix with mutateFromDiff.',
      );
    }
    const file = path.resolve(name.slice(2));
    if (files[file]?.mutate) {
      const lines = additions.get(file) ?? [];
      for (const row of patchCoordinates(section)) {
        if (row.type === 'added') {
          lines.push(row.newLine - 1);
        }
      }
      additions.set(file, lines);
    }
  }
  for (const [file, description] of Object.entries(files)) {
    const changedLines = additions.get(file);
    if (!changedLines?.length) {
      description.mutate = false;
    } else if (description.mutate) {
      changedLines.sort((a, b) => a - b);
      const ranges =
        description.mutate === true
          ? [
              {
                start: { line: 0, column: 0 },
                end: {
                  line: Number.MAX_SAFE_INTEGER,
                  column: Number.MAX_SAFE_INTEGER,
                },
              },
            ]
          : description.mutate;
      description.mutate = ranges.map((range) => ({ ...range, changedLines }));
    }
  }
}
