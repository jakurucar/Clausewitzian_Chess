import { useEffect, useRef } from 'react';
import './Toast.css';

/**
 * Temporary in-game notification banner. Auto-dismisses after `duration` ms.
 * Props: message (string), visible (bool), onDismiss (fn), duration (ms, default 2500).
 */
export default function Toast({ message, visible, onDismiss, duration = 2500 }) {
  const timerRef = useRef(null);

  useEffect(() => {
    if (!visible) return;
    timerRef.current = setTimeout(() => {
      onDismiss?.();
    }, duration);
    return () => clearTimeout(timerRef.current);
  }, [visible, message, duration, onDismiss]);

  if (!visible) return null;

  return (
    <div className="cw-toast" role="status" aria-live="polite">
      {message}
    </div>
  );
}
