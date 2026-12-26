import '@testing-library/jest-dom/vitest';

class ResizeObserverMock {
  public observe(): void {
    // no-op for jsdom
  }
  public unobserve(): void {
    // no-op for jsdom
  }
  public disconnect(): void {
    // no-op for jsdom
  }
}

globalThis.ResizeObserver = ResizeObserverMock;
