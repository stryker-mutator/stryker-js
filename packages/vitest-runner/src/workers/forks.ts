import type * as VitestWorkerModule from 'vitest/worker';

// Adapted from Vitest's forks worker (packages/vitest/src/runtime/workers/init-forks.ts),
// but it starts listening again after teardown, so the worker can run the next test run.
// It does not restore `process.exit` after a test run: Vitest overrides it only once, when it starts its module runner.
// https://github.com/vitest-dev/vitest/blob/v4.1.12/packages/vitest/src/runtime/workers/init-forks.ts

if (!process.send) {
  throw new Error('Expected worker to be run in node:child_process');
}
// Store globals in case tests overwrite them
const processExit = process.exit.bind(process);
const processSend = process.send.bind(process);
const processOn = process.on.bind(process);
const processOff = process.off.bind(process);
const processRemoveAllListeners = process.removeAllListeners.bind(process);

// Work-around for https://github.com/nodejs/node/issues/55094
if (
  process.execArgv.some(
    (execArg) =>
      execArg.startsWith('--prof') ||
      execArg.startsWith('--cpu-prof') ||
      execArg.startsWith('--heap-prof') ||
      execArg.startsWith('--diagnostic-dir'),
  )
) {
  processOn('SIGTERM', () => processExit());
}

// Prevent loops where the worker sends a message to a closed parent, errors, and sends that error
processOn('error', (error: NodeJS.ErrnoException) => {
  if (error?.code === 'ERR_IPC_CHANNEL_CLOSED' || error?.code === 'EPIPE') {
    processExit(1);
  }
});

const { init, runBaseTests, setupEnvironment } = (await import(
  process.argv[2]
)) as typeof VitestWorkerModule;

function listen() {
  init({
    post: (response) => processSend(response),
    on: (callback) => processOn('message', callback),
    off: (callback) => processOff('message', callback),
    teardown: () => {
      processRemoveAllListeners('message');
      listen();
    },
    runTests: (state, traces) => runBaseTests('run', state, traces),
    collectTests: (state, traces) => runBaseTests('collect', state, traces),
    setup: setupEnvironment,
  });
}

listen();
