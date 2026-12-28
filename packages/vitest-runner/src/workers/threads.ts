import { parentPort, workerData } from 'worker_threads';

import type * as VitestWorkerModule from 'vitest/worker';

// Adapted from Vitest's threads worker (packages/vitest/src/runtime/workers/init-threads.ts),
// but it starts listening again after teardown, so the worker can run the next test run.
// https://github.com/vitest-dev/vitest/blob/v4.1.12/packages/vitest/src/runtime/workers/init-threads.ts

if (!parentPort) {
  throw new Error('Expected worker to be run in node:worker_threads');
}
const port = parentPort;
const { vitestWorkerUrl } = workerData as { vitestWorkerUrl: string };
const { init, runBaseTests, setupEnvironment } = (await import(
  vitestWorkerUrl
)) as typeof VitestWorkerModule;

function listen() {
  init({
    post: (response) => port.postMessage(response),
    on: (callback) => port.on('message', callback),
    off: (callback) => port.off('message', callback),
    teardown: () => {
      port.removeAllListeners('message');
      listen();
    },
    runTests: (state, traces) => runBaseTests('run', state, traces),
    collectTests: (state, traces) => runBaseTests('collect', state, traces),
    setup: setupEnvironment,
  });
}

listen();
