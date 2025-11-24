/**
 * WebRTC Utility for Video Calling
 * 
 * This module handles WebRTC peer connections for video/audio calling.
 * It supports two signaling options:
 * 1. WebSocket signaling server (custom or Socket.io)
 * 2. PeerJS (simpler, uses their signaling servers)
 */

// Configuration
// TURN server configuration using coturn on DigitalOcean
const TURN_CONFIG = {
  enabled: true, // Set to false to disable TURN server
  server: '167.172.244.152', // DigitalOcean TURN server IP
  port: 3478, // TURN server port (default 3478)
  username: 'myuser', // TURN server username
  password: 'mypassword', // TURN server password
  // For production: use 'all' to try direct connection first, then fall back to TURN
  // For testing: use 'relay' to force TURN server only
  iceTransportPolicy: 'all', // Options: 'relay' (TURN only), 'all' (try direct first)
};

// Build ICE servers configuration
const getIceServers = () => {
  const servers = [
    // Google's public STUN server (helps find your public IP)
    // Some browsers require urls to be an array
    { urls: ['stun:stun.l.google.com:19302'] },
  ];

  // Add TURN server if enabled
  if (TURN_CONFIG.enabled) {
    // TURN over UDP (primary)
    // Use array format for urls to ensure browser compatibility
    servers.push({
      urls: [`turn:${TURN_CONFIG.server}:${TURN_CONFIG.port}`],
      username: TURN_CONFIG.username,
      credential: TURN_CONFIG.password,
    });
    
    // Note: TCP transport is handled automatically by the browser
    // If you need explicit TCP, some browsers support it via separate URL
    // but it's usually not necessary as browsers will try both protocols
  }

  return servers;
};

// ICE Configuration
const getRTCConfig = () => {
  const config = {
    iceServers: getIceServers(),
  };
  
  // Only add iceTransportPolicy if explicitly set (some browsers are picky)
  if (TURN_CONFIG.iceTransportPolicy && TURN_CONFIG.iceTransportPolicy !== 'all') {
    config.iceTransportPolicy = TURN_CONFIG.iceTransportPolicy;
  }
  
  return config;
};

const RTC_CONFIG = getRTCConfig();

/**
 * WebRTC Manager Class
 * Handles peer connection, signaling, and media streams
 */
export class WebRTCManager {
  constructor(options = {}) {
    this.peerConnection = null;
    this.localStream = null;
    this.remoteStream = null;
    this.signaling = null;
    this.roomId = options.roomId || null;
    this.isInitiator = options.isInitiator || false;
    this.onRemoteStream = options.onRemoteStream || (() => {});
    this.onConnectionStateChange = options.onConnectionStateChange || (() => {});
    this.onError = options.onError || (() => {});
    
    // Signaling options
    this.signalingType = options.signalingType || 'websocket'; // 'websocket' or 'peerjs'
    this.signalingUrl = options.signalingUrl || 'ws://localhost:8080';
    
    // Connection state
    this.isConnecting = false;
    this.retryTimeout = null;
    this.isCleaningUp = false;
  }

  /**
   * Initialize WebRTC connection
   */
  async initialize(localStream) {
    try {
      this.localStream = localStream;
      
      // Get fresh RTC config (in case it changed)
      const rtcConfig = getRTCConfig();
      
      // Log the config for debugging
      console.log('RTC Configuration:', JSON.stringify(rtcConfig, null, 2));
      
      // Create RTCPeerConnection
      this.peerConnection = new RTCPeerConnection(rtcConfig);
      
      // Add local stream tracks to peer connection
      if (localStream) {
        localStream.getTracks().forEach(track => {
          this.peerConnection.addTrack(track, localStream);
        });
      }
      
      // Handle remote stream
      this.peerConnection.ontrack = (event) => {
        console.log('Received remote stream');
        this.remoteStream = event.streams[0];
        this.onRemoteStream(this.remoteStream);
      };
      
      // Handle ICE candidates
      this.peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
          // Log ICE candidates to verify TURN server is working
          console.log("New ICE Candidate:", event.candidate.candidate);
          // Look for "typ relay" in the console logs
          // If you see "typ relay", your TURN server is working!
          if (event.candidate.type === 'relay') {
            console.log("✅ TURN server is working! Found relay candidate.");
          }
          
          this.sendSignalingMessage({
            type: 'ice-candidate',
            candidate: event.candidate
          });
        } else {
          // No more candidates
          console.log("ICE candidate gathering complete");
        }
      };
      
