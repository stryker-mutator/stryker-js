import os from 'os';
import { existsSync, promises as fs } from 'fs';

import { tokens } from '@stryker-mutator/api/plugin';

import { defaultOptions } from '../config/index.js';

import { initializerTokens } from './index.js';

const GITIGNORE_FILE = '.gitignore';
const REPORTS_DIR = 'reports/';
const REPORTS_DIR_PATTERN = /^!?\/?reports\/?\s*$/m;

export class GitignoreWriter {
  public static inject = tokens(initializerTokens.out);
  constructor(private readonly out: typeof console.log) {}

  public async addStrykerTempFolder(): Promise<void> {
    const defaultTempDirName = defaultOptions.tempDirName;
    if (existsSync(GITIGNORE_FILE)) {
      const gitignoreContent = (await fs.readFile(GITIGNORE_FILE)).toString();
      let specification = '';
      if (!gitignoreContent.includes(defaultTempDirName)) {
        specification += `${os.EOL}# stryker temp files${os.EOL}${defaultTempDirName}${os.EOL}`;
      }
      if (!REPORTS_DIR_PATTERN.test(gitignoreContent)) {
        specification += `${os.EOL}# stryker reports${os.EOL}${REPORTS_DIR}${os.EOL}`;
      }
      if (specification) {
        await fs.appendFile(GITIGNORE_FILE, specification);
        this.out(
          'Note: Your .gitignore file has been updated to include recommended git ignore patterns for Stryker',
        );
      }
    } else {
      this.out(
        'No .gitignore file could be found. Please add the following to your .gitignore file: *.stryker-tmp, reports/',
      );
    }
  }
}
