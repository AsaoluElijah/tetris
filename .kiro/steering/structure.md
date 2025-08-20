# Project Structure

## Root Files
- `index.html` - Main HTML entry point with canvas and script includes
- `styles.css` - Retro CRT styling and visual effects
- `server.js` - Node.js WebSocket server implementation
- `package.json` - Dependencies and npm scripts

## JavaScript Architecture (`js/`)
- `main.js` - Application entry point and initialization
- `sceneManager.js` - Game state management and scene transitions
- `game.js` - Core single-player Tetris game logic
- `multiplayerGame.js` - Multiplayer extension of base game
- `menu.js` - Main menu interface
- `multiplayerMenu.js` - Multiplayer lobby and room management
- `webSocketClient.js` - Client-side networking and connection handling
- `tetromino.js` - Tetris piece definitions and rotations
- `seededRandom.js` - Synchronized random number generation

## Testing (`tests/`)
- Unit tests for each major component
- Mock implementations for WebSocket testing
- Integration tests for multiplayer functionality
- End-to-end test files in root directory

## Configuration
- `.env.example` - Environment variable template
- `.gitignore` - Git exclusions
- `.vscode/` - VS Code workspace settings
- `.kiro/` - Kiro AI assistant configuration and steering

## Naming Conventions
- **Classes**: PascalCase (`TetrisGame`, `WebSocketClient`)
- **Files**: camelCase for JS, kebab-case for test files
- **Methods**: camelCase (`handleMessage`, `spawnNewPiece`)
- **Constants**: UPPER_SNAKE_CASE (`MAX_CONNECTIONS`)
- **Events**: camelCase (`playerJoined`, `gameStart`)

## Code Organization Principles
- **Single responsibility**: Each file handles one major concern
- **Inheritance**: `MultiplayerGame` extends `TetrisGame`
- **Composition**: Scene manager coordinates multiple components
- **Event-driven**: WebSocket and game events drive state changes
- **Modular imports**: Script tags in dependency order in HTML

## File Dependencies
```
index.html
├── seededRandom.js
├── tetromino.js
├── game.js
├── webSocketClient.js
├── multiplayerGame.js
├── menu.js
├── multiplayerMenu.js
├── sceneManager.js
└── main.js
```

## Key Patterns
- **Scene-based architecture**: Menu → Multiplayer Menu → Game transitions
- **Event handlers**: WebSocket message routing and game event handling
- **State preservation**: Maintain game mechanics across single/multiplayer modes
- **Graceful fallbacks**: Handle network failures and disconnections