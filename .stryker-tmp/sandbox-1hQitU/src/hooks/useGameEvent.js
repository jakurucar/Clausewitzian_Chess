// @ts-nocheck
import { useEffect } from 'react';
import socket from '../socket';

/**
 * Subscribe to a socket.io event for the lifetime of the component.
 * Automatically removes the listener on unmount to prevent memory leaks.
 *
 * @param {string} event - socket.io event name
 * @param {Function} handler - called with event payload when event fires
 */
export function useGameEvent(event, handler) {
  useEffect(() => {
    socket.on(event, handler);
    return () => {
      socket.off(event, handler);
    };
  }, [event, handler]);
}
