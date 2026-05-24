import { Navigate } from 'react-router-dom';
import { useConnectionStore } from '../store/connectionStore';

export default function RequireAuth({ children }) {
  const playerName = useConnectionStore((s) => s.playerName);
  if (!playerName) return <Navigate to="/login" replace />;
  return children;
}
