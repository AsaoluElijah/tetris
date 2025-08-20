const WebSocket = require('ws');
const crypto = require('crypto');

class MultiplayerTetrisServer {
  constructor(config = {}) {
    // Server configuration with defaults (Requirements 8.1, 8.5)
    this.config = {
      port: config.port || process.env.PORT || 8080,
      maxConnections: config.maxConnections || process.env.MAX_CONNECTIONS || 100,
      maxRooms: config.maxRooms || process.env.MAX_ROOMS || 50,
      maxPayloadSize: config.maxPayloadSize || 1024 * 16, // 16KB
      heartbeatInterval: config.heartbeatInterval || 30000, // 30 seconds
      roomCleanupInterval: config.roomCleanupInterval || 60000, // 1 minute
      graceTimeout: config.graceTimeout || 30000, // 30 seconds
      roomInactivityTimeout: config.roomInactivityTimeout || 3600000, // 1 hour
      logLevel: config.logLevel || process.env.LOG_LEVEL || 'info'
    };

    this.rooms = new Map();
    this.playerConnections = new Map();
    this.server = null;
    this.heartbeatInterval = null;
    this.cleanupInterval = null;
    this.playerHeartbeats = new Map(); // Track last heartbeat for each player
    this.connectionCount = 0;
    this.startTime = Date.now();
  }

  // Logging utility methods
  log(level, message, data = null) {
    const levels = { error: 0, warn: 1, info: 2, debug: 3 };
    const configLevel = levels[this.config.logLevel] || 2;

    if (levels[level] <= configLevel) {
      const timestamp = new Date().toISOString();
      const logMessage = `[${timestamp}] [${level.toUpperCase()}] ${message}`;

      if (level === 'error') {
        console.error(logMessage, data || '');
      } else if (level === 'warn') {
        console.warn(logMessage, data || '');
      } else {
        console.log(logMessage, data || '');
      }
    }
  }

  logError(message, error = null) {
    this.log('error', message, error);
  }

  logWarn(message, data = null) {
    this.log('warn', message, data);
  }

  logInfo(message, data = null) {
    this.log('info', message, data);
  }

  logDebug(message, data = null) {
    this.log('debug', message, data);
  }

  // Server monitoring and statistics
  getServerStats() {
    const uptime = Date.now() - this.startTime;
    return {
      uptime: uptime,
      uptimeFormatted: this.formatUptime(uptime),
      connectionCount: this.connectionCount,
      activeConnections: this.playerConnections.size,
      roomCount: this.rooms.size,
      activeRooms: Array.from(this.rooms.values()).filter(r => r.players.length > 0).length,
      config: {
        port: this.config.port,
        maxConnections: this.config.maxConnections,
        maxRooms: this.config.maxRooms
      }
    };
  }

