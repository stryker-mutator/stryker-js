import { answer } from '../lib/answer.js';
import { count } from '../lib/count.js';

export const doubled = answer() * 2;
export const tripled = count() * 3;

import { extra } from '../lib/nested/extra.js';
export const quadrupled = extra() * 4;
