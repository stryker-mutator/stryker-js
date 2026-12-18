---
title: Vitest Runner
custom_edit_url: https://github.com/stryker-mutator/stryker-js/edit/master/docs/vitest-runner.md
---

_Since v7.0_

A plugin to use the [vitest](https://vitest.dev/) test runner in Stryker.

## Install

Install `@stryker-mutator/vitest-runner` locally within your project folder, like so:

```bash
npm i --save-dev @stryker-mutator/vitest-runner
```

## Bring your own test runner

This plugin does not come packaged with it's own version of `vitest`, instead install your own version of `vitest` in your project. See [`@stryker-mutator/vitest-runner`'s package.json file](https://github.com/stryker-mutator/stryker-js/blob/master/packages/vitest-runner/package.json#L52) to discover the minimal required version of `vitest`.

## Configuring

You can configure the `@stryker-mutator/vitest-runner` using the `stryker.config.json` (or `stryker.config.js`) config file.

```json
{
  "testRunner": "vitest",
  "vitest": {
    "configFile": "vitest.config.js",
    "dir": "packages",
    "related": true
  }
}
```

### `vitest.configFile` [`string` | `undefined`]

Default: `undefined`

Specify a ['vitest.config.js' file](https://vitest.dev/config/) to be loaded. By default vitest will look for a `vitest.config.js` (or `.ts`) file in the root of your project.

### `vitest.dir` [`string` | `undefined`]

_Since v7.1_

Default: `undefined`

Configure the `--dir <path>` command line option. See https://vitest.dev/guide/cli.html#options.

### `vitest.related` [`boolean`]

Default: `true`

If set to `true`, Vitest will only run tests that are related to the mutated files. It uses the [`related`](https://vitest.dev/guide/cli.html#vitest-related) under the hood. Disable this if your test files don't import your source files directly, for example when using API calls to call your server code in integration tests.

### vitest.pool [`threads` | `forks` | `vmThreads` | `vmForks`]

_Since v10.1.0_

Default: `threads`

Pool used to run tests in. Look at the [Vitest documentation](https://vitest.dev/config/pool) for more information.

NOTE: The `vmForks` pool is not supported by Vitest versions below 1.0.0 since this was introduced in Vitest v1.

### `vitest.reuseWorkers` [`boolean`]

_Since v10.2.0_

Default: `false`

Reuse the Vitest pool worker (the worker thread or child process that runs your tests) between test runs. By default, Vitest starts a new pool worker for each test run, so each mutant pays the cost of loading your dependencies again. With `reuseWorkers` enabled, the pool worker stays alive and only your project's modules are reloaded at the start of each test run. Your dependencies in `node_modules` stay loaded.

This applies only to Vitest projects that:

- set [`isolate: false`](https://vitest.dev/config/isolate),
- use the `threads` or `forks` pool,
- do not set `experimental.viteModuleRunner: false`, and
- do not use browser mode.

It requires Vitest 4.0.16 or higher. In other cases, StrykerJS logs a warning and starts a new pool worker for each test run, as usual.

This option is disabled by default because it is built on Vitest APIs that Vitest marks as experimental: the custom pool API and `vitest/worker`. A minor Vitest release can change these APIs, so you choose when to rely on them.

Because the dependencies stay loaded, state that a dependency keeps in its own module (for example a cache in a library) is shared between test runs. Only enable this option when your tests also pass with `isolate: false` in a normal Vitest run.

## Non overridable options

The following options will be set by Stryker and cannot be overridden:

```javascript
{
  coverage: { enabled: false },
  includeTaskLocation: true,
  maxWorkers: 1,
  watch: false,
  bail: options.disableBail ? 0 : 1,
  onConsoleLog: () => false,
}
```

As you can see, the vitest runner:

- Will run your tests in a **single thread**  
  This is done because StrykerJS uses it's own [parallel workers](./parallel-workers.md).
- Will **bail** on the first test failure (unless you set `disableBail` to `true`).  
  This is done to boost performance.
- Will **disable code coverage reporting**  
  This is done because StrykerJS uses it's own [coverage analysis](./configuration.md#coverageanalysis-string), which _is_ supported.
- Will **report the location of each test**  
  This is done so [incremental mode](./incremental.md) can tell which tests changed.

## In-source testing

Vitest's [in-source testing](https://vitest.dev/guide/in-source.html) is supported. However, since your tests are in the same file as your code-under-test, you will need to make sure to exclude your tests from being mutated.

For example, you can add the Stryker disable comment (`// Stryker disable all`) right before `if (import.meta.vitest)` like so:

```diff
 export function add(...args: number[]) {
   return args.reduce((a, b) => a + b, 0)
 }


 // in-source test suites
+// Stryker disable all: Unit tests start here
 if (import.meta.vitest) {
   const { it, expect } = import.meta.vitest
   it('add', () => {
     expect(add(1, 2, 3)).toBe(6)
   })
 }
```

## Limitations

The vitest runner has the following limitations:

- Currently, only `threads: true` is supported. If you need it if off, please let us know by opening a [feature request](https://github.com/stryker-mutator/stryker-js/issues/new?assignees=&labels=%F0%9F%9A%80+Feature+request&projects=&template=feature_request.yml&title=[vitest]+allow+disabled+threads+mode).
- Currently, [Browser Mode](https://vitest.dev/guide/browser.html) is not supported. If you're using browser mode and want support for it in StrykerJS, please open a [feature request](https://github.com/stryker-mutator/stryker-js/issues/new?assignees=&labels=%F0%9F%9A%80+Feature+request&projects=&template=feature_request.yml&title=[vitest]+support+browser+mode)
- Your `coverageAnalysis` property is ignored. The vitest runner plugin will always use `"perTest"` coverage analysis (which yields the best performance anyway).
