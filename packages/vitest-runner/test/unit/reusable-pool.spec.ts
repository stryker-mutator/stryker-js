import { EventEmitter } from 'events';

import { expect } from 'chai';
import sinon from 'sinon';
import type { PoolOptions, PoolWorker } from 'vitest/node';

import { ReusablePool, VitestWorkerHandle } from '../../src/reusable-pool.js';

class FakeWorkerHandle extends EventEmitter implements VitestWorkerHandle {
  public send = sinon.stub();
  public attach = sinon.stub();
  public detach = sinon.stub();
  public terminate = sinon.stub<[], Promise<void>>().resolves();

  constructor(public readonly options: PoolOptions) {
    super();
  }

  public respond(message: Record<string, unknown>) {
    this.emit('message', { __vitest_worker_response__: true, ...message });
  }
}

const stopRequest = {
  __vitest_worker_request__: true,
  type: 'stop',
} as Parameters<PoolWorker['send']>[0];

describe(ReusablePool.name, () => {
  let handles: FakeWorkerHandle[];
  let sut: ReusablePool;
  let stdout: NodeJS.WritableStream;
  let stderr: NodeJS.WritableStream;

  beforeEach(() => {
    handles = [];
    stdout = new EventEmitter() as NodeJS.WritableStream;
    stderr = new EventEmitter() as NodeJS.WritableStream;
    sut = new ReusablePool('stryker-threads', {
      cacheFs: false,
      create: (options) => {
        const handle = new FakeWorkerHandle(options);
        handles.push(handle);
        return handle;
      },
    });
  });

  function poolOptions(overrides?: Partial<PoolOptions>): PoolOptions {
    return {
      env: { FOO: 'bar' },
      execArgv: ['--conditions=node'],
      environment: { name: 'node', options: null },
      project: {
        vitest: { logger: { outputStream: stdout, errorStream: stderr } },
      },
      ...overrides,
    } as PoolOptions;
  }

  async function startWorker(options = poolOptions()): Promise<PoolWorker> {
    const worker = sut.createPoolWorker(options);
    await worker.start();
    return worker;
  }

  async function stopCleanly(worker: PoolWorker, handle: FakeWorkerHandle) {
    worker.send(stopRequest);
    handle.respond({ type: 'stopped' });
    await worker.stop();
  }

  it('should create pool workers with the name of the pool', () => {
    expect(sut.createPoolWorker(poolOptions()).name).eq('stryker-threads');
  });

  it('should start a new Vitest worker and forward its output', async () => {
    const worker = await startWorker();
    const message = {
      __vitest_worker_request__: true,
      type: 'run',
    } as Parameters<PoolWorker['send']>[0];

    worker.send(message);

    expect(handles).lengthOf(1);
    sinon.assert.calledOnceWithExactly(handles[0].attach, stdout, stderr);
    sinon.assert.calledOnceWithExactly(handles[0].send, message);
  });

  it('should park the Vitest worker after a clean stop and reuse it for the next pool worker', async () => {
    const firstWorker = await startWorker();
    await stopCleanly(firstWorker, handles[0]);

    await startWorker();

    expect(handles).lengthOf(1);
    sinon.assert.notCalled(handles[0].terminate);
    sinon.assert.calledOnceWithExactly(handles[0].detach, stdout, stderr);
    sinon.assert.calledTwice(handles[0].attach);
  });

  it('should remove the listeners of a stopped pool worker before parking', async () => {
    const worker = await startWorker();
    const listener = sinon.stub();
    worker.on('message', listener);
    await stopCleanly(worker, handles[0]);
    listener.resetHistory();

    await startWorker();
    handles[0].respond({ type: 'started' });

    sinon.assert.notCalled(listener);
  });

  it('should stop forwarding messages to a listener that was removed', async () => {
    const worker = await startWorker();
    const listener = sinon.stub();
    worker.on('message', listener);

    worker.off('message', listener);
    handles[0].respond({ type: 'started' });

    sinon.assert.notCalled(listener);
  });

  it('should terminate the Vitest worker when it answered the stop request with an error', async () => {
    const worker = await startWorker();
    worker.send(stopRequest);
    handles[0].respond({ type: 'stopped', error: new Error('teardown') });

    await worker.stop();
    await startWorker();

    sinon.assert.calledOnce(handles[0].terminate);
    expect(handles).lengthOf(2);
  });

  it('should terminate the Vitest worker when it was stopped without a stop request (forced stop)', async () => {
    const worker = await startWorker();
    handles[0].respond({ type: 'stopped' });

    await worker.stop();

    sinon.assert.calledOnce(handles[0].terminate);
  });

  it('should terminate the Vitest worker on dispose when it did not answer the stop request (timeout)', async () => {
    const worker = await startWorker();
    // Vitest's `PoolRunner.stop` throws on a timeout and never calls `worker.stop()`
    worker.send(stopRequest);

    await sut.dispose();

    sinon.assert.calledOnce(handles[0].terminate);
  });

  it('should terminate the Vitest workers that are in use on dispose', async () => {
    await startWorker();
    await startWorker();

    await sut.dispose();

    sinon.assert.calledOnce(handles[0].terminate);
    sinon.assert.calledOnce(handles[1].terminate);
  });

  it('should not terminate a Vitest worker again on dispose after it was terminated', async () => {
    const worker = await startWorker();
    await worker.stop();

    await sut.dispose();

    sinon.assert.calledOnce(handles[0].terminate);
  });

  it('should set `cacheFs` on its pool workers', () => {
    const forksPool = new ReusablePool('stryker-forks', {
      cacheFs: true,
      create: (options) => new FakeWorkerHandle(options),
    });

    expect(forksPool.createPoolWorker(poolOptions()).cacheFs).true;
    expect(sut.createPoolWorker(poolOptions()).cacheFs).false;
  });

  describe(ReusablePool.prototype.waitForPendingStops.name, () => {
    it('should wait until a requested stop finished and the worker is parked', async () => {
      const worker = await startWorker();
      worker.send(stopRequest);
      handles[0].respond({ type: 'stopped' });
      let settled = false;
      const pending = sut.waitForPendingStops().then(() => (settled = true));
      await new Promise((resolve) => setImmediate(resolve));
      expect(settled).false;

      await worker.stop();
      await pending;

      await startWorker();
      expect(handles).lengthOf(1);
    });

    it('should resolve when the worker exits after the stop request', async () => {
      const worker = await startWorker();
      worker.send(stopRequest);

      handles[0].emit('exit', 1);

      await sut.waitForPendingStops();
    });

    it('should resolve when no stop is pending', async () => {
      await startWorker();

      expect(await sut.waitForPendingStops()).true;
    });

    describe('when a stop does not settle in time', () => {
      let clock: sinon.SinonFakeTimers;

      beforeEach(() => {
        clock = sinon.useFakeTimers();
      });

      afterEach(() => {
        clock.restore();
      });

      async function stopNeverSettles() {
        const worker = await startWorker();
        worker.send(stopRequest);
        const result = sut.waitForPendingStops();
        await clock.tickAsync(500);
        return { worker, result: await result };
      }

      it('should resolve with `false` after 500 ms', async () => {
        const { result } = await stopNeverSettles();

        expect(result).false;
      });

      it('should terminate the late worker instead of parking it when it stops', async () => {
        const { worker } = await stopNeverSettles();
        handles[0].respond({ type: 'stopped' });

        await worker.stop();
        await startWorker();

        sinon.assert.calledOnce(handles[0].terminate);
        expect(handles).lengthOf(2);
      });

      it('should terminate the late worker when it emits an error', async () => {
        await stopNeverSettles();

        handles[0].emit('error', new Error('crash'));

        sinon.assert.calledOnce(handles[0].terminate);
      });

      it('should not wait for the late worker in the next wait', async () => {
        await stopNeverSettles();

        expect(await sut.waitForPendingStops()).true;
      });
    });
  });

  ['error', 'exit'].forEach((event) => {
    it(`should terminate the Vitest worker when it emitted "${event}"`, async () => {
      const worker = await startWorker();
      handles[0].emit(event, new Error('crash'));

      await stopCleanly(worker, handles[0]);

      sinon.assert.calledOnce(handles[0].terminate);
    });
  });

  it('should start a new Vitest worker when the env differs from the parked worker', async () => {
    await stopCleanly(await startWorker(), handles[0]);

    await startWorker(poolOptions({ env: { FOO: 'baz' } }));

    expect(handles).lengthOf(2);
    sinon.assert.calledOnce(handles[0].terminate);
    expect(handles[1].options.env).deep.eq({ FOO: 'baz' });
  });

  it('should start a new Vitest worker when the test environment differs from the parked worker', async () => {
    await stopCleanly(await startWorker(), handles[0]);

    await startWorker(
      poolOptions({ environment: { name: 'jsdom', options: null } }),
    );

    expect(handles).lengthOf(2);
    sinon.assert.calledOnce(handles[0].terminate);
  });

  it('should start a new Vitest worker when the test environment options differ from the parked worker', async () => {
    await stopCleanly(await startWorker(), handles[0]);

    await startWorker(
      poolOptions({
        environment: { name: 'node', options: { url: 'http://x' } },
      }),
    );

    expect(handles).lengthOf(2);
  });

  it('should start a new Vitest worker when the env has more keys than the parked worker', async () => {
    await stopCleanly(await startWorker(), handles[0]);

    await startWorker(poolOptions({ env: { FOO: 'bar', BAZ: 'qux' } }));

    expect(handles).lengthOf(2);
  });

  it('should start a new Vitest worker when the execArgv differs from the parked worker', async () => {
    await stopCleanly(await startWorker(), handles[0]);

    await startWorker(poolOptions({ execArgv: ['--conditions=browser'] }));

    expect(handles).lengthOf(2);
    sinon.assert.calledOnce(handles[0].terminate);
  });

  it('should reuse the parked worker when env, execArgv and environment are equal but not the same instances', async () => {
    await stopCleanly(await startWorker(), handles[0]);

    await startWorker(
      poolOptions({
        env: { FOO: 'bar' },
        execArgv: ['--conditions=node'],
        environment: { name: 'node', options: null },
      }),
    );

    expect(handles).lengthOf(1);
  });

  it('should drop a parked worker that exited', async () => {
    await stopCleanly(await startWorker(), handles[0]);

    handles[0].emit('exit', 1);
    await startWorker();

    expect(handles).lengthOf(2);
    sinon.assert.notCalled(handles[0].terminate);
  });

  it('should terminate and drop a parked worker that emitted an error', async () => {
    await stopCleanly(await startWorker(), handles[0]);

    handles[0].emit('error', new Error('crash'));
    await startWorker();

    expect(handles).lengthOf(2);
    sinon.assert.calledOnce(handles[0].terminate);
  });

  it('should park at most one Vitest worker', async () => {
    const firstWorker = await startWorker();
    const secondWorker = await startWorker();
    await stopCleanly(firstWorker, handles[0]);

    await stopCleanly(secondWorker, handles[1]);

    sinon.assert.calledOnce(handles[0].terminate);
    sinon.assert.notCalled(handles[1].terminate);
  });

  describe(ReusablePool.prototype.dispose.name, () => {
    it('should terminate the parked worker', async () => {
      await stopCleanly(await startWorker(), handles[0]);

      await sut.dispose();

      sinon.assert.calledOnce(handles[0].terminate);
    });

    it('should not throw when no worker is parked', async () => {
      await expect(sut.dispose()).not.rejected;
    });
  });
});
