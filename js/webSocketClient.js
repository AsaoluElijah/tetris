class WebSocketClient {
    constructor(url = 'ws://localhost:8080') {
        this.url = url;
        this.ws = null;
        this.playerId = this.generatePlayerId();
        this.connectionState = 'disconnected'; // 'connecting', 'connected', 'disconnected', 'reconnecting'
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 3;
        this.reconnectDelays = [2000, 5000, 10000]; // 2s, 5s, 10s
        this.heartbeatInterval = null;
        this.heartbeatTimeout = null;
        this.reconnectTimeout = null;
        this.graceTimeout = null;
        this.eventHandlers = {};

        // Message validation schemas
        this.clientMessageTypes = ['ready', 'scoreUpdate', 'topOut', 'pong', 'createRoom', 'joinRoom'];
        this.serverMessageTypes = ['roomJoined', 'gameStart', 'opponentUpdate', 'matchEnd', 'ping', 'pong', 'error', 'playerJoined', 'playerReady', 'countdownStart', 'countdownUpdate', 'playerToppedOut', 'playerDisconnected', 'roomCleanup', 'roomClosed', 'playerLeft', 'graceExpired', 'connected', 'roomCreated'];
    }

    generatePlayerId() {
        return 'player-' + Math.random().toString(36).substring(2, 11) + '-' + Date.now().toString(36);
    }

    // Event handling methods
    on(event, handler) {
        if (!this.eventHandlers[event]) {
            this.eventHandlers[event] = [];
        }
        this.eventHandlers[event].push(handler);
    }

    off(event, handler) {
        if (this.eventHandlers[event]) {
            const index = this.eventHandlers[event].indexOf(handler);
            if (index > -1) {
                this.eventHandlers[event].splice(index, 1);
            }
        }
    }

    emit(event, data) {
        if (this.eventHandlers[event]) {
            this.eventHandlers[event].forEach(handler => {
                try {
                    handler(data);
                } catch (error) {
                    console.error('Error in event handler:', error);
                }
            });
        }
    }

    // Connection lifecycle methods
    connect() {
        if (this.connectionState === 'connecting' || this.connectionState === 'connected') {
            return Promise.resolve();
        }

        return new Promise((resolve, reject) => {
            try {
                this.connectionState = 'connecting';
                this.emit('connectionStateChanged', 'connecting');

                this.ws = new WebSocket(this.url);

                const connectTimeout = setTimeout(() => {
                    if (this.ws.readyState !== WebSocket.OPEN) {
                        this.ws.close();
                        const timeoutError = new Error('Connection timeout - server may be unavailable');
                        timeoutError.code = 'CONNECTION_TIMEOUT';
                        reject(timeoutError);
                    }
                }, 10000); // 10 second timeout

                this.ws.onopen = () => {
                    clearTimeout(connectTimeout);
                    this.connectionState = 'connected';
                    this.reconnectAttempts = 0;
                    this.emit('connectionStateChanged', 'connected');
                    this.startHeartbeat();
                    resolve();
                };

                this.ws.onmessage = (event) => {
                    this.handleMessage(event.data);
                };

                this.ws.onclose = (event) => {
                    clearTimeout(connectTimeout);
                    this.handleDisconnection(event);
                };

                this.ws.onerror = (error) => {
                    clearTimeout(connectTimeout);
                    console.error('WebSocket error:', error);

                    // Create user-friendly error messages (Requirement 7.5)
                    let userError = new Error('Failed to connect to multiplayer server');
                    userError.code = 'CONNECTION_FAILED';

                    // Check for common error scenarios
                    if (error.type === 'error' && this.ws.readyState === WebSocket.CLOSED) {
                        userError.message = 'Multiplayer server is not available';
                        userError.code = 'SERVER_UNAVAILABLE';
                    }

                    this.emit('error', userError);
                    reject(userError);
                };

            } catch (error) {
                this.connectionState = 'disconnected';
                this.emit('connectionStateChanged', 'disconnected');

                // Wrap generic errors with user-friendly messages
                const userError = new Error('Failed to initialize connection to multiplayer server');
                userError.code = 'INITIALIZATION_FAILED';
                userError.originalError = error;

                reject(userError);
            }
        });
    }

    disconnect() {
        this.stopHeartbeat();
        this.clearReconnectTimeout();
        this.clearGraceTimeout();

        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.close(1000, 'Client disconnect');
        }

        this.connectionState = 'disconnected';
        this.emit('connectionStateChanged', 'disconnected');
    }

    // Message handling
    handleMessage(data) {
        try {
            const message = JSON.parse(data);

            if (!this.validateServerMessage(message)) {
                console.warn('Invalid message received:', message);
                return;
            }

            // Handle heartbeat messages (Requirement 7.1)
            if (message.type === 'ping') {
                this.lastPingReceived = Date.now();
                this.sendPong(message.timestamp);
                return;
            }

            // Handle error messages with user-friendly formatting (Requirement 2.4, 7.5)
            if (message.type === 'error') {
                const userError = new Error(message.message || 'Unknown server error');
                userError.code = message.code || 'SERVER_ERROR';
                userError.serverMessage = message.message;
                this.emit('error', userError);
                return;
            }

            // Emit the message to listeners
            this.emit('message', message);
            this.emit(message.type, message);

        } catch (error) {
            console.error('Error parsing message:', error);
            const parseError = new Error('Received invalid message from server');
            parseError.code = 'MESSAGE_PARSE_ERROR';
            parseError.originalError = error;
            this.emit('error', parseError);
        }
    }

    validateServerMessage(message) {
        if (!message || typeof message !== 'object') {
            return false;
        }

        if (!message.type || !this.serverMessageTypes.includes(message.type)) {
            return false;
        }

        // Basic validation for required fields based on message type
        switch (message.type) {
            case 'roomJoined':
                return !!(message.roomCode && message.playerId);
            case 'gameStart':
                return message.seed !== undefined;
            case 'countdownStart':
                return message.seed !== undefined && message.countdown !== undefined;
            case 'countdownUpdate':
                return message.countdown !== undefined;
            case 'opponentUpdate':
                return message.score !== undefined && !!message.status;
            case 'matchEnd':
                return !!message.reason;
            case 'ping':
                return message.timestamp !== undefined;
            case 'error':
                return !!message.message;
            case 'playerJoined':
                return !!message.playerId;
            case 'playerReady':
                return !!message.playerId;
            case 'graceExpired':
                return !!message.playerId;
            case 'connected':
                return !!message.playerId;
            default:
                return true;
        }
    }

    validateClientMessage(message) {
        if (!message || typeof message !== 'object') {
            return false;
        }

        if (!message.type || !this.clientMessageTypes.includes(message.type)) {
            return false;
        }

        // Basic validation for required fields based on message type
        switch (message.type) {
            case 'joinRoom':
                return !!message.roomCode;
            case 'ready':
                return true; // No additional validation needed
            case 'scoreUpdate':
                return message.score !== undefined;
            case 'topOut':
                return message.finalScore !== undefined;
            case 'pong':
                return message.timestamp !== undefined;
            case 'createRoom':
                return true; // No additional validation needed
            default:
                return true;
        }
    }

    send(message) {
        if (this.connectionState !== 'connected' || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
            const error = new Error('Cannot send message - not connected to multiplayer server');
            error.code = 'NOT_CONNECTED';
            throw error;
        }

        if (!this.validateClientMessage(message)) {
            const error = new Error('Invalid message format');
            error.code = 'INVALID_MESSAGE';
            throw error;
        }

        try {
            const serialized = JSON.stringify(message);
            this.ws.send(serialized);
        } catch (error) {
            console.error('Error sending message:', error);
            const sendError = new Error('Failed to send message to server');
            sendError.code = 'SEND_FAILED';
            sendError.originalError = error;
            throw sendError;
        }
    }

    // Convenience methods for common messages
    joinRoom(roomCode) {
        return this.send({
            type: 'joinRoom',
            roomCode: roomCode.toUpperCase(),
            playerId: this.playerId
        });
    }

    createRoom() {
        return this.send({
            type: 'createRoom'
        });
    }

    setReady() {
        return this.send({
            type: 'ready',
            playerId: this.playerId
        });
    }

    sendScoreUpdate(score, lines, level) {
        return this.send({
            type: 'scoreUpdate',
            score: score,
            lines: lines,
            level: level
        });
    }

    sendTopOut(finalScore) {
        return this.send({
            type: 'topOut',
            finalScore: finalScore
        });
    }

    sendPong(timestamp) {
        return this.send({
            type: 'pong',
            timestamp: timestamp
        });
    }

    // Heartbeat system (Requirement 7.1)
    startHeartbeat() {
        this.stopHeartbeat();

        // Monitor for missed heartbeats - if we don't receive a ping for 45 seconds, consider connection dead
        this.heartbeatInterval = setInterval(() => {
            if (this.connectionState === 'connected' && this.ws && this.ws.readyState === WebSocket.OPEN) {
                // Check if we've received a ping recently
                const now = Date.now();
                if (this.lastPingReceived && (now - this.lastPingReceived) > 45000) {
                    console.warn('No heartbeat received for 45 seconds, connection may be dead');
                    this.emit('connectionIssue', 'Heartbeat timeout');

                    // Trigger reconnection attempt after heartbeat timeout
                    this.handleDisconnection({ code: 1006, reason: 'Heartbeat timeout' });
                }
            }
        }, 30000); // Check every 30 seconds

        // Initialize last ping received time
        this.lastPingReceived = Date.now();
    }

    stopHeartbeat() {
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
        }

        if (this.heartbeatTimeout) {
            clearTimeout(this.heartbeatTimeout);
            this.heartbeatTimeout = null;
        }
    }

    // Reconnection logic
    handleDisconnection(event) {
        this.stopHeartbeat();

        const wasConnected = this.connectionState === 'connected';
        this.connectionState = 'disconnected';
        this.emit('connectionStateChanged', 'disconnected');

        // Only attempt reconnection if we were previously connected and it wasn't a clean close
        if (wasConnected && event.code !== 1000) {
            this.startGracePeriod();
            this.attemptReconnection();
        }
    }

    startGracePeriod() {
        this.clearGraceTimeout();

        // 30-second grace period for reconnection
        this.graceTimeout = setTimeout(() => {
            if (this.connectionState !== 'connected') {
                this.emit('graceExpired');
            }
        }, 30000);
    }

    clearGraceTimeout() {
        if (this.graceTimeout) {
            clearTimeout(this.graceTimeout);
            this.graceTimeout = null;
        }
    }

    attemptReconnection() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            this.connectionState = 'disconnected';
            this.emit('connectionStateChanged', 'disconnected');
            this.emit('reconnectionFailed');
            return;
        }

        const delay = this.reconnectDelays[this.reconnectAttempts] || this.reconnectDelays[this.reconnectDelays.length - 1];

        this.connectionState = 'reconnecting';
        this.emit('connectionStateChanged', 'reconnecting');

        // Emit reconnection attempt info for user feedback (Requirement 7.5)
        this.emit('reconnectionAttempt', {
            attempt: this.reconnectAttempts + 1,
            maxAttempts: this.maxReconnectAttempts,
            delay: delay
        });

        this.reconnectTimeout = setTimeout(() => {
            this.reconnectAttempts++;

            this.connect()
                .then(() => {
                    this.clearGraceTimeout();
                    this.emit('reconnected');
                })
                .catch((error) => {
                    console.error(`Reconnection attempt ${this.reconnectAttempts} failed:`, error);

                    // Emit specific reconnection failure info
                    this.emit('reconnectionAttemptFailed', {
                        attempt: this.reconnectAttempts,
                        error: error.message,
                        willRetry: this.reconnectAttempts < this.maxReconnectAttempts
                    });

                    this.attemptReconnection();
                });
        }, delay);
    }

    clearReconnectTimeout() {
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }
    }

    // Manual retry method for user-initiated reconnection attempts
    retryConnection() {
        // Reset reconnection attempts to allow manual retry
        this.reconnectAttempts = 0;
        this.clearReconnectTimeout();
        this.clearGraceTimeout();

        // Disconnect existing connection if any
        if (this.ws) {
            this.ws.close();
        }

        // Attempt fresh connection
        return this.connect();
    }

    // Utility methods
    isConnected() {
        return this.connectionState === 'connected' && this.ws && this.ws.readyState === WebSocket.OPEN;
    }

    getConnectionState() {
        return this.connectionState;
    }

    getPlayerId() {
        return this.playerId;
    }

    // Cleanup
    destroy() {
        this.disconnect();
        this.eventHandlers = {};
    }
}