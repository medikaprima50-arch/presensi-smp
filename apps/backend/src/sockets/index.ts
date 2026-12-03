import { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { env } from '../config/env.js';

let io: Server | null = null;

export function initSocketIO(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    socket.on('session:join', (sessionId: number) => {
      socket.join(`session:${sessionId}`);
    });
    socket.on('session:leave', (sessionId: number) => {
      socket.leave(`session:${sessionId}`);
    });
  });

  return io;
}

export function emitAttendanceUpdate(sessionId: number, payload: Record<string, unknown>): void {
  io?.to(`session:${sessionId}`).emit('attendance:updated', { sessionId, ...payload });
}
