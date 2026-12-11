// @ts-check
import io from 'socket.io-client';

/**
 * @typedef {import('socket.io-client').Socket<
 *   import('./types/socket-events').ServerToClientEvents,
 *   import('./types/socket-events').ClientToServerEvents
 * >} AppSocket
 */

// Single connection shared across the entire app.
// Created once at module load — importing this file multiple times returns the same instance.
const socket = /** @type {AppSocket} */ (
  io({
    path: '/socket.io',
    autoConnect: false, // caller controls when to connect (avoids connecting before login)
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
  })
);

// Store the session token so Login.jsx can include it in the login emit.
// The server emits this immediately on connect; storing it here ensures it's
// available before the user (or test) clicks Connect.
socket.on('sessionToken', (token) => {
  sessionStorage.setItem('sessionToken', token);
});

// On reconnect, re-bind to the existing server session via 'rejoin' rather than
// 'login' — the server's login handler rejects duplicate usernames, so reconnecting
// players need a separate path. socket.io.on (Manager-level) fires in Socket.io 4.x;
// socket.on('reconnect') does not.
socket.io.on('reconnect', () => {
  const storedName = sessionStorage.getItem('playerName');
  const token = sessionStorage.getItem('reconnectToken');
  if (storedName && token && window.location.pathname !== '/login') {
    socket.emit('rejoin', { userId: storedName, token });
  }
});

// Expose socket for E2E test control. Gated to test builds only — production
// builds with VITE_TEST_MODE unset will have this block stripped by Vite.
if (import.meta.env.VITE_TEST_MODE) {
  window.__socket = socket;
}

export default socket;