      // Handle connection state changes
      this.peerConnection.onconnectionstatechange = () => {
        const state = this.peerConnection.connectionState;
        console.log('Connection state:', state);
        this.onConnectionStateChange(state);
        
        if (state === 'failed' || state === 'disconnected') {
          // Attempt to reconnect or notify user
          this.onError(new Error(`Connection ${state}`));
        }
      };
      
      // Handle ICE connection state
      this.peerConnection.oniceconnectionstatechange = () => {
        console.log('ICE connection state:', this.peerConnection.iceConnectionState);
      };
      
      // Initialize signaling
      await this.initializeSignaling();
      
      return true;
    } catch (error) {
      console.error('Error initializing WebRTC:', error);
      this.onError(error);
      return false;
    }
  }

  /**
   * Initialize signaling based on type
   */
  async initializeSignaling() {
    if (this.signalingType === 'websocket') {
      await this.initializeWebSocketSignaling();
    } else if (this.signalingType === 'peerjs') {
      await this.initializePeerJSSignaling();
    }
  }

  /**
   * WebSocket Signaling
   */
  async initializeWebSocketSignaling() {
    return new Promise((resolve, reject) => {
      try {
        this.signaling = new WebSocket(this.signalingUrl);
        
        this.signaling.onopen = () => {
          console.log('WebSocket connected');
          
          // Join room if roomId is provided
          if (this.roomId) {
            this.sendSignalingMessage({
              type: 'join-room',
              roomId: this.roomId
            });
          }
          
          resolve();
        };
        
        this.signaling.onmessage = async (event) => {
          const message = JSON.parse(event.data);
          await this.handleSignalingMessage(message);
        };
        
        this.signaling.onerror = (error) => {
          console.error('WebSocket error:', error);
          reject(error);
        };
        
        this.signaling.onclose = () => {
          console.log('WebSocket closed');
          this.onConnectionStateChange('disconnected');
        };
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * PeerJS Signaling (simpler alternative)
   * Requires: npm install peerjs
   */
  async initializePeerJSSignaling() {
    try {
      // Dynamic import of PeerJS
      const { default: Peer } = await import('peerjs');
      
      // For PeerJS, each peer needs a unique ID
      // - If initiator: use roomId as peer ID (or generate one)
      // - If joiner: generate a unique peer ID (don't use roomId as our own ID)
      let peerId;
      if (this.isInitiator) {
        // Initiator uses roomId as their peer ID
        peerId = this.roomId || `peer-${Math.random().toString(36).substr(2, 9)}`;
      } else {
        // Joiner generates their own unique peer ID
        peerId = `peer-${Math.random().toString(36).substr(2, 9)}`;
      }
      
      this.peer = new Peer(peerId, {
        host: '0.peerjs.com',
        port: 443,
        path: '/',
        secure: true
      });
      
      this.peer.on('open', (id) => {
        console.log('PeerJS connected with ID:', id);
        this.peerId = id;
        
        // If we're the initiator, the roomId is now our peer ID
        // If we're the joiner, we need to connect to the roomId (other person's peer ID)
        if (!this.isInitiator && this.roomId) {
          // Retry connection with exponential backoff
          this.connectToPeerWithRetry(this.roomId);
        }
      });
      
      this.peer.on('connection', (conn) => {
        console.log('Peer connection received');
        this.dataConnection = conn;
        this.setupDataConnection(conn);
      });
      
      this.peer.on('call', async (call) => {
        console.log('Incoming call');
        call.answer(this.localStream);
        
        call.on('stream', (remoteStream) => {
          console.log('Received remote stream via PeerJS');
          this.remoteStream = remoteStream;
          this.onRemoteStream(remoteStream);
        });
      });
      
      this.peer.on('error', (error) => {
        console.error('PeerJS error:', error);
        // Don't error on connection errors if we're still retrying
        // Only error on fatal errors
        if (error.type === 'peer-unavailable' && !this.isInitiator) {
          // Peer unavailable - might need to wait for initiator to be ready
          console.log('Peer unavailable, this might be normal if initiator is not ready yet');
          // Don't call onError for this - let retry logic handle it
        } else if (error.type === 'network' || error.type === 'server-error') {
          // Network/server errors are retryable
          console.log('Network/server error, will retry...');
        } else {
          this.onError(error);
        }
      });
      
      return true;
    } catch (error) {
      console.error('Error initializing PeerJS:', error);
      this.onError(error);
      return false;
    }
  }

  /**
   * Setup data connection for PeerJS
   */
  setupDataConnection(conn) {
    conn.on('data', async (data) => {
      await this.handleSignalingMessage(data);
    });
    
    conn.on('close', () => {
      console.log('Data connection closed');
    });
  }

  /**
   * Send signaling message
   */
  sendSignalingMessage(message) {
    if (this.signalingType === 'websocket' && this.signaling) {
      if (this.signaling.readyState === WebSocket.OPEN) {
        this.signaling.send(JSON.stringify(message));
      }
    } else if (this.signalingType === 'peerjs' && this.dataConnection) {
      if (this.dataConnection.open) {
        this.dataConnection.send(message);
      }
    }
  }

  /**
   * Handle incoming signaling messages
   */
  async handleSignalingMessage(message) {
    try {
      switch (message.type) {
        case 'offer':
          await this.handleOffer(message.offer);
          break;
        case 'answer':
          await this.handleAnswer(message.answer);
          break;
        case 'ice-candidate':
          await this.handleIceCandidate(message.candidate);
          break;
        case 'room-joined':
          console.log('Joined room:', message.roomId);
          if (this.isInitiator) {
            await this.createOffer();
          }
          break;
        case 'user-joined':
          console.log('User joined room');
          if (this.isInitiator) {
            await this.createOffer();
          }
          break;
        default:
          console.log('Unknown signaling message type:', message.type);
      }
    } catch (error) {
      console.error('Error handling signaling message:', error);
      this.onError(error);
    }
  }

  /**
   * Create and send offer
   */
  async createOffer() {
    try {
      const offer = await this.peerConnection.createOffer();
      await this.peerConnection.setLocalDescription(offer);
      
      this.sendSignalingMessage({
        type: 'offer',
        offer: offer
      });
      
      console.log('Offer created and sent');
    } catch (error) {
      console.error('Error creating offer:', error);
      this.onError(error);
    }
  }

  /**
   * Handle incoming offer
   */
  async handleOffer(offer) {
    try {
      await this.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await this.peerConnection.createAnswer();
      await this.peerConnection.setLocalDescription(answer);
      
      this.sendSignalingMessage({
        type: 'answer',
        answer: answer
      });
      
      console.log('Answer created and sent');
    } catch (error) {
      console.error('Error handling offer:', error);
      this.onError(error);
    }
  }

  /**
   * Handle incoming answer
   */
  async handleAnswer(answer) {
    try {
      await this.peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
      console.log('Answer received and set');
    } catch (error) {
      console.error('Error handling answer:', error);
      this.onError(error);
    }
  }

  /**
   * Handle ICE candidate
   */
  async handleIceCandidate(candidate) {
    try {
      await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      console.log('ICE candidate added');
    } catch (error) {
      console.error('Error handling ICE candidate:', error);
      this.onError(error);
    }
  }

  /**
   * Connect to another peer with retry logic (for PeerJS)
   */
  connectToPeerWithRetry(peerId, retryCount = 0, maxRetries = 5) {
    if (this.isCleaningUp) {
      console.log('Cleanup in progress, aborting connection attempt');
      return;
    }
    
    if (this.signalingType !== 'peerjs' || !this.peer) {
      console.error('PeerJS not initialized');
      return;
    }
    
    // Wait before retrying (exponential backoff)
    const delay = Math.min(1000 * Math.pow(2, retryCount), 5000);
    
    this.retryTimeout = setTimeout(() => {
      if (this.isCleaningUp) {
        return;
      }
      
      if (!this.peer || !this.peer.open) {
        console.log('Peer not ready, retrying...');
        if (retryCount < maxRetries) {
          this.connectToPeerWithRetry(peerId, retryCount + 1, maxRetries);
        } else {
          this.isConnecting = false;
          this.onError(new Error('Failed to connect to peer after multiple attempts'));
        }
        return;
      }
      
      this.connectToPeer(peerId, retryCount, maxRetries);
    }, delay);
  }

  /**
   * Connect to another peer (for PeerJS)
   */
  async connectToPeer(peerId, retryCount = 0, maxRetries = 5) {
    if (this.isCleaningUp) {
      console.log('Cleanup in progress, aborting connection attempt');
      return;
    }
    
    if (this.signalingType !== 'peerjs' || !this.peer) {
      throw new Error('PeerJS not initialized');
    }
    
    this.isConnecting = true;
    
    try {
      console.log(`Attempting to connect to peer: ${peerId} (attempt ${retryCount + 1}/${maxRetries + 1})`);
      
      // Check if peer is open
      if (!this.peer.open) {
        console.log('Peer not open yet, will retry...');
        if (retryCount < maxRetries) {
          this.connectToPeerWithRetry(peerId, retryCount + 1, maxRetries);
        } else {
          this.isConnecting = false;
          this.onError(new Error('Peer connection not ready after multiple attempts'));
        }
        return;
      }
      
      // Create data connection
      const conn = this.peer.connect(peerId, {
        reliable: true
      });
      
      conn.on('open', () => {
        if (this.isCleaningUp) return;
        console.log('Data connection opened to peer:', peerId);
        this.dataConnection = conn;
        this.setupDataConnection(conn);
      });
      
      conn.on('error', (error) => {
        if (this.isCleaningUp) return;
        console.error('Data connection error:', error);
        if (retryCount < maxRetries) {
          console.log('Retrying data connection...');
          this.connectToPeerWithRetry(peerId, retryCount + 1, maxRetries);
        } else {
          this.isConnecting = false;
          this.onError(error);
        }
      });
      
      // Create media call
      const call = this.peer.call(peerId, this.localStream);
      
      if (call) {
        call.on('stream', (remoteStream) => {
          if (this.isCleaningUp) return;
          console.log('Received remote stream via PeerJS call');
          this.isConnecting = false;
          this.remoteStream = remoteStream;
          this.onRemoteStream(remoteStream);
        });
        
        call.on('error', (error) => {
          if (this.isCleaningUp) return;
          console.error('Call error:', error);
          // Don't retry on peer-unavailable - the peer might not be ready yet
          if (error.type === 'peer-unavailable' && retryCount < maxRetries) {
            console.log('Peer unavailable, will retry...');
            this.connectToPeerWithRetry(peerId, retryCount + 1, maxRetries);
          } else if (retryCount < maxRetries) {
            console.log('Retrying call...');
            this.connectToPeerWithRetry(peerId, retryCount + 1, maxRetries);
          } else {
            this.isConnecting = false;
            this.onError(error);
          }
        });
      } else {
        console.error('Failed to create call');
        if (retryCount < maxRetries) {
          this.connectToPeerWithRetry(peerId, retryCount + 1, maxRetries);
        } else {
          this.isConnecting = false;
          this.onError(new Error('Failed to create call to peer'));
        }
      }
    } catch (error) {
      if (this.isCleaningUp) return;
      console.error('Error connecting to peer:', error);
      if (retryCount < maxRetries) {
        console.log('Retrying connection...');
        this.connectToPeerWithRetry(peerId, retryCount + 1, maxRetries);
      } else {
        this.isConnecting = false;
        this.onError(error);
      }
    }
  }

  /**
   * Update local stream tracks
   */
  updateLocalStream(newStream) {
    this.localStream = newStream;
    
    // Remove old tracks
    const senders = this.peerConnection.getSenders();
    senders.forEach(sender => {
      if (sender.track) {
        this.peerConnection.removeTrack(sender);
      }
    });
    
    // Add new tracks
    if (newStream) {
      newStream.getTracks().forEach(track => {
        this.peerConnection.addTrack(track, newStream);
      });
    }
  }

  /**
   * Cleanup and close connections
   */
  async cleanup() {
    this.isCleaningUp = true;
    
    // Clear any pending retry timeouts
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout);
      this.retryTimeout = null;
    }
    
    try {
      // Close peer connection
      if (this.peerConnection) {
        this.peerConnection.close();
        this.peerConnection = null;
      }
      
      // Close signaling
      if (this.signaling) {
        if (this.signaling.readyState === WebSocket.OPEN || this.signaling.readyState === WebSocket.CONNECTING) {
          this.signaling.close();
        }
        this.signaling = null;
      }
      
      // Close data connection first
      if (this.dataConnection) {
        if (this.dataConnection.open) {
          this.dataConnection.close();
        }
        this.dataConnection = null;
      }
      
      // Destroy peer last (this will close all connections)
      if (this.peer) {
        // Only destroy if peer is open/connected
        if (this.peer.open && !this.peer.destroyed) {
          this.peer.destroy();
        }
        this.peer = null;
      }
      
      // Stop local stream tracks
      if (this.localStream) {
        this.localStream.getTracks().forEach(track => track.stop());
        this.localStream = null;
      }
      
      this.remoteStream = null;
      this.isConnecting = false;
    } catch (error) {
      console.error('Error during cleanup:', error);
    } finally {
      this.isCleaningUp = false;
    }
  }
}

/**
 * Simple WebSocket Signaling Server Example (Node.js)
 * Save this as server.js in your backend
 * 
 * const WebSocket = require('ws');
 * const wss = new WebSocket.Server({ port: 8080 });
 * 
 * const rooms = new Map();
 * 
 * wss.on('connection', (ws) => {
 *   let roomId = null;
 *   let userId = null;
 * 
 *   ws.on('message', (message) => {
 *     const data = JSON.parse(message);
 * 
 *     switch (data.type) {
 *       case 'join-room':
 *         roomId = data.roomId;
 *         userId = data.userId || Math.random().toString(36).substr(2, 9);
 *         
 *         if (!rooms.has(roomId)) {
 *           rooms.set(roomId, []);
 *         }
 *         
 *         rooms.get(roomId).push({ ws, userId });
 *         
 *         // Notify others in room
 *         rooms.get(roomId).forEach(client => {
 *           if (client.ws !== ws) {
 *             client.ws.send(JSON.stringify({
 *               type: 'user-joined',
 *               userId: userId
 *             }));
 *           }
 *         });
 *         
 *         ws.send(JSON.stringify({
 *           type: 'room-joined',
 *           roomId: roomId,
 *           userId: userId
 *         }));
 *         break;
 * 
 *       case 'offer':
 *       case 'answer':
 *       case 'ice-candidate':
 *         // Broadcast to other users in room
 *         if (rooms.has(roomId)) {
 *           rooms.get(roomId).forEach(client => {
 *             if (client.ws !== ws) {
 *               client.ws.send(JSON.stringify(data));
 *             }
 *           });
 *         }
 *         break;
 *     }
 *   });
 * 
 *   ws.on('close', () => {
 *     if (roomId && rooms.has(roomId)) {
 *       rooms.set(roomId, rooms.get(roomId).filter(client => client.ws !== ws));
 *       if (rooms.get(roomId).length === 0) {
 *         rooms.delete(roomId);
 *       }
 *     }
 *   });
 * });
 * 
 * console.log('Signaling server running on ws://localhost:8080');
 */

