# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [10.3.0](https://github.com/stryker-mutator/stryker-js/compare/v10.2.0...v10.3.0) (2026-12-27)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

# [10.2.0](https://github.com/stryker-mutator/stryker-js/compare/v10.1.1...v10.2.0) (2026-12-18)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

## [10.1.1](https://github.com/stryker-mutator/stryker-js/compare/v10.1.0...v10.1.1) (2026-10-23)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

# [10.1.0](https://github.com/stryker-mutator/stryker-js/compare/v10.0.0...v10.1.0) (2026-10-23)

### Bug Fixes

- **vitest-runner:** do not select tests whose name only starts with a filtered name ([#6246](https://github.com/stryker-mutator/stryker-js/issues/6246)) ([6ad4adb](https://github.com/stryker-mutator/stryker-js/commit/6ad4adbe21a30dcc1cdb4c22ab4304e02fe9d32e))
- **vitest-runner:** report mutant collection failures instead of surviving mutants ([#6269](https://github.com/stryker-mutator/stryker-js/issues/6269)) ([cf5695e](https://github.com/stryker-mutator/stryker-js/commit/cf5695e88fac6063dc0fc172f4443fa513cd85f0))

### Features

- add opt-in mutation-phase test timing diagnostics with sidecar reporter ([#5866](https://github.com/stryker-mutator/stryker-js/issues/5866)) ([201dce8](https://github.com/stryker-mutator/stryker-js/commit/201dce8efee34fa04e05b6474800a5d2fc8791d3))
- **core:** report mutant `duration` in the mutation report ([#6252](https://github.com/stryker-mutator/stryker-js/issues/6252)) ([7284a4a](https://github.com/stryker-mutator/stryker-js/commit/7284a4a20daca496e49dfb9e534a4d2be41d0c2e)), closes [#5866](https://github.com/stryker-mutator/stryker-js/issues/5866) [#5866](https://github.com/stryker-mutator/stryker-js/issues/5866)
- **vitest-runner:** report test locations ([#6188](https://github.com/stryker-mutator/stryker-js/issues/6188)) ([f2a49ff](https://github.com/stryker-mutator/stryker-js/commit/f2a49ff02437e3b7fe2682dba808ac93039895bf)), closes [#6186](https://github.com/stryker-mutator/stryker-js/issues/6186)
- **vitest-runner:** support vitest pool options ([#6268](https://github.com/stryker-mutator/stryker-js/issues/6268)) ([3073ea2](https://github.com/stryker-mutator/stryker-js/commit/3073ea2c4ef0402953347cff92db8f6b62d64de9)), closes [#6236](https://github.com/stryker-mutator/stryker-js/issues/6236) [#5982](https://github.com/stryker-mutator/stryker-js/issues/5982) [#6223](https://github.com/stryker-mutator/stryker-js/issues/6223)
- **vitest-runner:** support vitest v5 ([#6214](https://github.com/stryker-mutator/stryker-js/issues/6214)) ([10e2cca](https://github.com/stryker-mutator/stryker-js/commit/10e2cca959ea1e33fca94164186577b3074e7629))

# [10.0.0](https://github.com/stryker-mutator/stryker-js/compare/v9.6.1...v10.0.0) (2026-08-14)

### Bug Fixes

- **vitest-runner:** fix noisy vitest options & setup file warnings ([#6098](https://github.com/stryker-mutator/stryker-js/issues/6098)) ([58c4b85](https://github.com/stryker-mutator/stryker-js/commit/58c4b850fff61a7de232a42103f5745d01a46493))

### Features

- empty-expression-mutator ([#6012](https://github.com/stryker-mutator/stryker-js/issues/6012)) ([cc08738](https://github.com/stryker-mutator/stryker-js/commit/cc087380173e411ed4ba1960c2571db77eb0cce3)), closes [#5765](https://github.com/stryker-mutator/stryker-js/issues/5765)
- **node:** drop support for Node.js 20, require Node.js 22 or higher ([#6002](https://github.com/stryker-mutator/stryker-js/issues/6002)) ([425cb9f](https://github.com/stryker-mutator/stryker-js/commit/425cb9f7306d4c86b30a90f955c82429a465487b))

### BREAKING CHANGES

- **node:** Node.js 20 is no longer supported, please use Node.js 22 or higher.

## [9.6.1](https://github.com/stryker-mutator/stryker-js/compare/v9.6.0...v9.6.1) (2026-04-10)

### Bug Fixes

- **vitest-runner:** fix vitest runner mutant hitcount and coverage for v4.1 ([#5928](https://github.com/stryker-mutator/stryker-js/issues/5928)) ([56c1ae2](https://github.com/stryker-mutator/stryker-js/commit/56c1ae23c823d618c8ca591d2959ab2b6d7df44d))

# [9.6.0](https://github.com/stryker-mutator/stryker-js/compare/v9.5.1...v9.6.0) (2026-02-27)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

## [9.5.1](https://github.com/stryker-mutator/stryker-js/compare/v9.4.0...v9.5.1) (2026-02-02)

### Bug Fixes

- **vitest-runner:** fix ebusy warning on windows when concurrency >=2 ([#5671](https://github.com/stryker-mutator/stryker-js/issues/5671)) ([25a6d48](https://github.com/stryker-mutator/stryker-js/commit/25a6d48b73ea1e0d5b82e9df42b39af03becfb3e)), closes [#5670](https://github.com/stryker-mutator/stryker-js/issues/5670)
- **vitest-runner:** support Vitest fixtures (test.extend) ([#5721](https://github.com/stryker-mutator/stryker-js/issues/5721)) ([d8ac0e9](https://github.com/stryker-mutator/stryker-js/commit/d8ac0e9e6dcdfb3878bce37f3ac53ae6c6369677)), closes [#5459](https://github.com/stryker-mutator/stryker-js/issues/5459)
- **vitest:** resolve dual instance problem with Vitest plugins ([#5745](https://github.com/stryker-mutator/stryker-js/issues/5745)) ([c0169e8](https://github.com/stryker-mutator/stryker-js/commit/c0169e855e3a7bd218aba330c90fa0a5658f6944))

### Features

- add --testFiles option to limit which tests are executing ([#5713](https://github.com/stryker-mutator/stryker-js/issues/5713)) ([6a96659](https://github.com/stryker-mutator/stryker-js/commit/6a96659f3626a6d6674446dbd304370e33e4cbd3))

# [9.5.0](https://github.com/stryker-mutator/stryker-js/compare/v9.4.0...v9.5.0) (2026-01-30)

### Bug Fixes

- **vitest-runner:** fix ebusy warning on windows when concurrency >=2 ([#5671](https://github.com/stryker-mutator/stryker-js/issues/5671)) ([25a6d48](https://github.com/stryker-mutator/stryker-js/commit/25a6d48b73ea1e0d5b82e9df42b39af03becfb3e)), closes [#5670](https://github.com/stryker-mutator/stryker-js/issues/5670)
- **vitest-runner:** support Vitest fixtures (test.extend) ([#5721](https://github.com/stryker-mutator/stryker-js/issues/5721)) ([d8ac0e9](https://github.com/stryker-mutator/stryker-js/commit/d8ac0e9e6dcdfb3878bce37f3ac53ae6c6369677)), closes [#5459](https://github.com/stryker-mutator/stryker-js/issues/5459)
- **vitest:** resolve dual instance problem with Vitest plugins ([#5745](https://github.com/stryker-mutator/stryker-js/issues/5745)) ([c0169e8](https://github.com/stryker-mutator/stryker-js/commit/c0169e855e3a7bd218aba330c90fa0a5658f6944))

### Features

- add --testFiles option to limit which tests are executing ([#5713](https://github.com/stryker-mutator/stryker-js/issues/5713)) ([6a96659](https://github.com/stryker-mutator/stryker-js/commit/6a96659f3626a6d6674446dbd304370e33e4cbd3))

# [9.4.0](https://github.com/stryker-mutator/stryker-js/compare/v9.3.0...v9.4.0) (2025-11-23)

### Bug Fixes

- **vitest-runner:** detect suite-level failures when test is skipped ([#5588](https://github.com/stryker-mutator/stryker-js/issues/5588)) ([2b7e98d](https://github.com/stryker-mutator/stryker-js/commit/2b7e98d2a2254ec3e1556641f0920c0ed668bcd9))

### Features

- **vitest:** support vitest v4 ([#5360](https://github.com/stryker-mutator/stryker-js/issues/5360)) ([3ba417d](https://github.com/stryker-mutator/stryker-js/commit/3ba417d2595c41710ad79776732e59bcf391c231))

# [9.3.0](https://github.com/stryker-mutator/stryker-js/compare/v9.2.0...v9.3.0) (2025-10-28)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

# [9.2.0](https://github.com/stryker-mutator/stryker-js/compare/v9.1.1...v9.2.0) (2025-10-04)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

## [9.1.1](https://github.com/stryker-mutator/stryker-js/compare/v9.1.0...v9.1.1) (2025-08-30)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

# [9.1.0](https://github.com/stryker-mutator/stryker-js/compare/v9.0.1...v9.1.0) (2025-08-30)

### Bug Fixes

- **vitest:** race condition in init ([#5380](https://github.com/stryker-mutator/stryker-js/issues/5380)) ([949a93f](https://github.com/stryker-mutator/stryker-js/commit/949a93fd7a048a9b8de0535c30cdcdb2cdd587ff))

### Features

- **core:** implement the mutation server protocol (MSP) ([#5086](https://github.com/stryker-mutator/stryker-js/issues/5086)) ([6ab231d](https://github.com/stryker-mutator/stryker-js/commit/6ab231d8d05124a085271b8f55ba7de534042253))
- **vitest:** support `vitest related` ([#5466](https://github.com/stryker-mutator/stryker-js/issues/5466)) ([42767af](https://github.com/stryker-mutator/stryker-js/commit/42767af9317cbddaa610846c2682a8ceb034a68d))

## [9.0.1](https://github.com/stryker-mutator/stryker-js/compare/v9.0.0...v9.0.1) (2025-05-14)

### Bug Fixes

- **vitest:** copy stryker setup locally to support browser mode ([#5306](https://github.com/stryker-mutator/stryker-js/issues/5306)) ([309eb5b](https://github.com/stryker-mutator/stryker-js/commit/309eb5bb328998d6b9eb89f263dd4f7b1be95c61))

# [9.0.0](https://github.com/stryker-mutator/stryker-js/compare/v8.7.1...v9.0.0) (2025-05-13)

### Bug Fixes

- **deps:** update dependency tslib to v2.8.1 ([#5075](https://github.com/stryker-mutator/stryker-js/issues/5075)) ([f069348](https://github.com/stryker-mutator/stryker-js/commit/f069348db3ed1a7af27b058d629fa0dc2472df9c))
- **vitest-runner:** Ensure no test failure screenshots from Vitest ([#5243](https://github.com/stryker-mutator/stryker-js/issues/5243)) ([20f8d1b](https://github.com/stryker-mutator/stryker-js/commit/20f8d1b77aed74f7bd0230d5743d3b912cf2323c))

### Features

- **vitest-runner:** support vitest 3 browser mode ([6f4c1f0](https://github.com/stryker-mutator/stryker-js/commit/6f4c1f0c08674eb2bf05f0d0b4435f646e1f9980))

### BREAKING CHANGES

- **vitest-runner:** vitest runner now supports vitest v2 or higher

## [8.7.1](https://github.com/stryker-mutator/stryker-js/compare/v8.7.0...v8.7.1) (2024-12-11)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

# [8.7.0](https://github.com/stryker-mutator/stryker-js/compare/v8.6.0...v8.7.0) (2024-12-06)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

# [8.6.0](https://github.com/stryker-mutator/stryker-js/compare/v8.5.0...v8.6.0) (2024-09-29)

### Bug Fixes

- **deps:** update dependency tslib to v2.7.0 ([#4981](https://github.com/stryker-mutator/stryker-js/issues/4981)) ([4bdef40](https://github.com/stryker-mutator/stryker-js/commit/4bdef401f3619da3df3ddb8f8e04464185faee0e))

# [8.5.0](https://github.com/stryker-mutator/stryker-js/compare/v8.4.0...v8.5.0) (2024-08-11)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

# [8.4.0](https://github.com/stryker-mutator/stryker-js/compare/v8.3.0...v8.4.0) (2024-08-06)

### Bug Fixes

- **node-18:** revert changes to support node 18 again ([#4935](https://github.com/stryker-mutator/stryker-js/issues/4935)) ([42162bd](https://github.com/stryker-mutator/stryker-js/commit/42162bd36edd5a9f63beff10303259cfff709b0b))

# [8.3.0](https://github.com/stryker-mutator/stryker-js/compare/v8.2.6...v8.3.0) (2024-08-01)

### Features

- **deps:** update dependencies ([#4894](https://github.com/stryker-mutator/stryker-js/issues/4894)) ([eb61333](https://github.com/stryker-mutator/stryker-js/commit/eb61333a8640edfb4c60dbe456d5192dc6b8eeb9))

## [8.2.6](https://github.com/stryker-mutator/stryker-js/compare/v8.2.5...v8.2.6) (2024-02-25)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

## [8.2.5](https://github.com/stryker-mutator/stryker-js/compare/v8.2.4...v8.2.5) (2024-02-20)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

## [8.2.4](https://github.com/stryker-mutator/stryker-js/compare/v8.2.3...v8.2.4) (2024-02-19)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

## [8.2.3](https://github.com/stryker-mutator/stryker-js/compare/v8.2.2...v8.2.3) (2024-02-03)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

## [8.2.2](https://github.com/stryker-mutator/stryker-js/compare/v8.2.1...v8.2.2) (2024-01-29)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

## [8.2.1](https://github.com/stryker-mutator/stryker-js/compare/v8.2.0...v8.2.1) (2024-01-29)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

# [8.2.0](https://github.com/stryker-mutator/stryker-js/compare/v8.1.0...v8.2.0) (2024-01-29)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

# [8.1.0](https://github.com/stryker-mutator/stryker-js/compare/v8.0.0...v8.1.0) (2024-01-29)

### Bug Fixes

- **deps:** update a lot of dependencies ([#4691](https://github.com/stryker-mutator/stryker-js/issues/4691)) ([5b45fa6](https://github.com/stryker-mutator/stryker-js/commit/5b45fa6fb318393378e8dc17ce43fc5e071ddce7))

# [8.0.0](https://github.com/stryker-mutator/stryker-js/compare/v7.3.0...v8.0.0) (2023-11-30)

### Features

- **vitest:** support browser mode ([#4628](https://github.com/stryker-mutator/stryker-js/issues/4628)) ([3d02969](https://github.com/stryker-mutator/stryker-js/commit/3d0296914e455fd3a1fa754ffa4711368af036c0))

# [7.3.0](https://github.com/stryker-mutator/stryker-js/compare/v7.2.0...v7.3.0) (2023-10-15)

### Bug Fixes

- **package:** don't publish test and tsbuildinfo. ([#4464](https://github.com/stryker-mutator/stryker-js/issues/4464)) ([ae3d2d8](https://github.com/stryker-mutator/stryker-js/commit/ae3d2d8f6bd92be73dface5cc7e08589872a4d60))

# [7.2.0](https://github.com/stryker-mutator/stryker-js/compare/v7.1.1...v7.2.0) (2023-10-02)

### Bug Fixes

- **npm package:** ignore unused files ([#4405](https://github.com/stryker-mutator/stryker-js/issues/4405)) ([f14e789](https://github.com/stryker-mutator/stryker-js/commit/f14e78944652ceccd205ca1541465292e758c565))

## [7.1.1](https://github.com/stryker-mutator/stryker-js/compare/v7.1.0...v7.1.1) (2023-07-15)

### Bug Fixes

- **deps:** update dependency tslib to v2.6.0 ([#4335](https://github.com/stryker-mutator/stryker-js/issues/4335)) ([e4c00ef](https://github.com/stryker-mutator/stryker-js/commit/e4c00ef9cddcc72b1bf0df5f10893933caaed7ef))

### Features

- **vitest-runner:** Support JSDOM ([#4359](https://github.com/stryker-mutator/stryker-js/issues/4359)) ([cef1689](https://github.com/stryker-mutator/stryker-js/commit/cef1689c173f161622f8de2fbaa34e4abecc8bd4))

# [7.1.0](https://github.com/stryker-mutator/stryker-js/compare/v7.0.2...v7.1.0) (2023-06-24)

### Bug Fixes

- **vitest:** allow `dispose` without `init` ([#4284](https://github.com/stryker-mutator/stryker-js/issues/4284)) ([55464e0](https://github.com/stryker-mutator/stryker-js/commit/55464e0ec975667899847d9e8c08c42610cde014))
- **vitest:** harden against forgotten `await` ([#4319](https://github.com/stryker-mutator/stryker-js/issues/4319)) ([441b645](https://github.com/stryker-mutator/stryker-js/commit/441b6451bf72a7d3ca8deb1e6daa15f3846b1d59))

### Features

- **vitest-runner:** add `"dir"` config option ([#4329](https://github.com/stryker-mutator/stryker-js/issues/4329)) ([eb06075](https://github.com/stryker-mutator/stryker-js/commit/eb06075c27b05a64b76156bd3a67d1e7cee6959b))
- **vitest:** set NODE_ENV to test ([#4290](https://github.com/stryker-mutator/stryker-js/issues/4290)) ([40033f6](https://github.com/stryker-mutator/stryker-js/commit/40033f62e23c00c079cc58c1e6adadf57536b8df))

## [7.0.2](https://github.com/stryker-mutator/stryker-js/compare/v7.0.1...v7.0.2) (2023-06-08)

**Note:** Version bump only for package @stryker-mutator/vitest-runner

## [7.0.1](https://github.com/stryker-mutator/stryker-js/compare/v7.0.0...v7.0.1) (2023-06-03)

### Bug Fixes

- **deps:** update `@stryker-mutator/core` peer dep ([9dd4a76](https://github.com/stryker-mutator/stryker-js/commit/9dd4a767d30830861a3e997266a6491fae799acd))

# [7.0.0](https://github.com/stryker-mutator/stryker-js/compare/v6.4.2...v7.0.0) (2023-06-02)

### Bug Fixes

- **vitest:** explicitly error when browser-mode is enabled ([#4243](https://github.com/stryker-mutator/stryker-js/issues/4243)) ([e70ff30](https://github.com/stryker-mutator/stryker-js/commit/e70ff3044a60f98cf03f2c5c593b58f43e595d62))
- **vitest:** use cwd for communication dir ([#4217](https://github.com/stryker-mutator/stryker-js/issues/4217)) ([736d97c](https://github.com/stryker-mutator/stryker-js/commit/736d97c39e3191a5acbc7ab012c31d2971345267))

### Features

- **vitest:** support `bail` ([#4239](https://github.com/stryker-mutator/stryker-js/issues/4239)) ([6b2eb4d](https://github.com/stryker-mutator/stryker-js/commit/6b2eb4d6ede903f3f1abeea821fa994f1983ae4c))
- **vitest:** support vitest test runner ([7394e95](https://github.com/stryker-mutator/stryker-js/commit/7394e95ff27361c39755a60b53ba0839080cadfc))
