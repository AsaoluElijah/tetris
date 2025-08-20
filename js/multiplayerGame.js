class MultiplayerGame extends TetrisGame {
    constructor(canvas, ctx, webSocketClient, seed) {
        super(canvas, ctx);
        
        // Replace the regular bag with synchronized bag using the shared seed
        this.bag = new SynchronizedTetrominoBag(seed);
        
        // Reset pieces to use the new synchronized bag
        this.currentPiece = null;
        this.nextPiece = null;
        this.spawnNewPiece();
        
        // Networking
        this.webSocketClient = webSocketClient;
        this.isMultiplayer = true;
        
        // Opponent state
        this.opponent = {
            score: 0,
            lines: 0,
            level: 1,
            status: 'playing' // 'playing', 'topped-out', 'disconnected'
        };
        
        // Score update throttling
        this.lastScoreUpdate = 0;
        this.scoreUpdateInterval = 100; // 100ms minimum between updates
        
        // Match state
        this.matchEnded = false;
        this.matchEndData = null;
        
        // Notification system
        this.notification = null;
        this.notificationTimer = null;
        
        // Bind event handlers
        this.setupNetworkHandlers();
    }

    setupNetworkHandlers() {
        // Listen for opponent updates
        this.webSocketClient.on('opponentUpdate', (data) => {
            this.handleOpponentUpdate(data);
        });
        
        // Listen for match end
        this.webSocketClient.on('matchEnd', (data) => {
            this.handleMatchEnd(data);
        });
        
        // Listen for player topped out notifications
        this.webSocketClient.on('playerToppedOut', (data) => {
            this.handlePlayerToppedOut(data);
        });
        
        // Listen for player disconnection notifications
        this.webSocketClient.on('playerDisconnected', (data) => {
            this.handlePlayerDisconnected(data);
        });
        
        // Listen for connection state changes
        this.webSocketClient.on('connectionStateChanged', (state) => {
            if (state === 'disconnected') {
                this.opponent.status = 'disconnected';
                this.showNotification('CONNECTION LOST - ATTEMPTING RECONNECT...', 5000);
            } else if (state === 'reconnecting') {
                this.showNotification('RECONNECTING...', 2000);
            } else if (state === 'connected') {
                this.showNotification('CONNECTION RESTORED', 2000);
            }
        });
        
        // Listen for grace period expiration (Requirement 7.4)
        this.webSocketClient.on('graceExpired', (data) => {
            this.handleGraceExpired(data);
        });
        
        // Listen for connection issues (Requirement 7.5)
        this.webSocketClient.on('connectionIssue', (issue) => {
            this.showNotification(`CONNECTION ISSUE: ${issue.toUpperCase()}`, 3000);
        });
        
        // Listen for reconnection events
        this.webSocketClient.on('reconnected', () => {
            this.showNotification('RECONNECTED SUCCESSFULLY', 2000);
        });
        
        this.webSocketClient.on('reconnectionFailed', () => {
            this.showNotification('RECONNECTION FAILED - CONTINUING SOLO', 5000);
        });
    }

    handleOpponentUpdate(data) {
        this.opponent.score = data.score || 0;
        this.opponent.lines = data.lines || 0;
        this.opponent.level = data.level || 1;
        this.opponent.status = data.status || 'playing';
    }

    handlePlayerToppedOut(data) {
        // Handle opponent topped out notification (Requirement 6.1)
        if (data.playerId !== this.webSocketClient.getPlayerId()) {
            this.opponent.status = 'topped-out';
            this.opponent.score = data.finalScore || this.opponent.score;
            
            // Display notification to surviving player (Requirement 6.1)
            this.showNotification('OPPONENT TOPPED OUT - CONTINUE PLAYING!');
            
            // Player can continue playing uninterrupted (Requirement 6.2)
            console.log('Opponent topped out, continuing solo play');
        }
    }

    handlePlayerDisconnected(data) {
        // Handle opponent disconnection
        if (data.playerId !== this.webSocketClient.getPlayerId()) {
            this.opponent.status = 'disconnected';
            
            // Show grace period notification (Requirement 7.2)
            const graceTime = data.graceTimeRemaining ? Math.floor(data.graceTimeRemaining / 1000) : 30;
            this.showNotification(`OPPONENT DISCONNECTED - ${graceTime}S TO RECONNECT`, 3000);
        }
    }

    handleGraceExpired(data) {
        // Handle grace period expiration (Requirement 7.4)
        if (data.playerId !== this.webSocketClient.getPlayerId()) {
            this.opponent.status = 'disconnected';
            this.showNotification('OPPONENT RECONNECTION FAILED - CONTINUING SOLO', 5000);
        }
    }

    handleMatchEnd(data) {
        // Handle match end scenarios (Requirement 6.3)
        this.matchEnded = true;
        this.matchEndData = data;
        
        if (data.reason === 'both-topped-out') {
            // Both players have topped out, display final results
            this.showFinalResults(data);
        } else if (data.reason === 'opponent-topped-out') {
            this.opponent.status = 'topped-out';
        } else if (data.reason === 'opponent-disconnected') {
            this.opponent.status = 'disconnected';
        }
        
        // Player can continue playing even after opponent tops out or disconnects
        // The game only ends when this player tops out
    }

    // Override dropPiece to handle soft drop scoring in multiplayer (Requirement 9.3)
    dropPiece() {
        if (!this.movePiece(0, 1)) {
            this.lockPiece();
        } else {
            // Add soft drop points in multiplayer to preserve game physics (Requirement 9.3)
            this.score += 1;
        }
    }

    // Override score/line updates to broadcast to opponent
    clearLines() {
        const previousScore = this.score;
        const previousLines = this.lines;
        const previousLevel = this.level;
        
        super.clearLines();
        
        // Check if score changed and broadcast update
        if (this.score !== previousScore || this.lines !== previousLines || this.level !== previousLevel) {
            this.broadcastScoreUpdate();
        }
    }

    // Override hard drop to include score broadcasting
    hardDrop() {
        const previousScore = this.score;
        
        super.hardDrop();
        
        // Broadcast score update if score changed from hard drop points
        if (this.score !== previousScore) {
            this.broadcastScoreUpdate();
        }
    }

    broadcastScoreUpdate() {
        const now = Date.now();
        
        // Throttle score updates to prevent spam
        if (now - this.lastScoreUpdate < this.scoreUpdateInterval) {
            return;
        }
        
        this.lastScoreUpdate = now;
        
        try {
            if (this.webSocketClient.isConnected()) {
                this.webSocketClient.sendScoreUpdate(this.score, this.lines, this.level);
            }
        } catch (error) {
            console.error('Failed to send score update:', error);
        }
    }

    // Override game over to notify opponent
    spawnNewPiece() {
        super.spawnNewPiece();
        
        // If game over occurred, notify opponent
        if (this.gameOver) {
            try {
                if (this.webSocketClient.isConnected()) {
                    this.webSocketClient.sendTopOut(this.score);
                }
            } catch (error) {
                console.error('Failed to send top out notification:', error);
            }
        }
    }

    showNotification(message, duration = 3000) {
        this.notification = {
            message: message,
            startTime: Date.now(),
            duration: duration
        };
        
        // Clear any existing timer
        if (this.notificationTimer) {
            clearTimeout(this.notificationTimer);
        }
        
        // Auto-clear notification after duration
        this.notificationTimer = setTimeout(() => {
            this.notification = null;
        }, duration);
    }

    showFinalResults(matchEndData) {
        // Display final match results (Requirement 6.3)
        const winner = matchEndData.winner;
        const myPlayerId = this.webSocketClient.getPlayerId();
        
        let resultMessage = '';
        if (winner === myPlayerId) {
            resultMessage = 'YOU WIN!';
        } else {
            resultMessage = 'YOU LOSE!';
        }
        
        // Check for tie
        if (matchEndData.finalScores) {
            const myScore = matchEndData.finalScores.find(s => s.playerId === myPlayerId);
            const opponentScore = matchEndData.finalScores.find(s => s.playerId !== myPlayerId);
            
            if (myScore && opponentScore && myScore.score === opponentScore.score) {
                resultMessage = 'TIE GAME!';
            }
        }
        
        this.showNotification(`MATCH ENDED - ${resultMessage}`, 5000);
    }

    // Override render to include opponent display
    render() {
        // Render the base game
        super.render();
        
        // Render opponent information
        this.renderOpponentInfo();
        
        // Render notifications
        this.renderNotification();
    }

    renderOpponentInfo() {
        // Opponent info panel position (right side)
        const panelX = 650;
        const panelY = 80;
        
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '12px "Press Start 2P"';
        
        // Opponent header
        this.ctx.fillText('OPPONENT', panelX, panelY);
        
        // Opponent score
        this.ctx.fillText('SCORE', panelX, panelY + 30);
        this.ctx.fillText(this.opponent.score.toString(), panelX, panelY + 50);
        
        // Opponent lines
        this.ctx.fillText('LINES', panelX, panelY + 80);
        this.ctx.fillText(this.opponent.lines.toString(), panelX, panelY + 100);
        
        // Opponent level
        this.ctx.fillText('LEVEL', panelX, panelY + 130);
        this.ctx.fillText(this.opponent.level.toString(), panelX, panelY + 150);
        
        // Opponent status
        this.ctx.fillText('STATUS', panelX, panelY + 180);
        
        // Status with color coding
        let statusText = '';
        let statusColor = '#00FF00';
        
        switch (this.opponent.status) {
            case 'playing':
                statusText = 'PLAYING';
                statusColor = '#00FF00';
                break;
            case 'topped-out':
                statusText = 'TOPPED OUT';
                statusColor = '#FF0000';
                break;
            case 'disconnected':
                statusText = 'DISCONNECTED';
                statusColor = '#FFFF00';
                break;
            default:
                statusText = 'UNKNOWN';
                statusColor = '#888888';
        }
        
        this.ctx.fillStyle = statusColor;
        this.ctx.fillText(statusText, panelX, panelY + 200);
        
        // Connection status indicator
        this.renderConnectionStatus(panelX, panelY + 230);
    }

    renderConnectionStatus(x, y) {
        this.ctx.font = '8px "Press Start 2P"';
        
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
        
        // Render connection indicator with icon (Requirement 7.5)
        this.ctx.fillStyle = statusColor;
        this.ctx.fillText(statusIcon + ' NET: ' + statusText, x, y);
        
        // Add detailed connection monitoring for connected state
        if (connectionState === 'connected') {
            const now = Date.now();
            const heartbeatAge = this.webSocketClient.lastPingReceived ? 
                now - this.webSocketClient.lastPingReceived : 0;
            
            // Heartbeat status indicator
            if (heartbeatAge > 45000) { // More than 45 seconds since last ping
                this.ctx.fillStyle = '#FF0000';
                this.ctx.fillText('✗ HEARTBEAT TIMEOUT', x, y + 12);
            } else if (heartbeatAge > 35000) { // More than 35 seconds since last ping
                this.ctx.fillStyle = '#FFFF00';
                this.ctx.fillText('⚠ HEARTBEAT DELAY', x, y + 12);
            } else {
                this.ctx.fillStyle = '#00FF00';
                const secondsAgo = Math.floor(heartbeatAge / 1000);
                this.ctx.fillText(`♥ ${secondsAgo}s ago`, x, y + 12);
            }
            
            // Connection quality indicator
            this.renderConnectionQuality(x, y + 24);
        } else if (connectionState === 'reconnecting') {
            // Show reconnection attempt info
            this.ctx.fillStyle = '#FF8800';
            this.ctx.fillText('ATTEMPT: ' + (this.webSocketClient.reconnectAttempts + 1) + '/' + this.webSocketClient.maxReconnectAttempts, x, y + 12);
        }
    }

    renderConnectionQuality(x, y) {
        const heartbeatAge = this.webSocketClient.lastPingReceived ? 
            Date.now() - this.webSocketClient.lastPingReceived : 0;
        
        let qualityText = '';
        let qualityColor = '#00FF00';
        
        if (heartbeatAge < 5000) {
            qualityText = 'EXCELLENT';
            qualityColor = '#00FF00';
        } else if (heartbeatAge < 15000) {
            qualityText = 'GOOD';
            qualityColor = '#88FF00';
        } else if (heartbeatAge < 30000) {
            qualityText = 'FAIR';
            qualityColor = '#FFFF00';
        } else if (heartbeatAge < 45000) {
            qualityText = 'POOR';
            qualityColor = '#FF8800';
        } else {
            qualityText = 'CRITICAL';
            qualityColor = '#FF0000';
        }
        
        this.ctx.fillStyle = qualityColor;
        this.ctx.fillText('QUALITY: ' + qualityText, x, y);
    }

    renderNotification() {
        if (!this.notification) return;
        
        const now = Date.now();
        const elapsed = now - this.notification.startTime;
        
        // Don't render if expired
        if (elapsed > this.notification.duration) {
            this.notification = null;
            return;
        }
        
        // Calculate fade effect for last 500ms
        let alpha = 1.0;
        const fadeStart = this.notification.duration - 500;
        if (elapsed > fadeStart) {
            alpha = 1.0 - ((elapsed - fadeStart) / 500);
        }
        
        // Semi-transparent background
        this.ctx.fillStyle = `rgba(0, 0, 0, ${0.7 * alpha})`;
        this.ctx.fillRect(50, 150, this.canvas.width - 100, 80);
        
        // Notification text
        this.ctx.fillStyle = `rgba(255, 255, 0, ${alpha})`;
        this.ctx.font = '14px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(this.notification.message, this.canvas.width / 2, 190);
        this.ctx.textAlign = 'left';
    }

    // Override game over rendering to show multiplayer-specific messages
    renderGameOver() {
        this.ctx.fillStyle = 'rgba(0,0,0,0.8)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.ctx.fillStyle = '#FF0000';
        this.ctx.font = '24px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('GAME OVER', this.canvas.width / 2, this.canvas.height / 2 - 100);
        
        // Show match result
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '16px "Press Start 2P"';
        
        let resultText = '';
        if (this.opponent.status === 'topped-out') {
            if (this.score > this.opponent.score) {
                resultText = 'YOU WIN!';
                this.ctx.fillStyle = '#00FF00';
            } else if (this.score < this.opponent.score) {
                resultText = 'YOU LOSE!';
                this.ctx.fillStyle = '#FF0000';
            } else {
                resultText = 'TIE GAME!';
                this.ctx.fillStyle = '#FFFF00';
            }
        } else if (this.opponent.status === 'disconnected') {
            resultText = 'OPPONENT DISCONNECTED';
            this.ctx.fillStyle = '#FFFF00';
        } else {
            resultText = 'MATCH ENDED';
        }
        
        this.ctx.fillText(resultText, this.canvas.width / 2, this.canvas.height / 2 - 50);
        
        // Show scores
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '12px "Press Start 2P"';
        this.ctx.fillText('YOUR SCORE: ' + this.score, this.canvas.width / 2, this.canvas.height / 2);
        this.ctx.fillText('OPPONENT SCORE: ' + this.opponent.score, this.canvas.width / 2, this.canvas.height / 2 + 20);
        
        this.ctx.fillText('PRESS ESC TO RETURN TO MENU', this.canvas.width / 2, this.canvas.height / 2 + 60);
        
        this.ctx.textAlign = 'left';
    }

    // Clean up network handlers when game is destroyed
    destroy() {
        if (this.webSocketClient) {
            this.webSocketClient.off('opponentUpdate', this.handleOpponentUpdate);
            this.webSocketClient.off('matchEnd', this.handleMatchEnd);
            this.webSocketClient.off('playerToppedOut', this.handlePlayerToppedOut);
            this.webSocketClient.off('playerDisconnected', this.handlePlayerDisconnected);
            this.webSocketClient.off('graceExpired', this.handleGraceExpired);
            this.webSocketClient.off('connectionStateChanged');
            this.webSocketClient.off('connectionIssue');
            this.webSocketClient.off('reconnected');
            this.webSocketClient.off('reconnectionFailed');
        }
        
        // Clear notification timer
        if (this.notificationTimer) {
            clearTimeout(this.notificationTimer);
            this.notificationTimer = null;
        }
    }

    // Override reset to maintain multiplayer state
    reset() {
        super.reset();
        
        // Reset opponent state but keep connection
        this.opponent = {
            score: 0,
            lines: 0,
            level: 1,
            status: 'playing'
        };
    }
}