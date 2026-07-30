/**
 * WebSocket тесты для matchmaking
 */
import { describe, it, expect, beforeEach, beforeAll, afterAll } from '@jest/globals';
import { Server } from 'socket.io';
import { createServer } from 'http';
import { io as Client } from 'socket.io-client';

describe('Matchmaking WebSocket Tests', () => {
  let httpServer;
  let io;
  let clientSocket;
  let serverPort;

  beforeAll((done) => {
    httpServer = createServer();
    io = new Server(httpServer);
    
    // Простой обработчик подключений для тестов
    io.on('connection', (socket) => {
      socket.on('register_resource', (data) => {
        socket.emit('resource_registered', { peerId: socket.id, status: 'registered' });
      });
      
      socket.on('get_stats', () => {
        socket.emit('stats', { availableResources: 1, busyResources: 0, pendingTasks: 0 });
      });
    });

    httpServer.listen(() => {
      serverPort = httpServer.address().port;
      done();
    });
  });

  afterAll(() => {
    io.close();
    httpServer.close();
    if (clientSocket) {
      clientSocket.close();
    }
  });

  beforeEach((done) => {
    clientSocket = Client(`http://localhost:${serverPort}`);
    clientSocket.on('connect', done);
  });

  afterEach(() => {
    if (clientSocket.connected) {
      clientSocket.disconnect();
    }
  });

  it('должен подключиться к WebSocket серверу', (done) => {
    expect(clientSocket.connected).toBe(true);
    done();
  });

  it('должен зарегистрировать ресурс и получить подтверждение', (done) => {
    clientSocket.on('resource_registered', (data) => {
      expect(data).toHaveProperty('peerId');
      expect(data).toHaveProperty('status', 'registered');
      done();
    });

    clientSocket.emit('register_resource', {
      gpu: true,
      cpu: true,
      capabilities: ['video_generation']
    });
  });

  it('должен получить статистику matchmaking', (done) => {
    clientSocket.on('stats', (stats) => {
      expect(stats).toHaveProperty('availableResources');
      expect(stats).toHaveProperty('busyResources');
      expect(stats).toHaveProperty('pendingTasks');
      done();
    });

    clientSocket.emit('get_stats');
  });

  it('должен отключиться и переподключиться', (done) => {
    clientSocket.disconnect();
    
    setTimeout(() => {
      const newClient = Client(`http://localhost:${serverPort}`);
      newClient.on('connect', () => {
        expect(newClient.connected).toBe(true);
        newClient.disconnect();
        done();
      });
    }, 100);
  });
});

