import { useTutorialStore } from '../store/tutorialStore';

export default function TutorialButton({ page }) {
  const start = useTutorialStore((s) => s.start);

  return (
    <button
      className="tut-help-btn"
      onClick={() => start(page)}
      aria-label="Open tutorial"
    >
      ?
    </button>
  );
}
