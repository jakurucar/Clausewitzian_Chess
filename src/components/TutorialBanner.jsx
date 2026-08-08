import { useEffect, useRef, useState } from 'react';
import { useTutorialStore } from '../store/tutorialStore';

const AUTO_DISMISS_MS = 3000;

export default function TutorialBanner({ page }) {
  const { seen, start, markSeen } = useTutorialStore();
  const [visible, setVisible] = useState(!seen[page]);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!visible) return;

    timerRef.current = setTimeout(() => {
      markSeen(page);
      setVisible(false);
    }, AUTO_DISMISS_MS);

    return () => clearTimeout(timerRef.current);
  }, [visible, page, markSeen]);

  if (!visible || seen[page]) return null;

  function handleShow() {
    clearTimeout(timerRef.current);
    setVisible(false);
    start(page);
  }

  function handleDismiss() {
    clearTimeout(timerRef.current);
    markSeen(page);
    setVisible(false);
  }

  return (
    <div className="tut-banner">
      <span>Tutorial available</span>
      <button onClick={handleShow}>Show me</button>
      <button className="tut-banner__close" onClick={handleDismiss}>
        ×
      </button>
    </div>
  );
}
