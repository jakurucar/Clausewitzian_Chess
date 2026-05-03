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

export default socket;
