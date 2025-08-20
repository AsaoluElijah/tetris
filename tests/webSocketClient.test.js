import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock WebSocket for testing
class MockWebSocket {
    constructor(url) {
        this.url = url;
        this.readyState = MockWebSocket.CONNECTING;
        this.onopen = null;
        this.onmessage = null;
        this.onclose = null;
        this.onerror = null;
        
        // Simulate connection after a short delay
        setTimeout(() => {
            this.readyState = MockWebSocket.OPEN;
            if (this.onopen) this.onopen();
        }, 10);
    }
    
    send(data) {
        if (this.readyState !== MockWebSocket.OPEN) {
            throw new Error('WebSocket is not open');
        }
        // Store sent messages for testing
        this.lastSentMessage = data;
    }
    
    close(code, reason) {
        this.readyState = MockWebSocket.CLOSED;
        if (this.onclose) {
            this.onclose({ code: code || 1000, reason: reason || '' });
        }
    }
    
    // Simulate receiving a message
    simulateMessage(data) {
        if (this.onmessage) {
            this.onmessage({ data: typeof data === 'string' ? data : JSON.stringify(data) });
        }
    }
    
    // Simulate an error
    simulateError(error) {
        if (this.onerror) {
            this.onerror(error);
        }
    }
}

MockWebSocket.CONNECTING = 0;
MockWebSocket.OPEN = 1;
MockWebSocket.CLOSING = 2;
MockWebSocket.CLOSED = 3;

// Replace global WebSocket with mock
global.WebSocket = MockWebSocket;

