import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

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

afterEach(() => {
  cleanup();
});
