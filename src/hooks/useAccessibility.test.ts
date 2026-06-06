// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useAccessibility } from './useAccessibility';

type HookResult = ReturnType<typeof useAccessibility>;

let container: HTMLDivElement;
let root: Root;
let result: HookResult;

function renderHook() {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
    root.render(
      createElement(function Harness() {
        result = useAccessibility();
        return null;
      }),
    );
  });
}

function cleanup() {
  act(() => {
    root.unmount();
  });
  container.remove();
}

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.colorblind;
  delete document.documentElement.dataset.dyslexia;
  renderHook();
});

afterEach(() => {
  cleanup();
});

describe('useAccessibility — initial state', () => {
  it('defaults to both off when localStorage is empty', () => {
    expect(result.isColorblind).toBe(false);
    expect(result.isDyslexia).toBe(false);
  });

  it('reads colorblind=true from localStorage on mount', () => {
    cleanup();
    localStorage.setItem('cw-colorblind', 'true');
    renderHook();
    expect(result.isColorblind).toBe(true);
    expect(result.isDyslexia).toBe(false);
  });

  it('reads dyslexia=true from localStorage on mount', () => {
    cleanup();
    localStorage.setItem('cw-dyslexia', 'true');
    renderHook();
    expect(result.isDyslexia).toBe(true);
    expect(result.isColorblind).toBe(false);
  });
});

describe('useAccessibility — toggleColorblind', () => {
  it('sets isColorblind to true on first toggle', () => {
    act(() => result.toggleColorblind());
    expect(result.isColorblind).toBe(true);
  });

  it('sets data-colorblind attribute on documentElement', () => {
    act(() => result.toggleColorblind());
    expect(document.documentElement.dataset.colorblind).toBe('true');
  });

  it('writes cw-colorblind to localStorage', () => {
    act(() => result.toggleColorblind());
    expect(localStorage.getItem('cw-colorblind')).toBe('true');
  });

  it('removes data-colorblind attribute on second toggle', () => {
    act(() => result.toggleColorblind());
    act(() => result.toggleColorblind());
    expect(result.isColorblind).toBe(false);
    expect(document.documentElement.dataset.colorblind).toBeUndefined();
    expect(localStorage.getItem('cw-colorblind')).toBe('false');
  });
});

describe('useAccessibility — toggleDyslexia', () => {
  it('sets isDyslexia to true on first toggle', () => {
    act(() => result.toggleDyslexia());
    expect(result.isDyslexia).toBe(true);
  });

  it('sets data-dyslexia attribute on documentElement', () => {
    act(() => result.toggleDyslexia());
    expect(document.documentElement.dataset.dyslexia).toBe('true');
  });

  it('writes cw-dyslexia to localStorage', () => {
    act(() => result.toggleDyslexia());
    expect(localStorage.getItem('cw-dyslexia')).toBe('true');
  });

  it('removes data-dyslexia attribute on second toggle', () => {
    act(() => result.toggleDyslexia());
    act(() => result.toggleDyslexia());
    expect(result.isDyslexia).toBe(false);
    expect(document.documentElement.dataset.dyslexia).toBeUndefined();
    expect(localStorage.getItem('cw-dyslexia')).toBe('false');
  });
});

describe('useAccessibility — independence', () => {
  it('toggling colorblind does not affect dyslexia', () => {
    act(() => result.toggleColorblind());
    expect(result.isDyslexia).toBe(false);
    expect(document.documentElement.dataset.dyslexia).toBeUndefined();
  });

  it('toggling dyslexia does not affect colorblind', () => {
    act(() => result.toggleDyslexia());
    expect(result.isColorblind).toBe(false);
    expect(document.documentElement.dataset.colorblind).toBeUndefined();
  });

  it('both can be active simultaneously', () => {
    act(() => result.toggleColorblind());
    act(() => result.toggleDyslexia());
    expect(result.isColorblind).toBe(true);
    expect(result.isDyslexia).toBe(true);
  });
});
