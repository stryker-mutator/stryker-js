---
title: TypeScript Checker
custom_edit_url: https://github.com/stryker-mutator/stryker-js/edit/master/docs/typescript-checker.md
---

A TypeScript type checker plugin for Stryker, the ~~JavaScript~~ _TypeScript_ Mutation testing framework.
This plugin enables type checking on mutants, so you won't have to waste time on mutants which result in a type error.

## Features

👽 Type check each mutant. Invalid mutants will be marked as `CompileError` in your Stryker report.<br />
🧒 Easy to setup, only your `tsconfig.json` file is needed.<br />
🔢 Type check is done in-memory, no side effects on disk.<br />
🎁 Check single projects with either checker, or use the classic checker for project references (`--build` mode).

## Install

First, install Stryker itself (you can follow the [getting started](./getting-started.md))

Next, install this package:

```bash
npm install --save-dev @stryker-mutator/typescript-checker
```

## Configuring

You can configure the typescript checker in the `stryker.config.json` (or `stryker.config.js`) file.

```json
{
  "checkers": ["typescript"],
  "tsconfigFile": "tsconfig.json",
  "typescriptChecker": {
    "prioritizePerformanceOverAccuracy": true
  }
}
```

### `tsconfigFile` [`string`]

Default: `'tsconfig.json'`

The path to your [tsconfig](https://www.typescriptlang.org/docs/handbook/tsconfig-json.html). The classic checker enables `--build` mode automatically when it finds project references in your tsconfig.json file.

_Note: the following compiler options are always overridden by @stryker-mutator/typescript-checker to avoid false positives. See [issue 391](https://github.com/stryker-mutator/stryker-js/issues/391#issue-259829320) for more information on this_

```json
{
  "compilerOptions": {
    "allowUnreachableCode": true,
    "noUnusedLocals": false,
    "noUnusedParameters": false
  }
}
```

### `typescriptChecker.experimentalNativePreview` [`boolean`]

Default: `false`

The native checker requires TypeScript `>=7.1.0 <8` and a single project. Enable it in `stryker.config.json`.

```json
{
  "checkers": ["typescript"],
  "typescriptChecker": {
    "experimentalNativePreview": true
  }
}
```

If your project already uses a supported TypeScript version directly, no alias is required.
To install it directly, run the following command.

```bash
npm install --save-dev typescript@7.1.2
```

If other tools still need the classic TypeScript API, keep your existing `typescript` dependency and install the native compiler under the `@typescript/native` alias.
If you used the TypeScript 7.0 preview, run the same command to upgrade the alias. Your Stryker configuration stays the same.

```bash
npm install --save-dev @typescript/native@npm:typescript@7.1.2
```

The native checker checks one mutant at a time so it can identify the change that caused an error in another file.
It ignores `prioritizePerformanceOverAccuracy`. It does not support project references.
For projects that need references, use the classic checker with TypeScript 6 or earlier.

### `typescriptChecker.prioritizePerformanceOverAccuracy` [`boolean`]

Default: `true`

Sets the performance strategy for the typescript-checker. Defaults to `true` which the fastest strategy with the consequence of losing some accuracy. The accuracy that is lost comes down to having mutants with a status other than `CompileError` while they should have this status. This result in a report that may not be 100% accurate. Setting this option to `false` results in an accurate report but may take (way) longer.

## Peer dependencies

The `@stryker-mutator/typescript-checker` package for `stryker` to enable `typescript` support. As such, you should make sure you have the correct versions of its dependencies installed:

- `typescript`
- `@stryker-mutator/core`

For the current versions, see the `peerDependencies` section in the [package.json](https://github.com/stryker-mutator/stryker-js/blob/master/packages/typescript-checker/package.json).

## Load the plugin

In this plugin the `@stryker-mutator/typescript-checker`' must be loaded into Stryker.
The easiest way to achieve this, is _not have a `plugins` section_ in your config file. That way, all plugins starting with `"@stryker-mutator/"` will be loaded.

If you do decide to choose specific modules, don't forget to add `"@stryker-mutator/typescript-checker"` to the list of plugins to load.