  formatUptime(ms) {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ${hours % 24}h ${minutes % 60}m`;
    if (hours > 0) return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
    return `${seconds}s`;
  }

  start() {
    // Check configuration limits (Requirement 8.5)
    if (this.config.maxConnections <= 0 || this.config.maxRooms <= 0) {
      this.logError('Invalid configuration: maxConnections and maxRooms must be positive numbers');
      return;
    }

    this.server = new WebSocket.Server({
      port: this.config.port,
      maxPayload: this.config.maxPayloadSize
    });

    this.logInfo(`Multiplayer Tetris server starting...`);
    this.logInfo(`Configuration:`, {
      port: this.config.port,
      maxConnections: this.config.maxConnections,
      maxRooms: this.config.maxRooms,
      logLevel: this.config.logLevel
    });

    this.server.on('connection', (ws, req) => {
      // Check connection limits (Requirement 8.5)
      if (this.playerConnections.size >= this.config.maxConnections) {
        this.logWarn('Connection rejected: server at maximum capacity', {
          current: this.playerConnections.size,
          max: this.config.maxConnections
        });
        ws.close(1013, 'Server at maximum capacity');
        return;
      }

      const clientIP = req.socket.remoteAddress;
      this.connectionCount++;

      this.logInfo('New client connected', {
        ip: clientIP,
        totalConnections: this.connectionCount,
        activeConnections: this.playerConnections.size + 1
      });

      // Generate unique player ID
      const playerId = this.generatePlayerId();
      ws.playerId = playerId;
      ws.isAlive = true;
      ws.connectedAt = Date.now();
      this.playerConnections.set(playerId, ws);
      this.playerHeartbeats.set(playerId, Date.now());

      // Set up heartbeat response
      ws.on('pong', (data) => {
        ws.isAlive = true;
        const now = Date.now();
        this.playerHeartbeats.set(playerId, now);

        // Calculate and store latency if timestamp is available
        try {
          if (data && data.length > 0) {
            const timestamp = parseInt(data.toString());
            if (!isNaN(timestamp)) {
              const latency = now - timestamp;
              if (!ws.latencyHistory) ws.latencyHistory = [];
              ws.latencyHistory.push(latency);

              // Keep only last 10 latency measurements
              if (ws.latencyHistory.length > 10) {
                ws.latencyHistory.shift();
              }
            }
          }
        } catch (error) {
          // Ignore pong data parsing errors
        }
      });

      // Set up message handling
      ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(ws, message);
        } catch (error) {
          this.logError('Invalid message format received', {
            playerId: ws.playerId,
            error: error.message,
            rawData: data.toString().substring(0, 100) // Log first 100 chars
          });
          this.sendError(ws, 'Invalid message format');
        }
      });

      // Handle connection close
      ws.on('close', (code, reason) => {
        const connectionDuration = Date.now() - ws.connectedAt;
        this.logInfo('Client disconnected', {
          playerId: playerId,
          code: code,
          reason: reason.toString(),
          duration: this.formatUptime(connectionDuration),
          activeConnections: this.playerConnections.size - 1
        });
        this.handleDisconnection(playerId);
      });

      // Handle connection errors
      ws.on('error', (error) => {
        this.logError('WebSocket error', {
          playerId: playerId,
          error: error.message,
          stack: error.stack
        });
      });

      // Send connection confirmation
      this.sendMessage(ws, {
        type: 'connected',
        playerId: playerId
      });
    });

    this.server.on('error', (error) => {
      this.logError('Server error', {
        error: error.message,
        stack: error.stack
      });
    });

    this.server.on('listening', () => {
      this.logInfo(`Server successfully started on port ${this.config.port}`);
      this.logInfo('Server ready to accept connections');
    });

    // Clean up empty rooms periodically
    this.cleanupInterval = setInterval(() => {
      this.cleanupEmptyRooms();
    }, this.config.roomCleanupInterval);

    // Start heartbeat system (Requirement 7.1)
    this.startHeartbeatSystem();

    // Log server statistics periodically (every 5 minutes)
    setInterval(() => {
      this.logInfo('Server statistics', this.getServerStats());
    }, 300000);
  }

  generateRoomCode() {
    // Generate 6-character alphanumeric room code
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    // Ensure uniqueness
    if (this.rooms.has(result)) {
      return this.generateRoomCode();
    }

    return result;
  }

  generatePlayerId() {
    return crypto.randomUUID();
  }

  createRoom() {
    // Check room limits (Requirement 8.5)
    if (this.rooms.size >= this.config.maxRooms) {
      this.logWarn('Room creation rejected: maximum rooms reached', {
        current: this.rooms.size,
        max: this.config.maxRooms
      });
      return null;
    }

    const roomCode = this.generateRoomCode();
    const room = {
      roomCode: roomCode,
      players: [],
      gameState: 'waiting',
      seed: null,
      createdAt: Date.now(),
      lastActivity: Date.now()
    };

    this.rooms.set(roomCode, room);
    this.logInfo('Room created', {
      roomCode: roomCode,
      totalRooms: this.rooms.size
    });
    return room;
  }

  joinRoom(playerId, roomCode) {
    const room = this.rooms.get(roomCode.toUpperCase());

    if (!room) {
      return { success: false, error: 'Room not found' };
    }

    if (room.players.length >= 2) {
      return { success: false, error: 'Room is full' };
    }

    // Check if player is already in the room
    const existingPlayer = room.players.find(p => p.id === playerId);
    if (existingPlayer) {
      return { success: true, room: room };
    }

    // Add player to room
    const player = {
      id: playerId,
      ready: false,
      score: 0,
      lines: 0,
      level: 1,
      status: 'waiting'
    };

    room.players.push(player);
    room.lastActivity = Date.now();

    this.logInfo('Player joined room', {
      playerId: playerId,
      roomCode: roomCode,
      playerCount: room.players.length
    });

    // Notify all players in room about the new player
    this.broadcastToRoom(roomCode, {
      type: 'playerJoined',
      playerId: playerId,
      playerCount: room.players.length
    });

    return { success: true, room: room };
  }

  handleMessage(ws, message) {
    const playerId = ws.playerId;

    switch (message.type) {
      case 'createRoom':
        this.handleCreateRoom(ws, playerId);
        break;

      case 'joinRoom':
        this.handleJoinRoom(ws, playerId, message.roomCode);
        break;

      case 'ready':
        this.handlePlayerReady(ws, playerId);
        break;

      case 'scoreUpdate':
        this.handleScoreUpdate(playerId, message);
        break;

      case 'topOut':
        this.handleTopOut(playerId, message);
        break;

      case 'ping':
        this.handlePing(ws, message);
        break;

      case 'pong':
        this.handlePong(ws, message);
        break;

      default:
        this.logWarn('Unknown message type received', {
          type: message.type,
          playerId: playerId
        });
        this.sendError(ws, 'Unknown message type');
    }
  }

  handleCreateRoom(ws, playerId) {
    const room = this.createRoom();

    if (!room) {
      this.sendError(ws, 'Server at maximum room capacity');
      return;
    }

    const joinResult = this.joinRoom(playerId, room.roomCode);

    if (joinResult.success) {
      this.sendMessage(ws, {
        type: 'roomCreated',
        roomCode: room.roomCode,
        playerId: playerId
      });
    } else {
      this.sendError(ws, 'Failed to create room');
    }
  }

  handleJoinRoom(ws, playerId, roomCode) {
    if (!roomCode || typeof roomCode !== 'string') {
      this.sendError(ws, 'Invalid room code');
      return;
    }

    const joinResult = this.joinRoom(playerId, roomCode);

    if (joinResult.success) {
      const room = joinResult.room;
      const otherPlayers = room.players.filter(p => p.id !== playerId);

      this.sendMessage(ws, {
        type: 'roomJoined',
        roomCode: room.roomCode,
        playerId: playerId,
        opponentId: otherPlayers.length > 0 ? otherPlayers[0].id : null,
        playerCount: room.players.length
      });
    } else {
      this.sendError(ws, joinResult.error);
    }
  }

  handlePlayerReady(ws, playerId) {
    const room = this.findPlayerRoom(playerId);
    if (!room) {
      this.sendError(ws, 'Player not in any room');
      return;
    }

    const player = room.players.find(p => p.id === playerId);
    if (player) {
      player.ready = true;
      player.status = 'ready';
      room.lastActivity = Date.now();

      // Broadcast ready status to room
      this.broadcastToRoom(room.roomCode, {
        type: 'playerReady',
        playerId: playerId
      });

      // Check if both players are ready
      if (room.players.length === 2 && room.players.every(p => p.ready)) {
        this.startGame(room);
      }
    }
  }

  handleScoreUpdate(playerId, message) {
    const room = this.findPlayerRoom(playerId);
    if (!room) return;

    const player = room.players.find(p => p.id === playerId);
    if (player) {
      player.score = message.score || 0;
      player.lines = message.lines || 0;
      player.level = message.level || 1;
      room.lastActivity = Date.now();

      // Broadcast to other players in room
      const otherPlayers = room.players.filter(p => p.id !== playerId);
      otherPlayers.forEach(otherPlayer => {
        const connection = this.playerConnections.get(otherPlayer.id);
        if (connection && connection.readyState === 1) { // WebSocket.OPEN
          this.sendMessage(connection, {
            type: 'opponentUpdate',
            score: player.score,
            lines: player.lines,
            level: player.level,
            status: player.status
          });
        }
      });
    }
  }

  handleTopOut(playerId, message) {
    const room = this.findPlayerRoom(playerId);
    if (!room) return;

    const player = room.players.find(p => p.id === playerId);
    if (player) {
      player.status = 'topped-out';
      player.score = message.finalScore || player.score;
      room.lastActivity = Date.now();

      // Notify other players about the top-out (Requirement 6.1)
      this.broadcastToRoom(room.roomCode, {
        type: 'playerToppedOut',
        playerId: playerId,
        finalScore: player.score
      }, playerId);

      // Also send opponent update to reflect topped-out status
      this.broadcastToRoom(room.roomCode, {
        type: 'opponentUpdate',
        score: player.score,
        lines: player.lines,
        level: player.level,
        status: 'topped-out'
      }, playerId);

      // Check if both players have topped out
      const activePlayers = room.players.filter(p => p.status !== 'topped-out');
      if (activePlayers.length === 0) {
        this.endGame(room);
      }
    }
  }

  handlePing(ws, message) {
    this.sendMessage(ws, {
      type: 'pong',
      timestamp: message.timestamp || Date.now()
    });
  }

  handlePong(ws, message) {
    // Update heartbeat timestamp for this player
    const playerId = ws.playerId;
    if (playerId) {
      this.playerHeartbeats.set(playerId, Date.now());
      ws.isAlive = true;

      // Calculate latency if timestamp is provided
      if (message.timestamp) {
        const latency = Date.now() - message.timestamp;
        if (!ws.latencyHistory) ws.latencyHistory = [];
        ws.latencyHistory.push(latency);

        // Keep only last 10 latency measurements
        if (ws.latencyHistory.length > 10) {
          ws.latencyHistory.shift();
        }
      }
    }
  }

  // Heartbeat system implementation (Requirement 7.1)
  startHeartbeatSystem() {
    this.logInfo('Starting heartbeat system', {
      interval: this.config.heartbeatInterval
    });

    // Send ping messages at configured interval
    this.heartbeatInterval = setInterval(() => {
      this.sendHeartbeats();
    }, this.config.heartbeatInterval);
  }

  sendHeartbeats() {
    const now = Date.now();
    const deadConnections = [];
    const staleConnections = [];

    this.playerConnections.forEach((ws, playerId) => {
      if (ws.readyState === 1) { // WebSocket.OPEN
        // Check if connection is still alive
        if (ws.isAlive === false) {
          // Connection is dead, mark for cleanup
          deadConnections.push(playerId);
          return;
        }

        // Check for stale heartbeats (no pong response for over 45 seconds)
        const lastHeartbeat = this.playerHeartbeats.get(playerId);
        if (lastHeartbeat && (now - lastHeartbeat) > 45000) {
          this.logWarn('Stale heartbeat detected, closing connection', {
            playerId: playerId,
            lastHeartbeat: new Date(lastHeartbeat).toISOString(),
            ageMs: now - lastHeartbeat
          });
          staleConnections.push(playerId);
          deadConnections.push(playerId);
          return;
        }


        // Mark as potentially dead and send ping with timestamp for latency calculation
        ws.isAlive = false;
        ws.ping(Buffer.from(now.toString()));

        // Also send application-level ping message
        this.sendMessage(ws, {
          type: 'ping',
          timestamp: now
        });
      } else {
        // Connection is closed, mark for cleanup
        deadConnections.push(playerId);
      }
    });

    // Log stale connections before cleanup
    if (staleConnections.length > 0) {
      this.logWarn('Detected stale connections (no heartbeat response)', {
        count: staleConnections.length,
        playerIds: staleConnections
      });
    }

    // Clean up dead connections
    if (deadConnections.length > 0) {
      this.logInfo('Cleaning up dead connections', {
        count: deadConnections.length,
        playerIds: deadConnections,
        staleCount: staleConnections.length
      });

      deadConnections.forEach(playerId => {
        const ws = this.playerConnections.get(playerId);
        if (ws) {
          // Force close stale connections
          if (ws.readyState === 1 || ws.readyState === 0) { // OPEN or CONNECTING
            this.logInfo('Terminating stale connection', { playerId });
            ws.terminate();
          }
        }
        this.handleDisconnection(playerId);
      });
    }

    // Log heartbeat statistics periodically (every 10 heartbeats = ~5 minutes)
    if (!this.heartbeatCount) this.heartbeatCount = 0;
    this.heartbeatCount++;

    if (this.heartbeatCount % 10 === 0) {
      this.logDebug('Heartbeat statistics', {
        activeConnections: this.playerConnections.size,
        heartbeatsSent: this.heartbeatCount,
        averageLatency: this.calculateAverageLatency()
      });
    }
  }

  stopHeartbeatSystem() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  calculateAverageLatency() {
    let totalLatency = 0;
    let measurementCount = 0;

    this.playerConnections.forEach((ws) => {
      if (ws.latencyHistory && ws.latencyHistory.length > 0) {
        const avgLatency = ws.latencyHistory.reduce((sum, lat) => sum + lat, 0) / ws.latencyHistory.length;
        totalLatency += avgLatency;
        measurementCount++;
      }
    });

    return measurementCount > 0 ? Math.round(totalLatency / measurementCount) : 0;
  }

  startGame(room) {
    // Generate shared seed for synchronized gameplay
    room.seed = crypto.randomBytes(16).toString('hex');
    room.gameState = 'countdown';

    this.logInfo('Starting game countdown', {
      roomCode: room.roomCode,
      seed: room.seed,
      playerCount: room.players.length
    });

    // Send countdown start message to all players
    this.broadcastToRoom(room.roomCode, {
      type: 'countdownStart',
      seed: room.seed,
      countdown: 3
    });

    // Start countdown timer
    this.startCountdown(room, 3);
  }

  startCountdown(room, seconds) {
    if (seconds > 0) {
      // Send countdown update
      this.broadcastToRoom(room.roomCode, {
        type: 'countdownUpdate',
        countdown: seconds
      });

      // Schedule next countdown or game start
      setTimeout(() => {
        this.startCountdown(room, seconds - 1);
      }, 1000);
    } else {
      // Countdown finished, start the actual game
      room.gameState = 'playing';

      // Set all players to playing status
      room.players.forEach(player => {
        player.status = 'playing';
        player.score = 0;
        player.lines = 0;
        player.level = 1;
      });

      this.logInfo('Game started', {
        roomCode: room.roomCode,
        playerCount: room.players.length
      });

      // Send final game start message
      this.broadcastToRoom(room.roomCode, {
        type: 'gameStart',
        seed: room.seed
      });
    }
  }

  endGame(room) {
    room.gameState = 'ended';

    // Determine winner (highest score among all players) - Requirement 6.3
    const sortedPlayers = [...room.players].sort((a, b) => b.score - a.score);
    const winner = sortedPlayers[0];

    // Prepare final scores for all players
    const finalScores = room.players.map(p => ({
      playerId: p.id,
      score: p.score,
      lines: p.lines,
      level: p.level,
      status: p.status
    }));

    // Send match end notification with complete results
    this.broadcastToRoom(room.roomCode, {
      type: 'matchEnd',
      winner: winner.id,
      finalScores: finalScores,
      reason: 'both-topped-out'
    });

    this.logInfo('Game ended', {
      roomCode: room.roomCode,
      winner: winner.id,
      winnerScore: winner.score,
      finalScores: finalScores
    });

    // Schedule room cleanup after a delay to allow players to see results
    setTimeout(() => {
      this.cleanupRoom(room.roomCode);
    }, 30000); // 30 seconds to view results
  }

  cleanupRoom(roomCode) {
    // Clean up room resources (Requirement 6.4)
    const room = this.rooms.get(roomCode);
    if (room) {
      // Notify any remaining players that the room is being cleaned up
      this.broadcastToRoom(roomCode, {
        type: 'roomCleanup',
        message: 'Room is being cleaned up'
      });

      // Remove all player connections from this room
      room.players.forEach(player => {
        const connection = this.playerConnections.get(player.id);
        if (connection) {
          // Don't disconnect the WebSocket, just notify about room cleanup
          this.sendMessage(connection, {
            type: 'roomClosed',
            roomCode: roomCode,
            reason: 'cleanup'
          });
        }
      });

      // Delete the room
      this.rooms.delete(roomCode);
      this.logInfo('Room cleaned up', {
        roomCode: roomCode,
        totalRooms: this.rooms.size
      });
    }
  }

  handleDisconnection(playerId) {
    // Remove from player connections and heartbeat tracking
    this.playerConnections.delete(playerId);
    this.playerHeartbeats.delete(playerId);

    // Find and update room
    const room = this.findPlayerRoom(playerId);
    if (room) {
      const player = room.players.find(p => p.id === playerId);
      if (player) {
        player.status = 'disconnected';
        player.disconnectedAt = Date.now();
        room.lastActivity = Date.now();

        this.logInfo('Player disconnected, starting grace period', {
          playerId: playerId,
          roomCode: room.roomCode,
          graceTimeout: this.config.graceTimeout
        });

        // Notify other players about disconnection (Requirement 7.4)
        this.broadcastToRoom(room.roomCode, {
          type: 'playerDisconnected',
          playerId: playerId,
          graceTimeRemaining: this.config.graceTimeout
        }, playerId);

        // Also send opponent update to reflect disconnected status
        this.broadcastToRoom(room.roomCode, {
          type: 'opponentUpdate',
          score: player.score,
          lines: player.lines,
          level: player.level,
          status: 'disconnected'
        }, playerId);

        // Start grace period countdown (Requirement 7.2, 7.4)
        this.startGracePeriod(playerId, room.roomCode);
      }
    }
  }

  // Grace period management (Requirements 7.2, 7.4)
  startGracePeriod(playerId, roomCode) {
    // Configurable grace period for reconnection
    setTimeout(() => {
      const room = this.rooms.get(roomCode);
      if (room) {
        const player = room.players.find(p => p.id === playerId);

        // Check if player is still disconnected
        if (player && player.status === 'disconnected') {
          this.logInfo('Grace period expired', {
            playerId: playerId,
            roomCode: roomCode
          });

          // Notify remaining players that grace period expired (Requirement 7.4)
          this.broadcastToRoom(roomCode, {
            type: 'graceExpired',
            playerId: playerId,
            message: 'Opponent reconnection window expired - continuing solo play'
          }, playerId);

          // Remove player from room
          this.removePlayerFromRoom(playerId, roomCode);
        }
      }
    }, this.config.graceTimeout);
  }

  removePlayerFromRoom(playerId, roomCode) {
    const room = this.rooms.get(roomCode);
    if (room) {
      room.players = room.players.filter(p => p.id !== playerId);

      // Clean up room resources when both players leave (Requirement 6.4)
      if (room.players.length === 0) {
        this.cleanupRoom(roomCode);
      } else {
        // Notify remaining players
        this.broadcastToRoom(roomCode, {
          type: 'playerLeft',
          playerId: playerId,
          playerCount: room.players.length
        });

        // If only one player remains and game was in progress, end the match
        if (room.players.length === 1 && room.gameState === 'playing') {
          const remainingPlayer = room.players[0];
          this.broadcastToRoom(roomCode, {
            type: 'matchEnd',
            winner: remainingPlayer.id,
            finalScores: [{
              playerId: remainingPlayer.id,
              score: remainingPlayer.score,
              lines: remainingPlayer.lines,
              level: remainingPlayer.level,
              status: remainingPlayer.status
            }],
            reason: 'opponent-left'
          });

          room.gameState = 'ended';
        }
      }
    }
  }

  findPlayerRoom(playerId) {
    for (const room of this.rooms.values()) {
      if (room.players.some(p => p.id === playerId)) {
        return room;
      }
    }
    return null;
  }

  broadcastToRoom(roomCode, message, excludePlayerId = null) {
    const room = this.rooms.get(roomCode);
    if (!room) return;

    room.players.forEach(player => {
      if (player.id !== excludePlayerId) {
        const connection = this.playerConnections.get(player.id);
        if (connection && connection.readyState === 1) { // WebSocket.OPEN
          this.sendMessage(connection, message);
        }
      }
    });
  }

  sendMessage(ws, message) {
    if (ws.readyState === 1) { // WebSocket.OPEN
      ws.send(JSON.stringify(message));
    }
  }

  sendError(ws, errorMessage) {
    this.sendMessage(ws, {
      type: 'error',
      message: errorMessage
    });
  }

  cleanupEmptyRooms() {
    const now = Date.now();
    const fiveMinutes = 5 * 60 * 1000;
    const twoMinutes = 2 * 60 * 1000;

    const roomsToCleanup = [];

    for (const [roomCode, room] of this.rooms.entries()) {
      // Remove rooms that are empty
      if (room.players.length === 0) {
        roomsToCleanup.push({ roomCode, reason: 'empty' });
        continue;
      }

      // Remove rooms inactive for over configured timeout
      if ((now - room.lastActivity) > this.config.roomInactivityTimeout) {
        roomsToCleanup.push({ roomCode, reason: 'inactive' });
        continue;
      }

      // Clean up rooms where all players have been disconnected for more than 2 minutes
      const allDisconnected = room.players.every(p => p.status === 'disconnected');
      if (allDisconnected) {
        const oldestDisconnection = Math.min(...room.players
          .filter(p => p.disconnectedAt)
          .map(p => p.disconnectedAt));

        if (oldestDisconnection && (now - oldestDisconnection) > twoMinutes) {
          roomsToCleanup.push({ roomCode, reason: 'all-disconnected' });
        }
      }

      // Clean up rooms with only disconnected players that have exceeded grace period
      const hasActiveConnections = room.players.some(p => {
        const connection = this.playerConnections.get(p.id);
        return connection && connection.readyState === 1; // WebSocket.OPEN
      });

      if (!hasActiveConnections && room.players.length > 0) {
        // Check if all players have been disconnected beyond grace period
        const allBeyondGrace = room.players.every(p => {
          return p.status === 'disconnected' &&
            p.disconnectedAt &&
            (now - p.disconnectedAt) > this.config.graceTimeout;
        });

        if (allBeyondGrace) {
          roomsToCleanup.push({ roomCode, reason: 'grace-expired' });
        }
      }

      // Clean up rooms in ended state for more than 5 minutes
      if (room.gameState === 'ended' && (now - room.lastActivity) > fiveMinutes) {
        roomsToCleanup.push({ roomCode, reason: 'game-ended' });
      }
    }

    // Perform cleanup and log results
    if (roomsToCleanup.length > 0) {
      this.logInfo('Cleaning up rooms', {
        count: roomsToCleanup.length,
        rooms: roomsToCleanup
      });

      roomsToCleanup.forEach(({ roomCode, reason }) => {
        if (reason === 'all-disconnected' || reason === 'grace-expired') {
          this.cleanupRoom(roomCode);
        } else {
          this.rooms.delete(roomCode);
        }
      });
    }
  }

  stop() {
    this.logInfo('Stopping server...');

    this.stopHeartbeatSystem();

    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }

    // Close all active connections
    this.playerConnections.forEach((ws, playerId) => {
      if (ws.readyState === 1) { // WebSocket.OPEN
        ws.close(1001, 'Server shutting down');
      }
    });

    if (this.server) {
      this.server.close(() => {
        this.logInfo('Server stopped successfully');
      });
    }
  }
}

// Start the server with configuration from environment variables
const serverConfig = {
  port: process.env.PORT || 8080,
  maxConnections: parseInt(process.env.MAX_CONNECTIONS) || 100,
  maxRooms: parseInt(process.env.MAX_ROOMS) || 50,
  logLevel: process.env.LOG_LEVEL || 'info'
};

const server = new MultiplayerTetrisServer(serverConfig);
server.start();

// Graceful shutdown handlers
process.on('SIGINT', () => {
  console.log('\nReceived SIGINT, shutting down gracefully...');
  server.stop();
  setTimeout(() => process.exit(0), 5000); // Force exit after 5 seconds
});

process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully...');
  server.stop();
  setTimeout(() => process.exit(0), 5000); // Force exit after 5 seconds
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  server.stop();
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  server.stop();
  process.exit(1);
});