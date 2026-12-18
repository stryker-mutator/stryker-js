import { expect } from 'chai';

import { ResolvedJestConfig } from '../../../src/utils/resolved-jest-config.js';

describe(ResolvedJestConfig.name, () => {
  describe(ResolvedJestConfig.prototype.get.name, () => {
    it('should prefer the normalized value over the raw value', () => {
      const sut = new ResolvedJestConfig(
        { testEnvironment: 'jsdom' },
        { testEnvironment: '/resolved/jest-environment-jsdom/index.js' },
      );
      expect(sut.get('testEnvironment')).eq(
        '/resolved/jest-environment-jsdom/index.js',
      );
    });

    it('should return the normalized value when the raw value is not set', () => {
      const sut = new ResolvedJestConfig(
        {},
        { testEnvironment: '/resolved/jest-environment-jsdom/index.js' },
      );
      expect(sut.get('testEnvironment')).eq(
        '/resolved/jest-environment-jsdom/index.js',
      );
    });

    it('should fall back to the raw value when there is no normalized value', () => {
      const sut = new ResolvedJestConfig({ testEnvironment: 'jsdom' }, {});
      expect(sut.get('testEnvironment')).eq('jsdom');
    });

    it('should return undefined when neither is set', () => {
      const sut = new ResolvedJestConfig({}, {});
      expect(sut.get('testRunner')).undefined;
    });
  });

  describe('roots', () => {
    it('should return the raw roots when set', () => {
      const sut = new ResolvedJestConfig(
        { roots: ['test'] },
        { rootDir: '/root', roots: ['/root/test'] },
      );
      expect(sut.roots).deep.eq(['test']);
    });

    it('should return the normalized roots when they differ from the default', () => {
      const sut = new ResolvedJestConfig(
        {},
        { rootDir: '/root', roots: ['/root/test'] },
      );
      expect(sut.roots).deep.eq(['/root/test']);
    });

    it("should return undefined for jest's default roots", () => {
      const sut = new ResolvedJestConfig(
        {},
        { rootDir: '/root', roots: ['/root'] },
      );
      expect(sut.roots).undefined;
    });

    it('should return undefined when nothing was normalized', () => {
      const sut = new ResolvedJestConfig({}, {});
      expect(sut.roots).undefined;
    });
  });
});
