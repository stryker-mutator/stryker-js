import fs from 'fs';
import { threadId } from 'worker_threads';

// Records which Vitest pool worker ran the test file
fs.appendFileSync('vitest-pool-workers.txt', `${process.pid}/${threadId}\n`);
