import { useEffect, useRef, useState } from 'react';
import { useTutorialStore } from '../store/tutorialStore';
import { TUTORIAL_STEPS } from '../tutorial/steps';

const MAX_ATTEMPTS = 10;
const POLL_INTERVAL = 100;
const CARD_WIDTH = 300;
const CARD_GAP = 12;

export default function TutorialTooltip({ page }) {
  const { active, page: activePage, step, next, prev, end } = useTutorialStore();
  const [rect, setRect] = useState(null);
  const intervalRef = useRef(null);

  const steps = TUTORIAL_STEPS[page] ?? [];
  const currentStep = steps[step];
  const isLast = step >= steps.length - 1;

  const visible = active && activePage === page && steps.length > 0;

  useEffect(() => {
    if (!visible || !currentStep) return;

    let attempts = 0;
    const id = setInterval(() => {
      attempts += 1;
      const el = document.querySelector(currentStep.selector);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
          if (attempts >= MAX_ATTEMPTS) {
            setRect(null);
            clearInterval(id);
          }
          return;
        }
        setRect(rect);
        clearInterval(id);
      } else if (attempts >= MAX_ATTEMPTS) {
        clearInterval(id);
        setRect(null);
      }
    }, POLL_INTERVAL);
    intervalRef.current = id;

    return () => {
      clearInterval(id);
      setRect(null);
    };
  }, [visible, currentStep, step]);

  if (!visible || !currentStep) return null;

  const vw = window.innerWidth;

  let spotlightStyle = {};
  let cardStyle = {};

  if (rect) {
    spotlightStyle = {
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    };

    const rawLeft = Math.min(Math.max(rect.left, CARD_GAP), vw - CARD_WIDTH - CARD_GAP);

    if (currentStep.position === 'bottom') {
      cardStyle = { top: rect.bottom + CARD_GAP, left: rawLeft };
    } else {
      cardStyle = { top: rect.top - CARD_GAP, left: rawLeft, transform: 'translateY(-100%)' };
    }
  } else {
    spotlightStyle = { display: 'none' };
    cardStyle = {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
    };
  }

  return (
    <div className="tut-backdrop" onClick={end} aria-hidden="true">
      <div className="tut-spotlight" style={spotlightStyle} onClick={(e) => e.stopPropagation()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Tutorial: ${currentStep.title}`}
        className={`tut-card tut-card--${currentStep.position ?? 'bottom'}`}
        style={cardStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tut-progress" aria-live="polite">
          {step + 1} / {steps.length}
        </div>
        <div className="tut-card__title">{currentStep.title}</div>
        <div className="tut-card__body">{currentStep.body}</div>
        <div className="tut-card__footer">
          {step > 0 && (
            <button className="tut-btn tut-btn--ghost" onClick={prev}>
              Back
            </button>
          )}
          <button className="tut-btn" onClick={isLast ? end : next}>
            {isLast ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
