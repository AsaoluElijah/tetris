# Design Document

## Overview

The multiplayer Tetris feature extends the existing single-player game with real-time competitive functionality. The architecture follows a client-server model using WebSockets for low-latency communication. The design preserves the existing game mechanics while adding synchronized gameplay, room management, and connection resilience.

## Architecture

### System Components

```mermaid
graph TB
    A[Client 1 - Browser] --> C[WebSocket Server]
    B[Client 2 - Browser] --> C
    C --> D[Room Manager]
    C --> E[Game State Synchronizer]
    C --> F[Connection Manager]
    
    D --> G[Room Storage]
    E --> H[Seed Generator]
    F --> I[Heartbeat Monitor]
```

### Communication Flow

1. **Connection Establishment**: Clients connect to WebSocket server
2. **Room Management**: Players create/join rooms with unique codes
3. **Game Synchronization**: Server coordinates game start with shared seed
4. **Real-time Updates**: Bidirectional event streaming during gameplay
5. **Connection Monitoring**: Heartbeat system with reconnection support

## Components and Interfaces

### Client-Side Components

#### MultiplayerMenu Class
- Extends existing menu system with multiplayer options
- Handles room creation/joining UI
- Manages connection status display
- Integrates with existing Menu class navigation

#### MultiplayerGame Class
- Extends TetrisGame with networking capabilities
- Implements synchronized piece generation using shared seeds
- Handles opponent status display
- Manages real-time score synchronization

#### WebSocketClient Class
- Manages WebSocket connection lifecycle
- Implements message serialization/deserialization
- Handles reconnection logic with exponential backoff
- Provides event-driven interface for game components

#### SynchronizedTetrominoBag Class
- Extends TetrominoBag with deterministic seeding
- Implements seeded random number generation
- Ensures identical piece sequences across clients
- Maintains bag state consistency

### Server-Side Components

#### WebSocket Server
```javascript
// Core server structure
const WebSocket = require('ws');
const server = new WebSocket.Server({ port: 8080 });

// Event handlers for: connection, message, close, error
```

#### Room Manager
- Creates unique room codes (6-character alphanumeric)
- Maintains room state and player associations
- Enforces two-player limit per room
- Handles room cleanup when empty

#### Game Coordinator
- Generates shared seeds for piece synchronization
- Manages game state transitions (waiting → ready → playing → ended)
- Broadcasts game events to room participants
- Handles player disconnection scenarios

#### Connection Monitor
- Implements ping/pong heartbeat mechanism
- Tracks connection health and latency
- Manages reconnection windows (30-second grace period)
- Handles graceful degradation for connection issues

## Data Models

### Message Protocol

#### Client → Server Messages
```javascript
// Join room request
{
  type: 'join',
  roomCode: 'ABC123',
  playerId: 'unique-client-id'
}

// Player ready status
{
  type: 'ready',
  playerId: 'unique-client-id'
}

// Score update during gameplay
{
  type: 'scoreUpdate',
  score: 1250,
  lines: 12,
  level: 2
}

// Player topped out
{
  type: 'topOut',
  finalScore: 2500
}

// Heartbeat response
{
  type: 'pong',
  timestamp: Date.now()
}
```

#### Server → Client Messages
```javascript
// Room joined successfully
{
  type: 'roomJoined',
  roomCode: 'ABC123',
  playerId: 'your-id',
  opponentId: 'opponent-id' | null
}

// Game start with synchronized seed
{
  type: 'gameStart',
  seed: 'deterministic-seed-string',
  countdown: 3
}

// Opponent status update
{
  type: 'opponentUpdate',
  score: 800,
  lines: 8,
  level: 1,
  status: 'playing' | 'topped-out' | 'disconnected'
}

// Match end notification
{
  type: 'matchEnd',
  winner: 'player-id',
  reason: 'opponent-topped-out' | 'both-topped-out' | 'opponent-disconnected'
}

// Heartbeat request
{
  type: 'ping',
  timestamp: Date.now()
}
```

### Room State Model
```javascript
{
  roomCode: 'ABC123',
  players: [
    {
      id: 'player-1-id',
      connection: WebSocketConnection,
      ready: false,
      score: 0,
      status: 'waiting' | 'ready' | 'playing' | 'topped-out' | 'disconnected'
    },
    {
      id: 'player-2-id',
      connection: WebSocketConnection,
      ready: false,
      score: 0,
      status: 'waiting' | 'ready' | 'playing' | 'topped-out' | 'disconnected'
    }
  ],
  gameState: 'waiting' | 'ready' | 'playing' | 'ended',
  seed: 'game-seed-string',
  createdAt: timestamp,
  lastActivity: timestamp
}
```

### Synchronized Random Number Generator
```javascript
class SeededRandom {
  constructor(seed) {
    this.seed = this.hashCode(seed);
  }
  
  next() {
    // Linear congruential generator for deterministic randomness
    this.seed = (this.seed * 1664525 + 1013904223) % Math.pow(2, 32);
    return this.seed / Math.pow(2, 32);
  }
}
```

## Error Handling

### Connection Errors
- **WebSocket Connection Failed**: Display retry button with exponential backoff
- **Room Full**: Show error message and return to lobby
- **Invalid Room Code**: Display validation error and clear input
- **Server Unavailable**: Show offline mode option (single-player only)

### Game State Errors
- **Desynchronization Detected**: Log warning but continue gameplay
- **Opponent Disconnection**: Display notification and continue solo
- **Seed Mismatch**: Use client-side fallback seed generation
- **Message Corruption**: Ignore invalid messages and request resend

### Recovery Strategies
- **Automatic Reconnection**: 3 attempts with 2s, 5s, 10s delays
- **State Restoration**: Server maintains game state during reconnection window
- **Graceful Degradation**: Fall back to single-player if multiplayer fails
- **User Notification**: Clear status messages for all error conditions

## Testing Strategy

### Unit Tests
- **SynchronizedTetrominoBag**: Verify identical sequences with same seed
- **WebSocketClient**: Mock connection scenarios and message handling
- **Room Manager**: Test room creation, joining, and cleanup logic
- **Message Protocol**: Validate serialization/deserialization

### Integration Tests
- **Client-Server Communication**: End-to-end message flow testing
- **Game Synchronization**: Verify identical gameplay across clients
- **Connection Resilience**: Test reconnection scenarios and timeouts
- **Room Management**: Multi-client room operations

### Performance Tests
- **Message Latency**: Measure round-trip time for score updates
- **Connection Stability**: Long-running sessions with network simulation
- **Memory Usage**: Server resource consumption with multiple rooms
- **Concurrent Users**: Load testing with maximum expected players

### Manual Testing Scenarios
- **Happy Path**: Complete multiplayer match from start to finish
- **Network Interruption**: Disconnect/reconnect during active gameplay
- **Browser Refresh**: Page reload during multiplayer session
- **Simultaneous Actions**: Both players performing actions at same time
- **Edge Cases**: One player leaves immediately after room creation

## Security Considerations

### Input Validation
- Room codes: Alphanumeric, 6 characters, case-insensitive
- Player IDs: UUID format validation
- Score values: Reasonable bounds checking (0-999999)
- Message rate limiting: Maximum 10 messages per second per client

### Connection Security
- WebSocket origin validation for same-domain requests
- Basic DDoS protection with connection limits per IP
- Message size limits to prevent memory exhaustion
- Automatic cleanup of stale connections and rooms

### Data Privacy
- No persistent storage of player data
- Room codes expire after 1 hour of inactivity
- No logging of gameplay data or personal information
- Minimal client identification (session-based only)