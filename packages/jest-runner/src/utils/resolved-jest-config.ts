import type { Config } from '@jest/types';

/**
 * Keys that exist both in the raw config (`Config.InitialOptions`) and in jest's normalized config (`Config.ProjectConfig`).
 */
type SharedKey = keyof Config.InitialOptions & keyof Config.ProjectConfig;

/**
 * A read-only view of the jest config as jest itself will see it.
 *
 * Stryker hands jest a *raw* config (`Config.InitialOptions`), which jest normalizes on every run. Normalizing applies
 * the `preset` and fills in defaults. So the raw config doesn't hold every value jest will use: a value a preset supplies
 * is missing from it.
 *
 * The rule:
 * - **Decisions** (what Stryker does based on a config value: which test environment to wrap, which test runner is used,
 *   whether `roots` need to be extended) must read from this view.
 * - **Writes** go to the raw config. For keys jest merges with the preset itself (`setupFiles`, `setupFilesAfterEnv`,
 *   `globals`, `moduleNameMapper`, `transform`), adding to the raw value is enough. For every other key the raw value
 *   overrides the preset's, so an override that builds on the existing value must build on the value read from this view.
 *
 * Reading a key returns jest's normalized value, and the raw value only when normalizing gave none (e.g. it failed).
 * The normalized value is what jest actually uses: besides applying the preset, normalizing resolves module paths
 * (`'jsdom'`, `'jasmine2'`, `'<rootDir>/env.js'`, relative paths) the way jest does, so it names the exact module jest
 * would load.
 */
export class ResolvedJestConfig {
  constructor(
    private readonly raw: Readonly<Config.InitialOptions>,
    private readonly normalized: Readonly<Partial<Config.ProjectConfig>>,
  ) {}

  public get<K extends SharedKey>(
    key: K,
  ): Config.InitialOptions[K] | Config.ProjectConfig[K] | undefined {
    return this.normalized[key] ?? this.raw[key];
  }

  /**
   * The configured `roots`, or `undefined` when neither the config nor its preset sets them.
   * Jest's normalized default (`[rootDir]`) counts as not set.
   */
  public get roots(): string[] | undefined {
    if (this.raw.roots) {
      return this.raw.roots;
    }
    const { roots, rootDir } = this.normalized;
    if (roots && !(roots.length === 1 && roots[0] === rootDir)) {
      return roots;
    }
    return undefined;
  }
}
