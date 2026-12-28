import { isDeepStrictEqual } from 'util';

import type {
  PoolOptions,
  PoolRunnerInitializer,
  PoolWorker,
} from './vitest-wrapper.js';

type Listener = (arg: any) => void;

/**
 * How long a test run waits for the stops of the previous run, in ms.
 * A worker that did not stop by then is terminated instead of parked.
 */
const PENDING_STOP_TIMEOUT = 500;

/**
 * A Vitest worker (a worker thread or a child process) that can be parked between test runs.
 */
export interface VitestWorkerHandle {
  on(event: string, listener: Listener): void;
  off(event: string, listener: Listener): void;
  send(message: unknown): void;
  /**
   * Forward the output of this worker and `ref` it.
   */
  attach(stdout: NodeJS.WritableStream, stderr: NodeJS.WritableStream): void;
  /**
   * Stop forwarding the output of this worker and `unref` it.
   */
  detach(stdout: NodeJS.WritableStream, stderr: NodeJS.WritableStream): void;
  terminate(): Promise<void>;
}

export interface VitestWorkerHandleFactory {
  /**
   * Same as `cacheFs` of Vitest's own pool worker for this kind of worker.
   */
  readonly cacheFs: boolean;
  create(options: PoolOptions): VitestWorkerHandle;
}

interface WorkerResponse {
  __vitest_worker_response__?: boolean;
  type?: string;
  error?: unknown;
}

interface ParkedWorker {
  handle: VitestWorkerHandle;
  options: PoolOptions;
}

/**
 * A Vitest pool that keeps (parks) the Vitest pool worker of a project when Vitest stops it,
 * and starts the next test run in that same worker. Vitest normally stops its pool workers after each `vitest.start()`.
 * Use one instance per Vitest project: module caches and configs differ between projects.
 */
export class ReusablePool implements PoolRunnerInitializer {
  private parked?: ParkedWorker;
  private readonly handles = new Set<VitestWorkerHandle>();
  private readonly pendingStops = new Map<Promise<void>, () => void>();

  constructor(
    public readonly name: string,
    private readonly factory: VitestWorkerHandleFactory,
  ) {}

  public createPoolWorker(options: PoolOptions): PoolWorker {
    return new ReusablePoolWorker(
      this.name,
      this.factory.cacheFs,
      options,
      this,
    );
  }

  /**
   * Take the parked worker if it was started with the same `env`, `execArgv` and test environment, otherwise start a new one.
   */
  public acquire(options: PoolOptions): VitestWorkerHandle {
    const parked = this.unpark();
    if (parked && isSameWorkerConfig(parked.options, options)) {
      return parked.handle;
    }
    if (parked) {
      void this.terminate(parked.handle);
    }
    const handle = this.factory.create(options);
    this.handles.add(handle);
    return handle;
  }

  public park(handle: VitestWorkerHandle, options: PoolOptions): void {
    const previous = this.unpark();
    if (previous) {
      void this.terminate(previous.handle);
    }
    handle.on('exit', this.onParkedExit);
    handle.on('error', this.onParkedError);
    this.parked = { handle, options };
  }

  public async terminate(handle: VitestWorkerHandle): Promise<void> {
    this.handles.delete(handle);
    await handle.terminate();
  }

  /**
   * Track a stop that Vitest requested, but did not finish yet.
   * @param abandon Called when the stop did not settle in time.
   */
  public addPendingStop(stopped: Promise<void>, abandon: () => void): void {
    this.pendingStops.set(stopped, abandon);
    void stopped.then(() => this.pendingStops.delete(stopped));
  }

  /**
   * Wait until the pool workers that Vitest requested to stop are parked or terminated.
   * Vitest does not wait for this before `vitest.start()` returns.
   * @returns `false` when a stop did not settle within {@link PENDING_STOP_TIMEOUT}. That worker is not parked.
   */
  public async waitForPendingStops(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const settled = await Promise.race([
      Promise.all(this.pendingStops.keys()).then(() => true),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), PENDING_STOP_TIMEOUT);
      }),
    ]);
    clearTimeout(timer);
    if (!settled) {
      this.pendingStops.forEach((abandon) => abandon());
      this.pendingStops.clear();
    }
    return settled;
  }

  public async dispose(): Promise<void> {
    this.unpark();
    await Promise.all(
      [...this.handles].map((handle) => this.terminate(handle)),
    );
  }

  private unpark(): ParkedWorker | undefined {
    const parked = this.parked;
    this.parked = undefined;
    parked?.handle.off('exit', this.onParkedExit);
    parked?.handle.off('error', this.onParkedError);
    return parked;
  }

  private readonly onParkedExit = () => {
    const parked = this.unpark();
    if (parked) {
      this.handles.delete(parked.handle);
    }
  };

  private readonly onParkedError = () => {
    const parked = this.unpark();
    if (parked) {
      void this.terminate(parked.handle);
    }
  };
}

