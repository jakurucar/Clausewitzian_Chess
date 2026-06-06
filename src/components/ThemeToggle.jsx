import { useState } from 'react';
import { useAccessibility } from '../hooks/useAccessibility';

function getInitialTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState(getInitialTheme);
  const { isColorblind, isDyslexia, toggleColorblind, toggleDyslexia } = useAccessibility();

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next === 'dark' ? '' : 'light';
    localStorage.setItem('cw-theme', next);
    setTheme(next);
  }

  return (
    <div style={{ display: 'flex', gap: '4px' }}>
      <button
        className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon"
        title={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
        aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
        aria-pressed={theme === 'light'}
        onClick={toggleTheme}
      >
        {theme === 'light' ? '☀' : '☾'}
      </button>
      <button
        className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon"
        title="Toggle colorblind mode"
        aria-label="Toggle colorblind mode"
        aria-pressed={isColorblind}
        onClick={toggleColorblind}
      >
        ◑
      </button>
      <button
        className="cw-btn cw-btn--ghost cw-btn--sm cw-btn--icon"
        title="Toggle dyslexia font"
        aria-label="Toggle dyslexia font"
        aria-pressed={isDyslexia}
        onClick={toggleDyslexia}
      >
        Aa
      </button>
    </div>
  );
}
