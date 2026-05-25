import io from 'socket.io-client';

// Single connection shared across the entire app.
// Created once at module load — importing this file multiple times returns the same instance.
const socket = io({
  path: '/socket.io',
  autoConnect: false,   // caller controls when to connect (avoids connecting before login)
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 1000,
});

// Store the session token so Login.jsx can include it in the login emit.
// The server emits this immediately on connect; storing it here ensures it's
// available before the user (or test) clicks Connect.
socket.on('sessionToken', (token) => {
  sessionStorage.setItem('sessionToken', token);
});

// L-08: on reconnect, re-authenticate if we have a stored playerName and the
// user is not on the login page (i.e. they refreshed mid-session).
// sessionStorage is tab-scoped, so this reads the correct player's name (B-10).
socket.on('reconnect', () => {
  const storedName = sessionStorage.getItem('playerName');
  if (storedName && window.location.pathname !== '/login') {
    socket.emit('login', storedName);
  }
});

// Expose socket for E2E test control. Gated to test builds only — production
// builds with VITE_TEST_MODE unset will have this block stripped by Vite.
if (import.meta.env.VITE_TEST_MODE) {
  window.__socket = socket;
}

export default socket;
