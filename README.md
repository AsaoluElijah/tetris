# Multiplayer Tetris Server

WebSocket server for real-time multiplayer Tetris gameplay.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Start the server:
```bash
npm start
```

The server will start on port 8080 by default, or use the PORT environment variable.

## Features

- **Room Management**: Create and join rooms with unique 6-character codes
- **Player Limits**: Maximum 2 players per room
- **Message Routing**: Handles all multiplayer game events
- **Connection Monitoring**: Automatic cleanup of disconnected players
- **Heartbeat System**: Ping/pong for connection health monitoring

## Message Protocol

### Client → Server
- `createRoom`: Create a new game room
- `joinRoom`: Join existing room with code
- `ready`: Mark player as ready to start
- `scoreUpdate`: Send score/lines/level updates
- `topOut`: Notify when player tops out
- `ping`: Heartbeat message

### Server → Client
- `connected`: Connection confirmation with player ID
- `roomCreated`: Room creation success with code
- `roomJoined`: Room join success with details
- `playerJoined`: New player joined room
- `playerReady`: Player marked as ready
- `gameStart`: Game starting with shared seed
- `opponentUpdate`: Opponent score/status update
- `playerToppedOut`: Player has topped out
- `matchEnd`: Game finished with results
- `error`: Error message
- `pong`: Heartbeat response

## Configuration

- **Port**: Set via PORT environment variable (default: 8080)
- **Max Message Size**: 16KB per message
- **Room Cleanup**: Empty rooms cleaned every 60 seconds
- **Reconnection Window**: 30 seconds grace period for disconnected players
- **Room Expiry**: Inactive rooms deleted after 1 hour

## Requirements Satisfied

- ✅ 8.1: Node.js server with ws WebSocket library
- ✅ 8.2: Exactly two players per room support
- ✅ 8.3: Message handling for join, ready, start, scoreUpdate, topOut, disconnect, heartbeat
- ✅ 8.4: Automatic cleanup of empty rooms
- ✅ 8.5: Configurable port with connection ready status