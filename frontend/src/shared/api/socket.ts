import { io, Socket } from 'socket.io-client';
import { getApiBaseUrl } from '@/shared/utils/apiUrl';

let socket: Socket | null = null;

/**
 * Возвращает единственный экземпляр Socket.IO клиента.
 * URL берётся из getApiBaseUrl() (как и для REST API):
 * - production (не localhost): '' (same-origin, Nginx проксирует /socket.io на backend)
 * - localhost: http://localhost:3000 (backend)
 * Создаётся только в браузере; при SSR не подключаемся.
 */
export const getSocket = (): Socket => {
  if (!socket) {
    if (typeof window === 'undefined') {
      throw new Error('getSocket() must be called in the browser');
    }
    const baseURL = getApiBaseUrl();
    socket = io(baseURL || window.location.origin, {
      path: '/socket.io',
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
      reconnectionDelayMax: 5000,
      timeout: 20000,
      withCredentials: false,
    });
  }
  return socket;
};

export const disconnectSocket = (): void => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
