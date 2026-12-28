import { enabled } from '../utils/flag.js';

export const feature =
  enabled &&
  class {
    private marker = 1;
    read() {
      return this.marker;
    }
  };
