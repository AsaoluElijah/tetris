# Requirements Document

## Introduction

This feature adds real-time multiplayer functionality to the existing retro Tetris game. Players will be able to create or join rooms for head-to-head matches while preserving the single-player experience. The multiplayer mode uses a WebSocket-based Node.js server to coordinate matches between exactly two players, ensuring synchronized gameplay with identical piece sequences and real-time status updates.

## Requirements

### Requirement 1

**User Story:** As a player, I want to access a multiplayer menu option from the main menu, so that I can play against other players online.

#### Acceptance Criteria

1. WHEN the player navigates the main menu THEN the system SHALL display a "MULTIPLAYER" option alongside existing menu items
2. WHEN the player selects the multiplayer option THEN the system SHALL navigate to the multiplayer lobby screen
3. WHEN the player is in multiplayer mode THEN the system SHALL maintain the existing single-player functionality unchanged

### Requirement 2

**User Story:** As a player, I want to create or join a game room, so that I can find an opponent to play against.

#### Acceptance Criteria

1. WHEN the player enters the multiplayer lobby THEN the system SHALL display options to "CREATE ROOM" and "JOIN ROOM"
2. WHEN the player creates a room THEN the system SHALL generate a unique room code and display it to the player
3. WHEN the player joins a room THEN the system SHALL prompt for a room code and attempt connection
4. WHEN a room code is invalid or room is full THEN the system SHALL display an appropriate error message
5. WHEN a room has exactly two players THEN the system SHALL prevent additional players from joining

### Requirement 3

**User Story:** As a player, I want a ready/start system, so that both players can confirm they're prepared before the match begins.

#### Acceptance Criteria

1. WHEN both players are in a room THEN the system SHALL display a "READY" button for each player
2. WHEN a player clicks ready THEN the system SHALL broadcast their ready status to the opponent
3. WHEN both players are ready THEN the system SHALL automatically start the match after a brief countdown
4. WHEN the match starts THEN the system SHALL send a shared seed to both clients for piece generation

### Requirement 4

**User Story:** As a player, I want synchronized piece sequences with my opponent, so that we have fair and identical gameplay conditions.

#### Acceptance Criteria

1. WHEN a match starts THEN the server SHALL generate and send a shared seed to both clients
2. WHEN clients receive the seed THEN they SHALL initialize their 7-bag generators with identical parameters
3. WHEN pieces are generated THEN both players SHALL receive the same sequence of tetrominoes
4. WHEN the bag is exhausted THEN both clients SHALL refill using the same deterministic algorithm
5. IF clients become desynchronized THEN the system SHALL NOT attempt mid-game reseeding

### Requirement 5

**User Story:** As a player, I want to see my opponent's score and status during gameplay, so that I can track the competitive progress.

#### Acceptance Criteria

1. WHEN in a multiplayer match THEN the system SHALL display the opponent's current score in real-time
2. WHEN the opponent's status changes THEN the system SHALL update the display to show "playing", "topped out", or "disconnected"
3. WHEN score updates occur THEN the system SHALL broadcast changes within 100ms
4. WHEN displaying opponent information THEN the system SHALL NOT interfere with the player's own game board visibility

### Requirement 6

**User Story:** As a player, I want to continue playing after my opponent tops out, so that I can achieve my best possible score.

#### Acceptance Criteria

1. WHEN one player tops out THEN the system SHALL broadcast a "Player topped out" message to the surviving player
2. WHEN receiving a top-out notification THEN the surviving player SHALL be able to continue playing uninterrupted
3. WHEN both players have topped out THEN the system SHALL end the match and display final results
4. WHEN both players leave the room THEN the system SHALL clean up the room resources

### Requirement 7

**User Story:** As a player, I want reliable connection handling, so that temporary network issues don't immediately end my game.

#### Acceptance Criteria

1. WHEN the connection is established THEN the system SHALL implement ping/pong heartbeat messages every 30 seconds
2. WHEN a player disconnects THEN the system SHALL maintain the room state for 30 seconds
3. WHEN a disconnected player reconnects within 30 seconds THEN the system SHALL restore them to the same room and game state
4. WHEN the reconnection window expires THEN the system SHALL notify the remaining player and allow continued solo play
5. WHEN connection issues occur THEN the system SHALL display appropriate status messages to the user

### Requirement 8

**User Story:** As a developer, I want a lightweight WebSocket server, so that the multiplayer infrastructure is simple and maintainable.

#### Acceptance Criteria

1. WHEN implementing the server THEN the system SHALL use Node.js with the 'ws' WebSocket library
2. WHEN managing rooms THEN the server SHALL support exactly two players per room
3. WHEN handling events THEN the server SHALL process: join, ready, start, scoreUpdate, topOut, disconnect, and heartbeat messages
4. WHEN a room becomes empty THEN the server SHALL automatically clean up room resources
5. WHEN the server starts THEN it SHALL be ready to accept connections on a configurable port

### Requirement 9

**User Story:** As a player, I want seamless integration with the existing game, so that multiplayer feels like a natural extension of the single-player experience.

#### Acceptance Criteria

1. WHEN playing multiplayer THEN the system SHALL use the same game mechanics, controls, and visual style as single-player
2. WHEN switching between single-player and multiplayer THEN the system SHALL maintain consistent user interface patterns
3. WHEN in multiplayer mode THEN the system SHALL preserve all existing keyboard controls and game physics
4. WHEN returning to the menu THEN the system SHALL properly disconnect from multiplayer sessions and clean up resources