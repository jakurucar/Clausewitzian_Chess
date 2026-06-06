import { useState, useCallback } from 'react';

function getInitial(key) {
  return localStorage.getItem(key) === 'true';
}

function setAttr(attr, value) {
  if (value) {
    document.documentElement.dataset[attr] = 'true';
  } else {
    delete document.documentElement.dataset[attr];
  }
}

export function useAccessibility() {
  const [isColorblind, setIsColorblind] = useState(() => getInitial('cw-colorblind'));
  const [isDyslexia, setIsDyslexia] = useState(() => getInitial('cw-dyslexia'));

  const toggleColorblind = useCallback(() => {
    setIsColorblind((prev) => {
      const next = !prev;
      setAttr('colorblind', next);
      localStorage.setItem('cw-colorblind', String(next));
      return next;
    });
  }, []);

  const toggleDyslexia = useCallback(() => {
    setIsDyslexia((prev) => {
      const next = !prev;
      setAttr('dyslexia', next);
      localStorage.setItem('cw-dyslexia', String(next));
      return next;
    });
  }, []);

  return { isColorblind, isDyslexia, toggleColorblind, toggleDyslexia };
}
