# Technology Stack

## Frontend
- **Vanilla JavaScript**: ES6+ features, no frameworks
- **HTML5 Canvas**: 2D rendering with pixel-perfect graphics
- **CSS3**: Retro CRT styling with scanlines and overlays
- **WebSocket API**: Real-time client-server communication

## Backend
- **Node.js**: Server runtime (>=14.0.0)
- **ws library**: WebSocket server implementation
- **Built-in modules**: crypto, events (no external dependencies)

## Testing
- **Vitest**: Test runner and assertion library
- **Mock implementations**: WebSocket mocking for unit tests

## Development Tools
- **npm**: Package management and scripts
- **Node.js inspector**: Debugging support

## Common Commands

### Development
```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Start production server
npm run prod

# Start with debugging
npm run monitor
```

### Testing
```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch
```

### Server Management
```bash
# Start server (default port 8080)
npm start

# Start with custom port
PORT=3000 npm start

# Start with environment variables
NODE_ENV=production PORT=8080 npm start
```

## Architecture Patterns
- **Event-driven**: WebSocket message handling and game events
- **Class-based OOP**: Game entities and managers
- **State management**: Scene-based game state transitions
- **Modular design**: Separate files for distinct responsibilities
- **Graceful degradation**: Fallback to single-player when multiplayer unavailable