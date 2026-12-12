// Setup file for Vitest tests
// Handle node's undici Request issues with jsdom's AbortSignal

import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Only set up jsdom-specific mocks when running in jsdom environment
// Node environment doesn't need these
if (typeof document !== 'undefined') {
  // Node's undici Request rejects the AbortSignal that jsdom hands to React Router's data router.
  // The router only needs the URL for navigations in these tests, so a small holder is enough.
  class TestRequest {
    url: string;
    method = 'GET';
    constructor(input: string | URL) {
      this.url = String(input);
    }
  }

  Object.defineProperty(globalThis, 'Request', { value: TestRequest, configurable: true, writable: true });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// Skip shell tests that require DOM due to css-color/jsdom compatibility issue
// The tests are documented in tests/unit/shell.test.tsx