# Implementation Plan

- [x] 1. Set up WebSocket server infrastructure
  - Create Node.js server with ws library dependency
  - Implement basic WebSocket connection handling and message routing
  - Add room management with unique code generation and player limits
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

- [x] 2. Implement deterministic piece generation system
  - Create SeededRandom class with linear congruential generator
  - Extend TetrominoBag to accept and use seed for deterministic piece sequences
  - Write unit tests to verify identical sequences across different instances with same seed
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

- [x] 3. Create client-side WebSocket communication layer
  - Implement WebSocketClient class with connection lifecycle management
  - Add message serialization/deserialization with protocol validation
  - Implement reconnection logic with exponential backoff and 30-second grace period
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

- [x] 4. Extend menu system for multiplayer access
  - Add "MULTIPLAYER" option to existing Menu class menuItems array
  - Create MultiplayerMenu class for lobby functionality (create/join room UI)
  - Implement room code input validation and error message display
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 5. Implement ready/start system coordination
  - Add ready button UI and state management in MultiplayerMenu
  - Implement server-side ready state tracking and match start logic
  - Create countdown timer and game initialization with shared seed distribution
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 6. Create multiplayer game class with opponent display
  - Extend TetrisGame class to create MultiplayerGame with networking integration
  - Add opponent score and status display UI elements
  - Implement real-time score update broadcasting and receiving
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 9.1, 9.2, 9.3_

- [x] 7. Implement game state synchronization and events
  - Add score update message handling in MultiplayerGame
  - Implement top-out detection and notification system
  - Create match end logic with winner determination and cleanup
  - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [ ] 8. Add heartbeat system and connection monitoring
  - Implement ping/pong heartbeat mechanism in both client and server
  - Add connection status indicators in game UI
  - Create automatic cleanup for disconnected players and empty rooms
  - _Requirements: 7.1, 7.4, 7.5_

- [x] 9. Integrate multiplayer with existing game flow
  - Update main.js to handle multiplayer game mode transitions
  - Ensure proper cleanup when returning to menu from multiplayer
  - Add keyboard controls and game physics preservation in multiplayer mode
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

- [x] 10. Add error handling and user feedback
  - Implement connection error handling with retry mechanisms
  - Add user-friendly error messages for common failure scenarios
  - Create fallback to single-player mode when multiplayer is unavailable
  - _Requirements: 7.5, 2.4_

- [x] 11. Write comprehensive tests for multiplayer functionality
  - Create unit tests for SeededRandom and SynchronizedTetrominoBag classes
  - Write integration tests for client-server message protocol
  - Add end-to-end tests for complete multiplayer game flow
  - _Requirements: 4.3, 4.4_

- [ ] 12. Create server startup and configuration
  - Add package.json with ws dependency and start scripts
  - Create server configuration for port and connection limits
  - Add basic logging and monitoring for server operations
  - _Requirements: 8.1, 8.5_