import { useState, useEffect, useRef } from 'react';
import { Chessboard } from 'react-chessboard';

export default function GamePreviewLoop({ games }) {
  const [gameIdx, setGameIdx] = useState(0);
  const [moveIdx, setMoveIdx] = useState(0);
  const gameIdxRef = useRef(gameIdx);
  useEffect(() => { gameIdxRef.current = gameIdx; }, [gameIdx]);

  useEffect(() => {
    const id = setInterval(() => {
      setMoveIdx((prev) => {
        const idx = gameIdxRef.current;
        const game = games[idx];
        if (prev + 1 >= game.length) {
          setGameIdx((g) => (g + 1) % games.length);
          return 0;
        }
        return prev + 1;
      });
    }, 800);
    return () => clearInterval(id);
  }, [games]);

  const fen = games[gameIdx][moveIdx];

  return (
    <div className="lg-preview" aria-hidden="true">
      <Chessboard
        position={fen}
        allowDragging={false}
        showBoardNotation={false}
        boardWidth={320}
      />
    </div>
  );
}