/**
 * Vitest's `PoolWorker` for a {@link ReusablePool}.
 * It parks its worker only after a clean stop: the worker answered Vitest's `stop` request with `stopped` without an error.
 * In all other cases (forced stop, timeout, error, exit) it terminates the worker.
 */
class ReusablePoolWorker implements PoolWorker {
  #handle?: VitestWorkerHandle;
  #resolveStop?: () => void;
  #abandoned = false;
  readonly #listeners: [string, Listener][] = [];
  #stopRequested = false;
  #stoppedCleanly = false;
  #failed = false;
  readonly #stdout: NodeJS.WritableStream;
  readonly #stderr: NodeJS.WritableStream;

  constructor(
    public readonly name: string,
    public readonly cacheFs: boolean,
    private readonly options: PoolOptions,
    private readonly pool: ReusablePool,
  ) {
    this.#stdout = options.project.vitest.logger.outputStream;
    this.#stderr = options.project.vitest.logger.errorStream;
  }

  public on(event: string, listener: Listener): void {
    this.#current.on(event, listener);
    this.#listeners.push([event, listener]);
  }

  public off(event: string, listener: Listener): void {
    this.#current.off(event, listener);
    const index = this.#listeners.findIndex(
      ([e, l]) => e === event && l === listener,
    );
    if (index !== -1) {
      this.#listeners.splice(index, 1);
    }
  }

  public send(message: Parameters<PoolWorker['send']>[0]): void {
    if (message.type === 'stop') {
      this.#stopRequested = true;
      this.pool.addPendingStop(
        new Promise((resolve) => (this.#resolveStop = resolve)),
        this.#abandon,
      );
    }
    this.#current.send(message);
  }

  public deserialize(data: unknown): unknown {
    return data;
  }

  public start(): Promise<void> {
    if (this.#handle) {
      return Promise.resolve();
    }
    this.#handle = this.pool.acquire(this.options);
    this.#handle.on('message', this.#onMessage);
    this.#handle.on('error', this.#onFailure);
    this.#handle.on('exit', this.#onFailure);
    this.#handle.attach(this.#stdout, this.#stderr);
    return Promise.resolve();
  }

  public async stop(): Promise<void> {
    const handle = this.#current;
    this.#handle = undefined;
    handle.off('message', this.#onMessage);
    handle.off('error', this.#onFailure);
    handle.off('exit', this.#onFailure);
    this.#listeners
      .splice(0)
      .forEach(([event, listener]) => handle.off(event, listener));
    handle.detach(this.#stdout, this.#stderr);
    try {
      if (
        this.#stopRequested &&
        this.#stoppedCleanly &&
        !this.#failed &&
        !this.#abandoned
      ) {
        this.pool.park(handle, this.options);
      } else {
        await this.pool.terminate(handle);
      }
    } finally {
      this.#resolveStop?.();
    }
  }

  readonly #onMessage = (message: WorkerResponse) => {
    if (
      this.#stopRequested &&
      message?.__vitest_worker_response__ &&
      message.type === 'stopped'
    ) {
      this.#stoppedCleanly = !message.error;
    }
  };

  readonly #onFailure = () => {
    this.#failed = true;
    this.#resolveStop?.();
    if (this.#abandoned && this.#handle) {
      void this.pool.terminate(this.#handle);
    }
  };

  readonly #abandon = () => {
    this.#abandoned = true;
  };

  get #current(): VitestWorkerHandle {
    if (!this.#handle) {
      const message = 'The Vitest pool worker was torn down or never started';
      throw new Error(
        `${message}. This is a bug in StrykerJS. Please report this issue at https://github.com/stryker-mutator/stryker-js/issues/new?assignees=&labels=%F0%9F%90%9B+Bug&template=bug_report.md&title=${encodeURIComponent(
          message,
        )}.`,
      );
    }
    return this.#handle;
  }
}

function isSameWorkerConfig(a: PoolOptions, b: PoolOptions): boolean {
  return (
    isDeepStrictEqual(a.env, b.env) &&
    isDeepStrictEqual(a.execArgv, b.execArgv) &&
    isDeepStrictEqual(a.environment, b.environment)
  );
}
