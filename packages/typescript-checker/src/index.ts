import fs from 'fs';

import { PluginKind, declareFactoryPlugin } from '@stryker-mutator/api/plugin';

import { create } from './typescript-checker.js';

export const strykerPlugins = [
  declareFactoryPlugin(PluginKind.Checker, 'typescript', create),
];

// Expose the plugin contract without pulling the classic compiler's types
// into the declarations consumed by TypeScript 7 projects.
export const createTypescriptChecker: (typeof strykerPlugins)[number]['factory'] =
  create;

export const strykerValidationSchema: typeof import('../schema/typescript-checker-options.json') =
  JSON.parse(
    fs.readFileSync(
      new URL('../schema/typescript-checker-options.json', import.meta.url),
      'utf-8',
    ),
  );
