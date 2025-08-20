class SceneManager {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.currentScene = 'menu';

        this.menu = new Menu(canvas, ctx);
        this.multiplayerMenu = new MultiplayerMenu(canvas, ctx);
        this.game = new TetrisGame(canvas, ctx);

        // WebSocket client for multiplayer
        this.wsClient = null;
        this.gameSeed = null;

        this.lastTime = 0;

        this.setupEventListeners();
    }

    setupEventListeners() {
        document.addEventListener('keydown', (e) => {
            this.handleKeyDown(e);
        });

        // Prevent default behavior for game keys
        document.addEventListener('keydown', (e) => {
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
                e.preventDefault();
            }
        });
    }

    handleKeyDown(e) {
        const key = e.key;

        if (this.currentScene === 'menu') {
            const result = this.menu.handleInput(key);
            if (result === 'game') {
                this.switchToGame();
            } else if (result === 'multiplayer') {
                this.switchToMultiplayer();
            }
        } else if (this.currentScene === 'multiplayer') {
            const result = this.multiplayerMenu.handleInput(key);
            if (result === 'menu') {
                this.switchToMenu();
            } else if (result && typeof result === 'object') {
                // Handle multiplayer actions (createRoom, joinRoom, etc.)
                this.handleMultiplayerAction(result);
            }
        } else if (this.currentScene === 'game') {
            // Handle Escape key for both single-player and multiplayer (Requirement 9.4)
            if (key === 'Escape') {
                this.switchToMenu();
                return;
            }

            // Handle game over state
            if (this.game.gameOver) {
                if (key === 'Escape') {
                    this.switchToMenu();
                }
                return;
            }

            // Preserve all existing keyboard controls for both single-player and multiplayer (Requirement 9.3)
            switch (key) {
                case 'ArrowLeft':
                    this.game.movePiece(-1, 0);
                    break;
                case 'ArrowRight':
                    this.game.movePiece(1, 0);
                    break;
                case 'ArrowDown':
                    this.game.dropPiece();
                    // Soft drop scoring is handled within the game classes to preserve physics (Requirement 9.3)
                    break;
                case 'ArrowUp':
                    this.game.rotatePiece();
                    break;
                case ' ':
                    this.game.hardDrop();
                    break;
                case 'p':
                case 'P':
                    // Pause functionality preserved for both modes (Requirement 9.3)
                    this.game.paused = !this.game.paused;
                    break;
            }
        }
    }

    switchToMenu() {
        this.currentScene = 'menu';
        this.menu.reset();

        // Proper cleanup when returning to menu from multiplayer (Requirement 9.4)
        if (this.game && this.game.isMultiplayer) {
            // Clean up multiplayer game resources
            this.game.destroy();

            // Reset to single-player game instance to maintain consistent interface (Requirement 9.2)
            this.game = new TetrisGame(this.canvas, this.ctx);
        }

        // Disconnect from multiplayer session and clean up resources (Requirement 9.4)
        if (this.wsClient) {
            try {
                // Send leave room message if still connected
                if (this.wsClient.isConnected()) {
                    this.wsClient.send({ type: 'leaveRoom' });
                }
                this.wsClient.disconnect();
            } catch (error) {
                console.error('Error during multiplayer cleanup:', error);
            } finally {
                this.wsClient = null;
            }
        }

        // Clear game seed
        this.gameSeed = null;

        console.log('Returned to menu, multiplayer resources cleaned up');
    }

    switchToGame() {
        this.currentScene = 'game';

        // Ensure we're using single-player game for regular game mode (Requirement 9.2)
        if (this.game.isMultiplayer) {
            this.game = new TetrisGame(this.canvas, this.ctx);
        }

        this.game.reset();
    }

    switchToMultiplayer() {
        this.currentScene = 'multiplayer';
        this.multiplayerMenu.reset();
    }

    handleMultiplayerAction(action) {
        switch (action.action) {
            case 'createRoom':
                this.createRoom();
                break;
            case 'joinRoom':
                this.joinRoom(action.roomCode);
                break;
            case 'leaveRoom':
                this.leaveRoom();
                break;
            case 'ready':
                this.setPlayerReady();
                break;
            case 'startGame':
                this.startMultiplayerGame();
                break;
            case 'fallbackToSinglePlayer':
                // Fallback to single-player mode when multiplayer is unavailable
                this.switchToGame();
                break;
            case 'retryConnection':
                // Retry connection to multiplayer server
                this.retryMultiplayerConnection();
                break;
        }
    }

    async createRoom() {
        try {
            // Show creating room state
            this.multiplayerMenu.currentScreen = 'create';
            this.multiplayerMenu.clearError();

            if (!this.wsClient) {
                this.wsClient = new WebSocketClient();
                this.setupWebSocketHandlers();
                await this.wsClient.connect();
            }

            // Send create room request
            this.wsClient.createRoom();

        } catch (error) {
            console.error('Failed to create room:', error);

            // Provide user-friendly error messages based on error type (Requirement 7.5)
            let errorMessage = 'Failed to create room';

            if (error.code === 'CONNECTION_TIMEOUT' || error.code === 'SERVER_UNAVAILABLE') {
                errorMessage = 'Multiplayer server is not available. Try again later.';
            } else if (error.code === 'CONNECTION_FAILED') {
                errorMessage = 'Cannot connect to multiplayer server. Check your internet connection.';
            } else if (error.code === 'INITIALIZATION_FAILED') {
                errorMessage = 'Failed to initialize multiplayer connection.';
            }

            this.multiplayerMenu.setError(errorMessage);
            this.multiplayerMenu.currentScreen = 'lobby';

            // Offer fallback to single-player mode
            this.showMultiplayerUnavailableDialog();
        }
    }

    async joinRoom(roomCode) {
        try {
            // Clear any existing errors
            this.multiplayerMenu.clearError();

            if (!this.wsClient) {
                this.wsClient = new WebSocketClient();
                this.setupWebSocketHandlers();
                await this.wsClient.connect();
            }

            // Send join room request
            this.wsClient.joinRoom(roomCode);

        } catch (error) {
            console.error('Failed to join room:', error);

            // Provide user-friendly error messages based on error type (Requirement 7.5)
            let errorMessage = 'Failed to join room';

            if (error.code === 'CONNECTION_TIMEOUT' || error.code === 'SERVER_UNAVAILABLE') {
                errorMessage = 'Multiplayer server is not available. Try again later.';
            } else if (error.code === 'CONNECTION_FAILED') {
                errorMessage = 'Cannot connect to multiplayer server. Check your internet connection.';
            } else if (error.code === 'INITIALIZATION_FAILED') {
                errorMessage = 'Failed to initialize multiplayer connection.';
            }

            this.multiplayerMenu.setError(errorMessage);

            // Offer fallback to single-player mode
            this.showMultiplayerUnavailableDialog();
        }
    }

    leaveRoom() {
        if (this.wsClient) {
            this.wsClient.disconnect();
            this.wsClient = null;
        }
    }

    setPlayerReady() {
        if (this.wsClient && this.wsClient.isConnected()) {
            this.wsClient.setReady();
        }
    }

    startMultiplayerGame() {
        // Transition to multiplayer game mode (Requirement 9.1)
        this.currentScene = 'game';

        // Replace the single-player game with multiplayer game while preserving game mechanics (Requirement 9.1)
        if (this.gameSeed && this.wsClient) {
            // Clean up existing game if it exists
            if (this.game && this.game.destroy) {
                this.game.destroy();
            }

            // Create new multiplayer game instance with same mechanics and controls (Requirement 9.1, 9.3)
            this.game = new MultiplayerGame(this.canvas, this.ctx, this.wsClient, this.gameSeed);

            console.log('Multiplayer game started with seed:', this.gameSeed);
        } else {
            console.error('Cannot start multiplayer game: missing seed or WebSocket client');
            // Fallback to menu if multiplayer setup fails
            this.switchToMenu();
        }
    }

    setupWebSocketHandlers() {
        this.wsClient.on('roomCreated', (data) => {
            console.log('Room created:', data.roomCode);
            this.multiplayerMenu.setRoomCode(data.roomCode);
        });

        this.wsClient.on('roomJoined', (data) => {
            console.log('Room joined:', data);
            this.multiplayerMenu.setRoomCode(data.roomCode);

            // If there's an opponent, switch to ready screen
            if (data.opponentId) {
                this.multiplayerMenu.setOpponentJoined(data.opponentId);
            }
        });

        this.wsClient.on('playerJoined', (data) => {
            console.log('Player joined:', data);
            if (data.playerCount === 2) {
                // Opponent joined, switch to ready screen
                this.multiplayerMenu.setOpponentJoined(data.playerId);
            }
        });

        this.wsClient.on('playerReady', (data) => {
            console.log('Player ready:', data);
            this.multiplayerMenu.setOpponentReady(true);
        });

        this.wsClient.on('countdownStart', (data) => {
            console.log('Countdown starting:', data);
            this.multiplayerMenu.startCountdown(data.countdown);
            // Store the seed for game initialization
            this.gameSeed = data.seed;
        });

        this.wsClient.on('countdownUpdate', (data) => {
            console.log('Countdown update:', data.countdown);
            const result = this.multiplayerMenu.updateCountdown(data.countdown);
            if (result && result.action === 'startGame') {
                this.startMultiplayerGame();
            }
        });

        this.wsClient.on('gameStart', (data) => {
            console.log('Game starting with seed:', data.seed);
            this.gameSeed = data.seed;
            this.startMultiplayerGame();
        });

        this.wsClient.on('error', (data) => {
            console.error('WebSocket error:', data.message);

            // Handle server-side error messages (Requirement 2.4)
            let errorMessage = data.message;

            // Map common server errors to user-friendly messages
            if (data.message.includes('room not found') || data.message.includes('invalid room')) {
                errorMessage = 'Room code not found. Please check the code and try again.';
            } else if (data.message.includes('room full') || data.message.includes('room is full')) {
                errorMessage = 'Room is full. Only 2 players can join a room.';
            } else if (data.message.includes('already in room')) {
                errorMessage = 'You are already in a room.';
            }

            this.multiplayerMenu.setError(errorMessage);
        });

        // Handle connection state changes with user feedback (Requirement 7.5)
        this.wsClient.on('connectionStateChanged', (state) => {
            if (state === 'disconnected' && this.currentScene === 'multiplayer') {
                this.multiplayerMenu.setError('Connection lost. Please try again.');
            } else if (state === 'reconnecting' && this.currentScene === 'multiplayer') {
                this.multiplayerMenu.setError('Reconnecting to server...');
            }
        });

        // Handle reconnection failure
        this.wsClient.on('reconnectionFailed', () => {
            if (this.currentScene === 'multiplayer') {
                this.multiplayerMenu.setError('Failed to reconnect. Multiplayer unavailable.');
                this.showMultiplayerUnavailableDialog();
            }
        });

        // Handle reconnection attempts for user feedback (Requirement 7.5)
        this.wsClient.on('reconnectionAttempt', (data) => {
            if (this.currentScene === 'multiplayer') {
                this.multiplayerMenu.setError(`Reconnecting... (${data.attempt}/${data.maxAttempts})`);
            }
        });

        // Handle individual reconnection attempt failures
        this.wsClient.on('reconnectionAttemptFailed', (data) => {
            if (this.currentScene === 'multiplayer') {
                if (data.willRetry) {
                    this.multiplayerMenu.setError(`Connection failed. Retrying... (${data.attempt}/${this.wsClient.maxReconnectAttempts})`);
                } else {
                    this.multiplayerMenu.setError('All reconnection attempts failed.');
                }
            }
        });
    }

    // Add method to show fallback dialog
    showMultiplayerUnavailableDialog() {
        // Set a special error state that offers single-player fallback and retry
        this.multiplayerMenu.setError('Multiplayer unavailable. Press R to retry, S for single-player, or ESC for menu.');
        this.multiplayerMenu.showFallbackOptions = true;
        this.multiplayerMenu.showRetryButton = true;
    }

    // Add method to retry multiplayer connection
    async retryMultiplayerConnection() {
        try {
            this.multiplayerMenu.clearError();

            if (this.wsClient) {
                // Use the retry method which resets attempts and tries fresh connection
                await this.wsClient.retryConnection();
                this.multiplayerMenu.setError('Connection restored! You can now create or join rooms.');
            } else {
                // Create new client and connect
                this.wsClient = new WebSocketClient();
                this.setupWebSocketHandlers();
                await this.wsClient.connect();
                this.multiplayerMenu.setError('Connected to multiplayer server!');
            }

            // Clear error after a short delay to show success message
            setTimeout(() => {
                this.multiplayerMenu.clearError();
            }, 2000);

        } catch (error) {
            console.error('Retry connection failed:', error);

            let errorMessage = 'Retry failed. ';
            if (error.code === 'CONNECTION_TIMEOUT' || error.code === 'SERVER_UNAVAILABLE') {
                errorMessage += 'Server is still unavailable.';
            } else if (error.code === 'CONNECTION_FAILED') {
                errorMessage += 'Check your internet connection.';
            } else {
                errorMessage += 'Please try again later.';
            }

            this.multiplayerMenu.setError(errorMessage);
            this.showMultiplayerUnavailableDialog();
        }
    }



    update(currentTime) {
        const deltaTime = currentTime - this.lastTime;
        this.lastTime = currentTime;

        if (this.currentScene === 'game') {
            this.game.update(deltaTime);
        } else if (this.currentScene === 'multiplayer') {
            this.multiplayerMenu.update(deltaTime);
        }
    }

    render() {
        if (this.currentScene === 'menu') {
            this.menu.render();
        } else if (this.currentScene === 'game') {
            this.game.render();
        } else if (this.currentScene === 'multiplayer') {
            this.multiplayerMenu.render();
        }
    }

    gameLoop(currentTime) {
        this.update(currentTime);
        this.render();
        requestAnimationFrame((time) => this.gameLoop(time));
    }

    start() {
        this.gameLoop(0);
    }
}