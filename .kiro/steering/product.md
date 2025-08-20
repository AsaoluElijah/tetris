# Product Overview

## Multiplayer Tetris Game

A real-time multiplayer Tetris implementation with WebSocket-based networking. The game features both single-player and multiplayer modes with synchronized gameplay mechanics.

### Core Features
- **Single-player Tetris**: Classic Tetris gameplay with standard mechanics
- **Real-time multiplayer**: 2-player rooms with synchronized piece generation
- **Room-based matchmaking**: 6-character room codes for joining games
- **Retro aesthetic**: CRT-style visual effects and pixel-perfect rendering
- **Cross-platform**: Browser-based client with Node.js WebSocket server

### Key Requirements
- Preserve all existing single-player mechanics in multiplayer mode
- Maintain identical controls and physics between game modes
- Provide graceful fallbacks when multiplayer is unavailable
- Support reconnection and disconnection handling
- Synchronized random piece generation using shared seeds

### Target Users
Players looking for classic Tetris gameplay with the option to compete against friends in real-time matches.