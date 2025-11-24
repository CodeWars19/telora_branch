/**
 * WebSocket Signaling Server Example
 * 
 * This is a simple WebSocket signaling server for WebRTC.
 * 
 * Installation:
 *   npm install ws
 * 
 * Run:
 *   node signaling-server-example.js
 * 
 * The server will run on ws://localhost:8080
 */

import { WebSocketServer, WebSocket } from 'ws';
import os from 'os';

// Get local network IP address
function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Skip internal (loopback) and non-IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

const PORT = process.env.PORT || 8080;
const HOST = process.env.HOST || '0.0.0.0'; // Listen on all interfaces
const localIP = getLocalIP();

const wss = new WebSocketServer({ host: HOST, port: PORT });
const rooms = new Map();

console.log('\n🚀 WebSocket Signaling Server');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log(`📍 Local:    ws://localhost:${PORT}`);
console.log(`🌐 Network:  ws://${localIP}:${PORT}`);
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

wss.on('connection', (ws) => {
  let roomId = null;
  let userId = null;

  console.log('New client connected');

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      console.log('Received message:', data.type);

      switch (data.type) {
        case 'join-room':
          roomId = data.roomId;
          userId = data.userId || `user-${Math.random().toString(36).substr(2, 9)}`;
          
          if (!rooms.has(roomId)) {
            rooms.set(roomId, []);
            console.log(`Room ${roomId} created`);
          }
          
          // Check if user already in room
          const existingUser = rooms.get(roomId).find(client => client.userId === userId);
          if (!existingUser) {
            rooms.get(roomId).push({ ws, userId });
            console.log(`User ${userId} joined room ${roomId}`);
          }
          
          // Notify others in room
          rooms.get(roomId).forEach(client => {
            if (client.ws !== ws && client.ws.readyState === WebSocket.OPEN) {
              client.ws.send(JSON.stringify({
                type: 'user-joined',
                userId: userId
              }));
            }
          });
          
          // Confirm join
          ws.send(JSON.stringify({
            type: 'room-joined',
            roomId: roomId,
            userId: userId
          }));
          break;

        case 'offer':
        case 'answer':
        case 'ice-candidate':
          // Broadcast to other users in room
          if (roomId && rooms.has(roomId)) {
            rooms.get(roomId).forEach(client => {
              if (client.ws !== ws && client.ws.readyState === WebSocket.OPEN) {
                client.ws.send(JSON.stringify(data));
              }
            });
          }
          break;

        default:
          console.log('Unknown message type:', data.type);
      }
    } catch (error) {
      console.error('Error processing message:', error);
    }
  });

  ws.on('close', () => {
    console.log('Client disconnected');
    if (roomId && rooms.has(roomId)) {
      const room = rooms.get(roomId);
      const index = room.findIndex(client => client.ws === ws);
      if (index !== -1) {
        room.splice(index, 1);
        console.log(`User left room ${roomId}`);
        
        // Notify others in room
        room.forEach(client => {
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify({
              type: 'user-left',
              userId: userId
            }));
          }
        });
        
        // Clean up empty rooms
        if (room.length === 0) {
          rooms.delete(roomId);
          console.log(`Room ${roomId} deleted`);
        }
      }
    }
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });
});

// Cleanup on server shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down server...');
  wss.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