// Inline the WebSocketClient class for testing since it's browser-focused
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
        this.clientMessageTypes = ['join', 'ready', 'scoreUpdate', 'topOut', 'pong'];
        this.serverMessageTypes = ['roomJoined', 'gameStart', 'opponentUpdate', 'matchEnd', 'ping', 'error'];
    }

    generatePlayerId() {
        return 'player-' + Math.random().toString(36).substr(2, 9) + '-' + Date.now().toString(36);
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
                        reject(new Error('Connection timeout'));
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
                    this.emit('error', error);
                    reject(error);
                };
                
            } catch (error) {
                this.connectionState = 'disconnected';
                this.emit('connectionStateChanged', 'disconnected');
                reject(error);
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

            // Handle heartbeat messages
            if (message.type === 'ping') {
                this.sendPong(message.timestamp);
                return;
            }

            // Emit the message to listeners
            this.emit('message', message);
            this.emit(message.type, message);
            
        } catch (error) {
            console.error('Error parsing message:', error);
            this.emit('error', new Error('Invalid message format'));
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
                return message.seed !== undefined && message.countdown !== undefined;
            case 'opponentUpdate':
                return message.score !== undefined && !!message.status;
            case 'matchEnd':
                return !!message.reason;
            case 'ping':
                return message.timestamp !== undefined;
            case 'error':
                return !!message.message;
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
            case 'join':
                return !!(message.roomCode && message.playerId);
            case 'ready':
                return !!message.playerId;
            case 'scoreUpdate':
                return message.score !== undefined;
            case 'topOut':
                return message.finalScore !== undefined;
            case 'pong':
                return message.timestamp !== undefined;
            default:
                return true;
        }
    }

    send(message) {
        if (this.connectionState !== 'connected' || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
            throw new Error('WebSocket is not connected');
        }

        if (!this.validateClientMessage(message)) {
            throw new Error('Invalid message format');
        }

        try {
            const serialized = JSON.stringify(message);
            this.ws.send(serialized);
        } catch (error) {
            console.error('Error sending message:', error);
            throw error;
        }
    }

    // Convenience methods for common messages
    joinRoom(roomCode) {
        return this.send({
            type: 'join',
            roomCode: roomCode.toUpperCase(),
            playerId: this.playerId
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

    // Heartbeat system
    startHeartbeat() {
        this.stopHeartbeat();
        
        this.heartbeatInterval = setInterval(() => {
            if (this.connectionState === 'connected' && this.ws && this.ws.readyState === WebSocket.OPEN) {
                // The server sends ping, we respond with pong
                // This interval is just for monitoring - actual heartbeat is server-initiated
            }
        }, 30000); // 30 seconds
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
            this.emit('reconnectionFailed');
            return;
        }

        const delay = this.reconnectDelays[this.reconnectAttempts] || this.reconnectDelays[this.reconnectDelays.length - 1];
        
        this.connectionState = 'reconnecting';
        this.emit('connectionStateChanged', 'reconnecting');
        
        this.reconnectTimeout = setTimeout(() => {
            this.reconnectAttempts++;
            
            this.connect()
                .then(() => {
                    this.clearGraceTimeout();
                    this.emit('reconnected');
                })
                .catch((error) => {
                    console.error(`Reconnection attempt ${this.reconnectAttempts} failed:`, error);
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

describe('WebSocketClient', () => {
    let client;
    
    beforeEach(() => {
        client = new WebSocketClient('ws://localhost:8080');
    });
    
    afterEach(() => {
        if (client) {
            client.destroy();
        }
    });

    it('should generate unique player ID', () => {
        const client1 = new WebSocketClient();
        const client2 = new WebSocketClient();
        
        expect(client1.getPlayerId()).toBeDefined();
        expect(client2.getPlayerId()).toBeDefined();
        expect(client1.getPlayerId()).not.toBe(client2.getPlayerId());
        expect(client1.getPlayerId()).toMatch(/^player-/);
    });

    it('should connect successfully', async () => {
        const connectionStateChanges = [];
        client.on('connectionStateChanged', (state) => {
            connectionStateChanges.push(state);
        });

        await client.connect();
        
        expect(client.isConnected()).toBe(true);
        expect(client.getConnectionState()).toBe('connected');
        expect(connectionStateChanges).toEqual(['connecting', 'connected']);
    });

    it('should handle message validation', () => {
        // Valid server messages
        expect(client.validateServerMessage({
            type: 'roomJoined',
            roomCode: 'ABC123',
            playerId: 'test-player'
        })).toBe(true);
        
        expect(client.validateServerMessage({
            type: 'ping',
            timestamp: Date.now()
        })).toBe(true);

        // Invalid server messages
        expect(client.validateServerMessage(null)).toBe(false);
        expect(client.validateServerMessage({ type: 'invalid' })).toBe(false);
        expect(client.validateServerMessage({ type: 'roomJoined' })).toBe(false); // missing required fields

        // Valid client messages
        expect(client.validateClientMessage({
            type: 'join',
            roomCode: 'ABC123',
            playerId: 'test-player'
        })).toBe(true);
        
        expect(client.validateClientMessage({
            type: 'pong',
            timestamp: Date.now()
        })).toBe(true);

        // Invalid client messages
        expect(client.validateClientMessage(null)).toBe(false);
        expect(client.validateClientMessage({ type: 'invalid' })).toBe(false);
        expect(client.validateClientMessage({ type: 'join' })).toBe(false); // missing required fields
    });

    it('should send and receive messages', async () => {
        await client.connect();
        
        const receivedMessages = [];
        client.on('message', (message) => {
            receivedMessages.push(message);
        });

        // Test sending a message
        client.joinRoom('TEST123');
        expect(client.ws.lastSentMessage).toBe(JSON.stringify({
            type: 'join',
            roomCode: 'TEST123',
            playerId: client.getPlayerId()
        }));

        // Test receiving a message
        const testMessage = {
            type: 'roomJoined',
            roomCode: 'TEST123',
            playerId: client.getPlayerId()
        };
        
        client.ws.simulateMessage(testMessage);
        expect(receivedMessages).toHaveLength(1);
        expect(receivedMessages[0]).toEqual(testMessage);
    });

    it('should handle ping/pong heartbeat', async () => {
        await client.connect();
        
        // Simulate receiving a ping
        const pingMessage = {
            type: 'ping',
            timestamp: Date.now()
        };
        
        client.ws.simulateMessage(pingMessage);
        
        // Should respond with pong
        const sentMessage = JSON.parse(client.ws.lastSentMessage);
        expect(sentMessage.type).toBe('pong');
        expect(sentMessage.timestamp).toBe(pingMessage.timestamp);
    });

    it('should provide convenience methods for common messages', async () => {
        await client.connect();
        
        // Test joinRoom
        client.joinRoom('test123');
        let sent = JSON.parse(client.ws.lastSentMessage);
        expect(sent.type).toBe('join');
        expect(sent.roomCode).toBe('TEST123'); // Should be uppercase
        
        // Test setReady
        client.setReady();
        sent = JSON.parse(client.ws.lastSentMessage);
        expect(sent.type).toBe('ready');
        expect(sent.playerId).toBe(client.getPlayerId());
        
        // Test sendScoreUpdate
        client.sendScoreUpdate(1000, 10, 2);
        sent = JSON.parse(client.ws.lastSentMessage);
        expect(sent.type).toBe('scoreUpdate');
        expect(sent.score).toBe(1000);
        expect(sent.lines).toBe(10);
        expect(sent.level).toBe(2);
        
        // Test sendTopOut
        client.sendTopOut(2500);
        sent = JSON.parse(client.ws.lastSentMessage);
        expect(sent.type).toBe('topOut');
        expect(sent.finalScore).toBe(2500);
    });

    it('should handle disconnection and reconnection', async () => {
        await client.connect();
        expect(client.isConnected()).toBe(true);
        
        const stateChanges = [];
        client.on('connectionStateChanged', (state) => {
            stateChanges.push(state);
        });
        
        // Simulate unexpected disconnection
        client.ws.close(1006, 'Connection lost');
        
        // Wait a bit for the disconnection handler to run
        await new Promise(resolve => setTimeout(resolve, 50));
        
        expect(stateChanges).toContain('disconnected');
        // The client may be in 'reconnecting' state due to automatic reconnection
        expect(['disconnected', 'reconnecting']).toContain(client.getConnectionState());
    });

    it('should reject invalid messages', async () => {
        await client.connect();
        
        expect(() => {
            client.send({ type: 'invalid' });
        }).toThrow('Invalid message format');
        
        expect(() => {
            client.send({ type: 'join' }); // missing required fields
        }).toThrow('Invalid message format');
    });

    it('should handle connection errors gracefully', async () => {
        const errorClient = new WebSocketClient('ws://invalid-url');
        
        // Mock connection failure
        setTimeout(() => {
            if (errorClient.ws) {
                errorClient.ws.simulateError(new Error('Connection failed'));
            }
        }, 5);
        
        await expect(errorClient.connect()).rejects.toThrow();
    });

    it('should clean up resources on destroy', async () => {
        await client.connect();
        expect(client.isConnected()).toBe(true);
        
        client.destroy();
        
        expect(client.getConnectionState()).toBe('disconnected');
        expect(client.eventHandlers).toEqual({});
    });
});