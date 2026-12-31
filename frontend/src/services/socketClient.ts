import { io, Socket } from 'socket.io-client';
import { SupportedLanguageCode } from '../types';
import { BACKEND_URL } from './voiceAssistantBackend';

class NavidoorSocketClient {
  private socket: Socket | null = null;
  private isConnected: boolean = false;

  connect() {
    if (this.socket) {
      if (!this.socket.connected) this.socket.connect();
      return;
    }

    this.socket = io(BACKEND_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 5,
    });

    this.socket.on('connect', () => {
      this.isConnected = true;
      console.log('[SocketClient] Connected to NAVIDOOR Socket.IO Server:', this.socket?.id);
    });

    this.socket.on('server:ready', (data) => {
      console.log('[SocketClient] Server ready signal received:', data.message);
    });

    this.socket.on('disconnect', () => {
      this.isConnected = false;
      console.log('[SocketClient] Disconnected from Socket.IO Server');
    });
  }

  sendChatQuery(query: string, language: SupportedLanguageCode, onResponse: (answer: string) => void) {
    if (!this.socket) this.connect();

    if (this.socket) {
      this.socket.once('chat:response', (data) => {
        if (data && data.answer) {
          onResponse(data.answer);
        }
      });
      this.socket.emit('chat:query', { query, language });
    }
  }

  emitEmergencySOS(
    locationInfo: string | {
      location?: string;
      address?: string;
      phone?: string;
      userName?: string;
      latitude?: number;
      longitude?: number;
      accuracy?: number;
      triggerSource?: string;
      context?: string;
      clientEventId?: string;
    } = 'Location unavailable'
  ) {
    if (!this.socket) this.connect();
    const payload = typeof locationInfo === 'string' ? { location: locationInfo } : locationInfo;
    this.socket?.emit('emergency:sos', payload);
  }

  emitSpatialAlert(obstacleInfo: string) {
    if (!this.socket) this.connect();
    this.socket?.emit('spatial:alert', { obstacle: obstacleInfo });
  }

  registerPhone(phone: string, role: string) {
    if (!this.socket) this.connect();
    this.socket?.emit('register', { phone, role });
    console.log(`[SocketClient] Emitted register for ${role} (${phone})`);
  }

  getSocket(): Socket | null {
    if (!this.socket) this.connect();
    return this.socket;
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected = false;
    }
  }

  getIsConnected(): boolean {
    return this.isConnected;
  }
}

export const socketClient = new NavidoorSocketClient();
