import { ChildProcess, fork } from 'child_process';
import { createRequire } from 'module';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath, pathToFileURL } from 'url';
import { Worker } from 'worker_threads';

import type { PoolOptions } from './vitest-wrapper.js';
import type {
  VitestWorkerHandle,
  VitestWorkerHandleFactory,
} from './reusable-pool.js';

const THREADS_WORKER = fileURLToPath(
  new URL('./workers/threads.js', import.meta.url),
);
const FORKS_WORKER = fileURLToPath(
  new URL('./workers/forks.js', import.meta.url),
);
// Same as Vitest's ForksPoolWorker
const SIGKILL_TIMEOUT = 500;

/**
 * Resolves `vitest/worker` of the Vitest instance that runs the tests, so the worker shares its module instances.
 */
function vitestWorkerUrl({ distPath }: PoolOptions): string {
  const require = createRequire(path.join(distPath, 'index.js'));
  return pathToFileURL(require.resolve('vitest/worker')).href;
}

function createThreadsWorkerHandle(options: PoolOptions): VitestWorkerHandle {
  const thread = new Worker(THREADS_WORKER, {
    env: options.env,
    execArgv: options.execArgv,
    stdout: true,
    stderr: true,
    workerData: { vitestWorkerUrl: vitestWorkerUrl(options) },
  });
  return {
    on: (event, listener) => thread.on(event, listener),
    off: (event, listener) => thread.off(event, listener),
    send: (message) => thread.postMessage(message),
    attach(stdout, stderr) {
      thread.ref();
      pipe(thread.stdout, stdout);
      pipe(thread.stderr, stderr);
    },
    detach(stdout, stderr) {
      unpipe(thread.stdout, stdout);
      unpipe(thread.stderr, stderr);
      thread.unref();
    },
    async terminate() {
      await thread.terminate();
    },
  };
}

function createForksWorkerHandle(options: PoolOptions): VitestWorkerHandle {
  const child = fork(FORKS_WORKER, [vitestWorkerUrl(options)], {
    env: options.env,
    execArgv: options.execArgv,
    stdio: 'pipe',
    serialization: 'advanced',
  });
  return {
    on: (event, listener) => child.on(event, listener),
    off: (event, listener) => child.off(event, listener),
    send: (message) =>
      child.send(message as Parameters<ChildProcess['send']>[0]),
    attach(stdout, stderr) {
      setRef(child, true);
      pipe(child.stdout, stdout);
      pipe(child.stderr, stderr);
    },
    detach(stdout, stderr) {
      unpipe(child.stdout, stdout);
      unpipe(child.stderr, stderr);
      setRef(child, false);
    },
    terminate: () => terminateChildProcess(child),
  };
}

/**
 * The Vitest pools that StrykerJS can replace with a `ReusablePool`, with their worker handles.
 */
export const vitestWorkerHandleFactories: Partial<
  Record<string, VitestWorkerHandleFactory>
> = {
  threads: { cacheFs: false, create: createThreadsWorkerHandle },
  forks: { cacheFs: true, create: createForksWorkerHandle },
};

function setRef(child: ChildProcess, ref: boolean) {
  const handles: (Partial<Record<'ref' | 'unref', () => void>> | null)[] = [
    child,
    child.channel ?? null,
    child.stdout as Partial<Record<'ref' | 'unref', () => void>> | null,
    child.stderr as Partial<Record<'ref' | 'unref', () => void>> | null,
  ];
  handles.forEach((handle) => (ref ? handle?.ref?.() : handle?.unref?.()));
}

async function terminateChildProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  const exited = new Promise((resolve) => child.once('exit', resolve));
  const sigkillTimeout = setTimeout(
    () => child.kill('SIGKILL'),
    SIGKILL_TIMEOUT,
  );
  child.kill();
  await exited;
  clearTimeout(sigkillTimeout);
}

function pipe(from: Readable | null, to: NodeJS.WritableStream) {
  if (from) {
    to.setMaxListeners(to.getMaxListeners() + 1);
    from.pipe(to, { end: false });
  }
}

function unpipe(from: Readable | null, to: NodeJS.WritableStream) {
  if (from) {
    from.unpipe(to);
    to.setMaxListeners(to.getMaxListeners() - 1);
  }
}
