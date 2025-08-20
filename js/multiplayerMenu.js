class MultiplayerMenu {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.selectedIndex = 0;
        this.menuItems = ['CREATE ROOM', 'JOIN ROOM', 'BACK'];
        this.currentScreen = 'lobby'; // lobby, join, create, waiting, ready, countdown
        this.roomCode = '';
        this.inputRoomCode = '';
        this.errorMessage = '';
        this.isInputActive = false;
        this.cursorVisible = true;
        this.cursorTimer = 0;
        this.isReady = false;
        this.opponentReady = false;
        this.opponentId = null;
        this.countdown = 0;
        this.isCountingDown = false;
        this.showFallbackOptions = false;
        this.showRetryButton = false;
    }

    handleInput(key) {
        if (this.currentScreen === 'lobby') {
            return this.handleLobbyInput(key);
        } else if (this.currentScreen === 'join') {
            return this.handleJoinInput(key);
        } else if (this.currentScreen === 'create') {
            return this.handleCreateInput(key);
        } else if (this.currentScreen === 'waiting') {
            return this.handleWaitingInput(key);
        } else if (this.currentScreen === 'ready') {
            return this.handleReadyInput(key);
        } else if (this.currentScreen === 'countdown') {
            return this.handleCountdownInput(key);
        }
        return null;
    }

    handleLobbyInput(key) {
        // Handle fallback to single-player when multiplayer is unavailable
        if (this.showFallbackOptions && key.toLowerCase() === 's') {
            return { action: 'fallbackToSinglePlayer' };
        }
        
        // Handle retry connection when retry button is shown
        if (this.showRetryButton && key.toLowerCase() === 'r') {
            return { action: 'retryConnection' };
        }
        
        switch (key) {
            case 'ArrowUp':
                this.selectedIndex = (this.selectedIndex - 1 + this.menuItems.length) % this.menuItems.length;
                break;
            case 'ArrowDown':
                this.selectedIndex = (this.selectedIndex + 1) % this.menuItems.length;
                break;
            case 'Enter':
                return this.selectLobbyItem();
            case 'Escape':
                return 'menu';
        }
        return null;
    }

    handleJoinInput(key) {
        if (key === 'Escape') {
            this.currentScreen = 'lobby';
            this.inputRoomCode = '';
            this.errorMessage = '';
            this.isInputActive = false;
            return null;
        }
        
        // Handle retry connection when retry button is shown
        if (this.showRetryButton && key.toLowerCase() === 'r') {
            return { action: 'retryConnection' };
        }
        
        // Handle fallback to single-player when multiplayer is unavailable
        if (this.showFallbackOptions && key.toLowerCase() === 's') {
            return { action: 'fallbackToSinglePlayer' };
        }

        if (key === 'Enter') {
            if (this.inputRoomCode.length === 6) {
                // Validate room code format (6 alphanumeric characters)
                if (this.validateRoomCode(this.inputRoomCode)) {
                    // Return join action with room code
                    return { action: 'joinRoom', roomCode: this.inputRoomCode.toUpperCase() };
                } else {
                    this.errorMessage = 'Invalid room code format';
                }
            } else {
                this.errorMessage = 'Room code must be 6 characters';
            }
            return null;
        }

        // Handle text input for room code
        if (key.length === 1 && this.inputRoomCode.length < 6) {
            const char = key.toUpperCase();
            if (/[A-Z0-9]/.test(char)) {
                this.inputRoomCode += char;
                this.errorMessage = '';
            }
        } else if (key === 'Backspace' && this.inputRoomCode.length > 0) {
            this.inputRoomCode = this.inputRoomCode.slice(0, -1);
            this.errorMessage = '';
        }

        return null;
    }

    handleCreateInput(key) {
        if (key === 'Escape') {
            this.currentScreen = 'lobby';
            return null;
        }
        return null;
    }

    handleWaitingInput(key) {
        if (key === 'Escape') {
            // Return to lobby and disconnect from room
            this.currentScreen = 'lobby';
            return { action: 'leaveRoom' };
        }
        return null;
    }

    handleReadyInput(key) {
        if (key === 'Escape') {
            // Return to lobby and disconnect from room
            this.currentScreen = 'lobby';
            return { action: 'leaveRoom' };
        } else if (key === 'Enter' || key === ' ') {
            // Toggle ready state
            if (!this.isReady) {
                this.isReady = true;
                return { action: 'ready' };
            }
        }
        return null;
    }

    handleCountdownInput(key) {
        // No input allowed during countdown
        return null;
    }

    selectLobbyItem() {
        const selected = this.menuItems[this.selectedIndex];
        
        switch (selected) {
            case 'CREATE ROOM':
                return { action: 'createRoom' };
            case 'JOIN ROOM':
                this.currentScreen = 'join';
                this.isInputActive = true;
                break;
            case 'BACK':
                return 'menu';
        }
        return null;
    }

    validateRoomCode(code) {
        // Room code should be 6 alphanumeric characters
        return /^[A-Z0-9]{6}$/.test(code);
    }

    setRoomCode(code) {
        this.roomCode = code;
        this.currentScreen = 'waiting';
    }

    setOpponentJoined(opponentId) {
        this.opponentId = opponentId;
        this.currentScreen = 'ready';
    }

    setOpponentReady(ready) {
        this.opponentReady = ready;
    }

    startCountdown(countdownSeconds) {
        this.countdown = countdownSeconds;
        this.isCountingDown = true;
        this.currentScreen = 'countdown';
    }

    updateCountdown(seconds) {
        this.countdown = seconds;
        if (seconds <= 0) {
            this.isCountingDown = false;
            // Game will start, return to game mode
            return { action: 'startGame' };
        }
        return null;
    }

    setError(message) {
        this.errorMessage = message;
    }

    clearError() {
        this.errorMessage = '';
        this.showFallbackOptions = false;
        this.showRetryButton = false;
    }

    setConnectionStatus(webSocketClient) {
        this.webSocketClient = webSocketClient;
    }

    showConnectionError(error) {
        this.errorMessage = error.message || 'Connection failed';
        
        // Show appropriate options based on error type
        if (error.code === 'SERVER_UNAVAILABLE' || error.code === 'CONNECTION_TIMEOUT') {
            this.showFallbackOptions = true;
            this.showRetryButton = true;
        } else if (error.code === 'CONNECTION_FAILED') {
            this.showRetryButton = true;
        }
    }

    update(deltaTime) {
        // Update cursor blink animation
        this.cursorTimer += deltaTime;
        if (this.cursorTimer >= 500) {
            this.cursorVisible = !this.cursorVisible;
            this.cursorTimer = 0;
        }
    }

    render() {
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        switch (this.currentScreen) {
            case 'lobby':
                this.renderLobby();
                break;
            case 'join':
                this.renderJoinRoom();
                break;
            case 'create':
                this.renderCreateRoom();
                break;
            case 'waiting':
                this.renderWaitingRoom();
                break;
            case 'ready':
                this.renderReadyRoom();
                break;
            case 'countdown':
                this.renderCountdown();
                break;
        }
    }

    renderLobby() {
        // Title
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '24px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('MULTIPLAYER LOBBY', this.canvas.width / 2, 120);
        
        // Menu items
        this.ctx.font = '16px "Press Start 2P"';
        const startY = 250;
        const itemSpacing = 60;
        
        for (let i = 0; i < this.menuItems.length; i++) {
            const y = startY + i * itemSpacing;
            
            if (i === this.selectedIndex) {
                // Selected item highlight
                this.ctx.fillStyle = '#FFFF00';
                this.ctx.fillRect(this.canvas.width / 2 - 120, y - 25, 240, 40);
                
                // Selection arrows
                this.ctx.fillStyle = '#FF0000';
                this.ctx.fillText('>', this.canvas.width / 2 - 140, y);
                this.ctx.fillText('<', this.canvas.width / 2 + 120, y);
                
                this.ctx.fillStyle = '#000';
            } else {
                this.ctx.fillStyle = '#00FF00';
            }
            
            this.ctx.fillText(this.menuItems[i], this.canvas.width / 2, y);
        }
        
        // Error message (if any)
        if (this.errorMessage) {
            this.ctx.fillStyle = '#FF0000';
            this.ctx.font = '10px "Press Start 2P"';
            this.ctx.fillText(this.errorMessage, this.canvas.width / 2, 420);
            
            // Show fallback options if available
            if (this.showFallbackOptions) {
                this.ctx.fillStyle = '#FFFF00';
                this.ctx.font = '8px "Press Start 2P"';
                this.ctx.fillText('Press S for Single-Player or ESC for Main Menu', this.canvas.width / 2, 440);
            }
            
            // Show retry button if available
            if (this.showRetryButton) {
                this.ctx.fillStyle = '#00FFFF';
                this.ctx.font = '8px "Press Start 2P"';
                this.ctx.fillText('Press R to Retry Connection', this.canvas.width / 2, 460);
            }
        }
        
        // Connection status indicator
        if (this.webSocketClient) {
            this.renderConnectionStatus();
        }
        
        // Instructions
        this.ctx.fillStyle = '#888';
        this.ctx.font = '10px "Press Start 2P"';
        this.ctx.fillText('USE ↑↓ TO NAVIGATE, ENTER TO SELECT, ESC TO GO BACK', this.canvas.width / 2, 500);
        
        this.ctx.textAlign = 'left';
    }

    renderJoinRoom() {
        // Title
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '20px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('JOIN ROOM', this.canvas.width / 2, 120);
        
        // Instructions
        this.ctx.fillStyle = '#FFFF00';
        this.ctx.font = '12px "Press Start 2P"';
        this.ctx.fillText('Enter 6-character room code:', this.canvas.width / 2, 200);
        
        // Input box
        const inputBoxX = this.canvas.width / 2 - 100;
        const inputBoxY = 230;
        const inputBoxWidth = 200;
        const inputBoxHeight = 40;
        
        this.ctx.fillStyle = '#333';
        this.ctx.fillRect(inputBoxX, inputBoxY, inputBoxWidth, inputBoxHeight);
        this.ctx.strokeStyle = '#00FF00';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(inputBoxX, inputBoxY, inputBoxWidth, inputBoxHeight);
        
        // Input text
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '16px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        
        let displayText = this.inputRoomCode;
        if (this.isInputActive && this.cursorVisible && this.inputRoomCode.length < 6) {
            displayText += '_';
        }
        
        this.ctx.fillText(displayText, this.canvas.width / 2, inputBoxY + 25);
        
        // Error message
        if (this.errorMessage) {
            this.ctx.fillStyle = '#FF0000';
            this.ctx.font = '10px "Press Start 2P"';
            this.ctx.fillText(this.errorMessage, this.canvas.width / 2, 300);
            
            // Show fallback options if available
            if (this.showFallbackOptions) {
                this.ctx.fillStyle = '#FFFF00';
                this.ctx.font = '8px "Press Start 2P"';
                this.ctx.fillText('Press S for Single-Player or ESC for Main Menu', this.canvas.width / 2, 320);
            }
            
            // Show retry button if available
            if (this.showRetryButton) {
                this.ctx.fillStyle = '#00FFFF';
                this.ctx.font = '8px "Press Start 2P"';
                this.ctx.fillText('Press R to Retry Connection', this.canvas.width / 2, 340);
            }
        }
        
        // Instructions
        this.ctx.fillStyle = '#888';
        this.ctx.font = '10px "Press Start 2P"';
        this.ctx.fillText('TYPE ROOM CODE, ENTER TO JOIN, ESC TO GO BACK', this.canvas.width / 2, 450);
        
        this.ctx.textAlign = 'left';
    }

    renderCreateRoom() {
        // Title
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '20px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('CREATE ROOM', this.canvas.width / 2, 120);
        
        // Creating room message
        this.ctx.fillStyle = '#FFFF00';
        this.ctx.font = '12px "Press Start 2P"';
        this.ctx.fillText('Creating room...', this.canvas.width / 2, 250);
        
        // Instructions
        this.ctx.fillStyle = '#888';
        this.ctx.font = '10px "Press Start 2P"';
        this.ctx.fillText('ESC TO CANCEL', this.canvas.width / 2, 450);
        
        this.ctx.textAlign = 'left';
    }

    renderWaitingRoom() {
        // Title
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '20px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('WAITING FOR OPPONENT', this.canvas.width / 2, 120);
        
        // Room code display
        this.ctx.fillStyle = '#FFFF00';
        this.ctx.font = '16px "Press Start 2P"';
        this.ctx.fillText('Room Code:', this.canvas.width / 2, 200);
        
        // Room code box
        const codeBoxX = this.canvas.width / 2 - 60;
        const codeBoxY = 220;
        const codeBoxWidth = 120;
        const codeBoxHeight = 40;
        
        this.ctx.fillStyle = '#333';
        this.ctx.fillRect(codeBoxX, codeBoxY, codeBoxWidth, codeBoxHeight);
        this.ctx.strokeStyle = '#FFFF00';
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(codeBoxX, codeBoxY, codeBoxWidth, codeBoxHeight);
        
        this.ctx.fillStyle = '#FFFF00';
        this.ctx.font = '18px "Press Start 2P"';
        this.ctx.fillText(this.roomCode, this.canvas.width / 2, codeBoxY + 25);
        
        // Status message
        this.ctx.fillStyle = '#00FFFF';
        this.ctx.font = '12px "Press Start 2P"';
        this.ctx.fillText('Share this code with your opponent', this.canvas.width / 2, 320);
        
        // Instructions
        this.ctx.fillStyle = '#888';
        this.ctx.font = '10px "Press Start 2P"';
        this.ctx.fillText('ESC TO LEAVE ROOM', this.canvas.width / 2, 450);
        
        this.ctx.textAlign = 'left';
    }

    renderReadyRoom() {
        // Title
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '20px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('BOTH PLAYERS CONNECTED', this.canvas.width / 2, 100);
        
        // Room code display
        this.ctx.fillStyle = '#FFFF00';
        this.ctx.font = '12px "Press Start 2P"';
        this.ctx.fillText('Room Code: ' + this.roomCode, this.canvas.width / 2, 140);
        
        // Ready status section
        const leftX = this.canvas.width / 4;
        const rightX = (this.canvas.width * 3) / 4;
        const statusY = 200;
        
        // Player 1 (current player) status
        this.ctx.fillStyle = '#00FFFF';
        this.ctx.font = '14px "Press Start 2P"';
        this.ctx.fillText('YOU', leftX, statusY);
        
        if (this.isReady) {
            this.ctx.fillStyle = '#00FF00';
            this.ctx.fillText('READY!', leftX, statusY + 30);
        } else {
            this.ctx.fillStyle = '#FFFF00';
            this.ctx.fillText('NOT READY', leftX, statusY + 30);
        }
        
        // Player 2 (opponent) status
        this.ctx.fillStyle = '#00FFFF';
        this.ctx.fillText('OPPONENT', rightX, statusY);
        
        if (this.opponentReady) {
            this.ctx.fillStyle = '#00FF00';
            this.ctx.fillText('READY!', rightX, statusY + 30);
        } else {
            this.ctx.fillStyle = '#FF8800';
            this.ctx.fillText('NOT READY', rightX, statusY + 30);
        }
        
        // Ready button (if not ready yet)
        if (!this.isReady) {
            const buttonY = 320;
            const buttonWidth = 200;
            const buttonHeight = 50;
            const buttonX = this.canvas.width / 2 - buttonWidth / 2;
            
            // Button background
            this.ctx.fillStyle = '#333';
            this.ctx.fillRect(buttonX, buttonY, buttonWidth, buttonHeight);
            this.ctx.strokeStyle = '#00FF00';
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(buttonX, buttonY, buttonWidth, buttonHeight);
            
            // Button text
            this.ctx.fillStyle = '#00FF00';
            this.ctx.font = '16px "Press Start 2P"';
            this.ctx.fillText('PRESS ENTER TO READY', this.canvas.width / 2, buttonY + 30);
        } else {
            // Waiting message
            this.ctx.fillStyle = '#FFFF00';
            this.ctx.font = '12px "Press Start 2P"';
            if (!this.opponentReady) {
                this.ctx.fillText('Waiting for opponent to ready up...', this.canvas.width / 2, 320);
            } else {
                this.ctx.fillText('Both players ready! Starting soon...', this.canvas.width / 2, 320);
            }
        }
        
        // Instructions
        this.ctx.fillStyle = '#888';
        this.ctx.font = '10px "Press Start 2P"';
        this.ctx.fillText('ENTER/SPACE TO READY UP, ESC TO LEAVE ROOM', this.canvas.width / 2, 450);
        
        this.ctx.textAlign = 'left';
    }

    renderCountdown() {
        // Title
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '20px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('GET READY!', this.canvas.width / 2, 120);
        
        // Countdown number
        this.ctx.fillStyle = '#FF0000';
        this.ctx.font = '72px "Press Start 2P"';
        
        if (this.countdown > 0) {
            this.ctx.fillText(this.countdown.toString(), this.canvas.width / 2, 280);
        } else {
            this.ctx.fillText('GO!', this.canvas.width / 2, 280);
        }
        
        // Room info
        this.ctx.fillStyle = '#FFFF00';
        this.ctx.font = '12px "Press Start 2P"';
        this.ctx.fillText('Room: ' + this.roomCode, this.canvas.width / 2, 380);
        
        this.ctx.textAlign = 'left';
    }

    renderConnectionStatus() {
        if (!this.webSocketClient) return;
        
        const connectionState = this.webSocketClient.getConnectionState();
        let statusText = '';
        let statusColor = '#00FF00';
        let statusIcon = '●';
        
        switch (connectionState) {
            case 'connected':
                statusText = 'CONNECTED';
                statusColor = '#00FF00';
                statusIcon = '●';
                break;
            case 'connecting':
                statusText = 'CONNECTING...';
                statusColor = '#FFFF00';
                statusIcon = '◐';
                break;
            case 'reconnecting':
                statusText = 'RECONNECTING...';
                statusColor = '#FF8800';
                statusIcon = '◑';
                break;
            case 'disconnected':
                statusText = 'DISCONNECTED';
                statusColor = '#FF0000';
                statusIcon = '○';
                break;
            default:
                statusText = 'UNKNOWN';
                statusColor = '#888888';
                statusIcon = '?';
        }
        
        // Render connection status in top-right corner
        this.ctx.font = '8px "Press Start 2P"';
        this.ctx.fillStyle = statusColor;
        this.ctx.textAlign = 'right';
        this.ctx.fillText(statusIcon + ' ' + statusText, this.canvas.width - 20, 30);
        
        // Add heartbeat info for connected state
        if (connectionState === 'connected' && this.webSocketClient.lastPingReceived) {
            const heartbeatAge = Date.now() - this.webSocketClient.lastPingReceived;
            const secondsAgo = Math.floor(heartbeatAge / 1000);
            
            if (heartbeatAge > 35000) {
                this.ctx.fillStyle = '#FFFF00';
                this.ctx.fillText('⚠ HEARTBEAT DELAY', this.canvas.width - 20, 45);
            } else {
                this.ctx.fillStyle = '#00FF00';
                this.ctx.fillText('♥ ' + secondsAgo + 's', this.canvas.width - 20, 45);
            }
        }
        
        this.ctx.textAlign = 'center';
    }

    reset() {
        this.selectedIndex = 0;
        this.currentScreen = 'lobby';
        this.roomCode = '';
        this.inputRoomCode = '';
        this.errorMessage = '';
        this.isInputActive = false;
        this.cursorVisible = true;
        this.cursorTimer = 0;
        this.isReady = false;
        this.opponentReady = false;
        this.opponentId = null;
        this.countdown = 0;
        this.isCountingDown = false;
        this.showFallbackOptions = false;
        this.showRetryButton = false;
        this.webSocketClient = null;
    }
}