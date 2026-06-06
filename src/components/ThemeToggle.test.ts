// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import ThemeToggle from './ThemeToggle';

let container: HTMLDivElement;
let root: Root;

function render() {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
    root.render(createElement(ThemeToggle));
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
  delete document.documentElement.dataset.theme;
  render();
});

afterEach(() => {
  cleanup();
});

function buttons() {
  return Array.from(container.querySelectorAll('button'));
}

function themeBtn() {
  return container.querySelector('[aria-label*="theme"]') as HTMLButtonElement;
}
function colorblindBtn() {
  return container.querySelector('[aria-label="Toggle colorblind mode"]') as HTMLButtonElement;
}
function dyslexiaBtn() {
  return container.querySelector('[aria-label="Toggle dyslexia font"]') as HTMLButtonElement;
}

describe('ThemeToggle — structure', () => {
  it('renders exactly 3 buttons', () => {
    expect(buttons()).toHaveLength(3);
  });

  it('theme button has an aria-label mentioning theme', () => {
    expect(themeBtn()).not.toBeNull();
  });

  it('colorblind button has correct aria-label', () => {
    expect(colorblindBtn()).not.toBeNull();
  });

  it('dyslexia button has correct aria-label', () => {
    expect(dyslexiaBtn()).not.toBeNull();
  });
});

describe('ThemeToggle — aria-pressed initial state', () => {
  it('colorblind button is not pressed initially', () => {
    expect(colorblindBtn().getAttribute('aria-pressed')).toBe('false');
  });

  it('dyslexia button is not pressed initially', () => {
    expect(dyslexiaBtn().getAttribute('aria-pressed')).toBe('false');
  });
});

describe('ThemeToggle — colorblind toggle', () => {
  it('sets aria-pressed=true after click', () => {
    act(() => colorblindBtn().click());
    expect(colorblindBtn().getAttribute('aria-pressed')).toBe('true');
  });

  it('sets data-colorblind on documentElement after click', () => {
    act(() => colorblindBtn().click());
    expect(document.documentElement.dataset.colorblind).toBe('true');
  });

  it('reverts aria-pressed on second click', () => {
    act(() => colorblindBtn().click());
    act(() => colorblindBtn().click());
    expect(colorblindBtn().getAttribute('aria-pressed')).toBe('false');
  });
});

describe('ThemeToggle — dyslexia toggle', () => {
  it('sets aria-pressed=true after click', () => {
    act(() => dyslexiaBtn().click());
    expect(dyslexiaBtn().getAttribute('aria-pressed')).toBe('true');
  });

  it('sets data-dyslexia on documentElement after click', () => {
    act(() => dyslexiaBtn().click());
    expect(document.documentElement.dataset.dyslexia).toBe('true');
  });

  it('reverts aria-pressed on second click', () => {
    act(() => dyslexiaBtn().click());
    act(() => dyslexiaBtn().click());
    expect(dyslexiaBtn().getAttribute('aria-pressed')).toBe('false');
  });
});

describe('ThemeToggle — theme toggle', () => {
  it('toggles theme to light on click from dark', () => {
    act(() => themeBtn().click());
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('toggles theme back to dark on second click', () => {
    act(() => themeBtn().click());
    act(() => themeBtn().click());
    expect(document.documentElement.dataset.theme).toBe('');
  });
});
