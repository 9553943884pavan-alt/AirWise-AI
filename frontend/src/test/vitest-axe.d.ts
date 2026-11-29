import type { Assertion } from 'vitest';
import type { AxeResults } from 'axe-core';

interface AxeMatchers<R = unknown> {
  toHaveNoViolations(): R;
}

declare module 'vitest' {
  interface Assertion<T = unknown> extends AxeMatchers<T> {
    toHaveNoViolations(): T;
  }
  interface AsymmetricMatchersContaining extends AxeMatchers {
    toHaveNoViolations(): void;
  }
}

export type { AxeResults, Assertion };
