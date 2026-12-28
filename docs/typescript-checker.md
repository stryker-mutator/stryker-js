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
🎁 Supports single projects and project references with either checker.

## Install

First, install Stryker itself (you can follow the [getting started](./getting-started.md))

Install the checker alongside the TypeScript compiler used by your project.

```bash
npm install --save-dev @stryker-mutator/typescript-checker
```

## Configuring

Enable the checker in `stryker.config.json`. Stryker selects the implementation from the version of TypeScript installed in your project.

```json
{
  "checkers": ["typescript"]
}
```

| Installed TypeScript | Behavior |
| --- | --- |
| 3.6 through 6.x | Uses the classic checker, including support for project references. |
| 7.0.x | Unsupported. Upgrade to TypeScript 7.1 or later. |
| 7.1 and later | Uses the native compiler API, including support for project references. |

### Migrating from the native preview

Remove `typescriptChecker.experimentalNativePreview` from your configuration.
If TypeScript 7.1 or later is installed as `typescript`, no other change is needed. If you installed it under an alias, set `typescriptChecker.typescriptModule` to that alias.

### `typescriptChecker.typescriptModule` [`string`]

Default: `'typescript'`

Stryker resolves this package from the directory of your `tsconfigFile`, using the normal Node.js module resolution (so it also finds packages installed in a parent directory, such as a monorepo root). The selected package supplies both the version and the compiler API.

For example, if other tools still need TypeScript 6 as `typescript`, install TypeScript 7.1 alongside it with `npm install --save-dev @typescript/native@npm:typescript@7.1.2`. Then select the alias in your Stryker configuration.

```json
{
  "checkers": ["typescript"],
  "typescriptChecker": {
    "typescriptModule": "@typescript/native"
  }
}
```

You can also select a classic compiler by its package name. If Stryker cannot load the configured package, the run fails.

The native checker checks one mutant at a time to identify changes that cause errors in other files.
It ignores `prioritizePerformanceOverAccuracy`. With project references, it opens every project in the reference graph and reads referenced projects from their source files, so no build is needed beforehand.

For projects with `declaration` or `composite` enabled, the native checker also checks whether TypeScript can describe the exported types in a declaration file.
A mutant can cause a `CompileError` in a consuming project even when the changed code runs. The checker writes no declaration files.

### `tsconfigFile` [`string`]

Default: `'tsconfig.json'`

The path to your [tsconfig](https://www.typescriptlang.org/docs/handbook/tsconfig-json.html). When your tsconfig.json file has project references, the classic checker enables `--build` mode automatically, and the native checker type checks all referenced projects.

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

### `typescriptChecker.prioritizePerformanceOverAccuracy` [`boolean`]

Default: `true`

The classic checker can check multiple mutants together to improve speed. Grouping can leave some compiler errors undetected.
Set this option to `false` to check mutants individually for greater accuracy.

## Peer dependencies

The `@stryker-mutator/typescript-checker` package for `stryker` to enable `typescript` support. As such, you should make sure you have the correct versions of its dependencies installed:

- `typescript`
- `@stryker-mutator/core`

For the current versions, see the `peerDependencies` section in the [package.json](https://github.com/stryker-mutator/stryker-js/blob/master/packages/typescript-checker/package.json).

## Load the plugin

In this plugin the `@stryker-mutator/typescript-checker`' must be loaded into Stryker.
The easiest way to achieve this, is _not have a `plugins` section_ in your config file. That way, all plugins starting with `"@stryker-mutator/"` will be loaded.

If you do decide to choose specific modules, don't forget to add `"@stryker-mutator/typescript-checker"` to the list of plugins to load.
