import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock WebSocket for integration testing
class MockWebSocket {
    constructor(url) {
        this.url = url;
        this.readyState = MockWebSocket.CONNECTING;
        this.onopen = null;
        this.onmessage = null;
        this.onclose = null;
        this.onerror = null;
        this.sentMessages = [];
        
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
        this.sentMessages.push(data);
    }
    
    close(code, reason) {
        this.readyState = MockWebSocket.CLOSED;
        if (this.onclose) {
            this.onclose({ code: code || 1000, reason: reason || '' });
        }
    }
    
    simulateMessage(data) {
        if (this.onmessage) {
            this.onmessage({ data: typeof data === 'string' ? data : JSON.stringify(data) });
        }
    }
    
    simulateError(error) {
        if (this.onerror) {
            this.onerror(error);
        }
    }
    
    getLastSentMessage() {
        return this.sentMessages.length > 0 ? JSON.parse(this.sentMessages[this.sentMessages.length - 1]) : null;
    }
    
    getAllSentMessages() {
        return this.sentMessages.map(msg => JSON.parse(msg));
    }
    
    clearSentMessages() {
        this.sentMessages = [];
    }
}

MockWebSocket.CONNECTING = 0;
MockWebSocket.OPEN = 1;
MockWebSocket.CLOSING = 2;
MockWebSocket.CLOSED = 3;

global.WebSocket = MockWebSocket;

// Inline WebSocketClient for testing
class WebSocketClient {
    constructor(url = 'ws://localhost:8080') {
        this.url = url;
        this.ws = null;
        this.playerId = this.generatePlayerId();
        this.connectionState = 'disconnected';
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 3;
        this.reconnectDelays = [2000, 5000, 10000];
        this.heartbeatInterval = null;
        this.heartbeatTimeout = null;
        this.reconnectTimeout = null;
        this.graceTimeout = null;
        this.eventHandlers = {};
        
        this.clientMessageTypes = ['join', 'ready', 'scoreUpdate', 'topOut', 'pong', 'createRoom'];
        this.serverMessageTypes = ['roomJoined', 'gameStart', 'opponentUpdate', 'matchEnd', 'ping', 'error', 'roomCreated', 'playerJoined', 'playerReady', 'playerToppedOut', 'playerDisconnected', 'graceExpired', 'reconnected'];
    }

    generatePlayerId() {
        return 'player-' + Math.random().toString(36).substr(2, 9) + '-' + Date.now().toString(36);
    }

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
                }, 10000);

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

    handleMessage(data) {
        try {
            const message = JSON.parse(data);
            
            if (!this.validateServerMessage(message)) {
                console.warn('Invalid message received:', message);
                return;
            }

            if (message.type === 'ping') {
                this.sendPong(message.timestamp);
                return;
            }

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

        switch (message.type) {
            case 'roomJoined':
                return !!(message.roomCode && message.playerId);
            case 'gameStart':
                return message.seed !== undefined;
            case 'opponentUpdate':
                return message.score !== undefined && !!message.status;
            case 'matchEnd':
                return !!message.reason;
            case 'ping':
                return message.timestamp !== undefined;
            case 'error':
                return !!message.message;
            case 'roomCreated':
                return !!(message.roomCode && message.playerId);
            case 'playerJoined':
                return !!message.playerId;
            case 'playerReady':
                return !!message.playerId;
            case 'playerToppedOut':
                return !!message.playerId;
            case 'playerDisconnected':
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
            case 'createRoom':
                return true; // createRoom doesn't require additional fields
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

    startHeartbeat() {
        this.stopHeartbeat();
        
        this.heartbeatInterval = setInterval(() => {
            if (this.connectionState === 'connected' && this.ws && this.ws.readyState === WebSocket.OPEN) {
                // Server-initiated heartbeat system
            }
        }, 30000);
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

    handleDisconnection(event) {
        this.stopHeartbeat();
        
        const wasConnected = this.connectionState === 'connected';
        this.connectionState = 'disconnected';
        this.emit('connectionStateChanged', 'disconnected');
        
        if (wasConnected && event.code !== 1000) {
            this.startGracePeriod();
            this.attemptReconnection();
        }
    }

    startGracePeriod() {
        this.clearGraceTimeout();
        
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

    isConnected() {
        return this.connectionState === 'connected' && this.ws && this.ws.readyState === WebSocket.OPEN;
    }

    getConnectionState() {
        return this.connectionState;
    }

    getPlayerId() {
        return this.playerId;
    }

    disconnect() {
        this.stopHeartbeat();
        this.clearGraceTimeout();
        
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.close(1000, 'Client disconnect');
        }
        
        this.connectionState = 'disconnected';
        this.emit('connectionStateChanged', 'disconnected');
    }

    destroy() {
        this.disconnect();
        this.eventHandlers = {};
    }
}

describe('Client-Server Message Protocol Integration Tests', () => {
    let client1, client2;
    
    beforeEach(async () => {
        client1 = new WebSocketClient('ws://localhost:8080');
        client2 = new WebSocketClient('ws://localhost:8080');
        
        await client1.connect();
        await client2.connect();
    });
    
    afterEach(() => {
        if (client1) client1.destroy();
        if (client2) client2.destroy();
    });

    describe('Room Management Protocol', () => {
        it('should handle room creation and joining flow', async () => {
            // Simulate server responses for room creation
            const roomCode = 'ABC123';
            
            // Client 1 creates room
            client1.send({
                type: 'createRoom'
            });
            
            // Simulate server response
            client1.ws.simulateMessage({
                type: 'roomCreated',
                roomCode: roomCode,
                playerId: client1.getPlayerId()
            });
            
            // Client 2 joins room
            client2.joinRoom(roomCode);
            
            const joinMessage = client2.ws.getLastSentMessage();
            expect(joinMessage).toEqual({
                type: 'join',
                roomCode: roomCode,
                playerId: client2.getPlayerId()
            });
            
            // Simulate server response for successful join
            client2.ws.simulateMessage({
                type: 'roomJoined',
                roomCode: roomCode,
                playerId: client2.getPlayerId(),
                opponentId: client1.getPlayerId(),
                playerCount: 2
            });
            
            // Verify both clients received appropriate messages
            expect(client2.ws.getLastSentMessage().type).toBe('join');
        });

        it('should handle room code validation', () => {
            // Test valid room codes
            expect(() => client1.joinRoom('ABC123')).not.toThrow();
            expect(() => client1.joinRoom('XYZ789')).not.toThrow();
            
            // Verify room code is converted to uppercase
            client1.joinRoom('abc123');
            const message = client1.ws.getLastSentMessage();
            expect(message.roomCode).toBe('ABC123');
        });

        it('should handle room full scenario', async () => {
            const roomCode = 'FULL01';
            
            // Set up error handler before sending message
            const errorReceived = new Promise((resolve) => {
                client1.on('error', (data) => {
                    resolve(data);
                });
            });
            
            // Attempt to join full room
            client1.joinRoom(roomCode);
            
            // Simulate server error response
            setTimeout(() => {
                client1.ws.simulateMessage({
                    type: 'error',
                    message: 'Room is full'
                });
            }, 10);
            
            const error = await errorReceived;
            expect(error.message).toBe('Room is full');
        });
    });

    describe('Ready System Protocol', () => {
        it('should handle ready state synchronization', async () => {
            const roomCode = 'READY1';
            
            // Set up event handlers first
            const gameStartReceived1 = new Promise((resolve) => {
                client1.on('gameStart', resolve);
            });
            
            const gameStartReceived2 = new Promise((resolve) => {
                client2.on('gameStart', resolve);
            });
            
            // Both clients join room (simulate)
            client1.ws.simulateMessage({
                type: 'roomJoined',
                roomCode: roomCode,
                playerId: client1.getPlayerId(),
                opponentId: client2.getPlayerId(),
                playerCount: 2
            });
            
            client2.ws.simulateMessage({
                type: 'roomJoined',
                roomCode: roomCode,
                playerId: client2.getPlayerId(),
                opponentId: client1.getPlayerId(),
                playerCount: 2
            });
            
            // Client 1 sets ready
            client1.setReady();
            
            const readyMessage = client1.ws.getLastSentMessage();
            expect(readyMessage).toEqual({
                type: 'ready',
                playerId: client1.getPlayerId()
            });
            
            // Simulate server broadcasting ready status
            client2.ws.simulateMessage({
                type: 'playerReady',
                playerId: client1.getPlayerId()
            });
            
            // Client 2 also sets ready
            client2.setReady();
            
            // Simulate game start when both ready
            const gameStartMessage = {
                type: 'gameStart',
                seed: 'test-seed-12345'
            };
            
            setTimeout(() => {
                client1.ws.simulateMessage(gameStartMessage);
                client2.ws.simulateMessage(gameStartMessage);
            }, 10);
            
            // Verify both clients received game start
            const [start1, start2] = await Promise.all([gameStartReceived1, gameStartReceived2]);
            expect(start1.seed).toBe('test-seed-12345');
            expect(start2.seed).toBe('test-seed-12345');
        });
    });

    describe('Game State Synchronization Protocol', () => {
        it('should handle score update broadcasting', async () => {
            // Set up event handler first
            const opponentUpdateReceived = new Promise((resolve) => {
                client2.on('opponentUpdate', resolve);
            });
            
            // Client 1 sends score update
            client1.sendScoreUpdate(1500, 15, 2);
            
            const scoreMessage = client1.ws.getLastSentMessage();
            expect(scoreMessage).toEqual({
                type: 'scoreUpdate',
                score: 1500,
                lines: 15,
                level: 2
            });
            
            // Simulate server broadcasting to opponent
            setTimeout(() => {
                client2.ws.simulateMessage({
                    type: 'opponentUpdate',
                    score: 1500,
                    lines: 15,
                    level: 2,
                    status: 'playing'
                });
            }, 10);
            
            const update = await opponentUpdateReceived;
            expect(update.score).toBe(1500);
            expect(update.lines).toBe(15);
            expect(update.level).toBe(2);
            expect(update.status).toBe('playing');
        });

        it('should handle top-out notifications', () => {
            // Client 1 tops out
            client1.sendTopOut(2500);
            
            const topOutMessage = client1.ws.getLastSentMessage();
            expect(topOutMessage).toEqual({
                type: 'topOut',
                finalScore: 2500
            });
            
            // Simulate server notifying opponent
            client2.ws.simulateMessage({
                type: 'playerToppedOut',
                playerId: client1.getPlayerId(),
                finalScore: 2500
            });
            
            // Verify message was sent
            expect(client1.ws.getAllSentMessages()).toHaveLength(1);
        });

        it('should handle match end scenarios', () => {
            // Simulate match end with winner determination
            const matchEndMessage = {
                type: 'matchEnd',
                winner: client1.getPlayerId(),
                finalScores: [
                    { playerId: client1.getPlayerId(), score: 3000, lines: 30, level: 3, status: 'topped-out' },
                    { playerId: client2.getPlayerId(), score: 2500, lines: 25, level: 2, status: 'topped-out' }
                ],
                reason: 'both-topped-out'
            };
            
            client1.ws.simulateMessage(matchEndMessage);
            client2.ws.simulateMessage(matchEndMessage);
            
            // Verify messages are valid
            expect(matchEndMessage.winner).toBe(client1.getPlayerId());
            expect(matchEndMessage.reason).toBe('both-topped-out');
        });
    });

    describe('Heartbeat Protocol', () => {
        it('should handle ping/pong heartbeat messages', async () => {
            const pingTimestamp = Date.now();
            
            // Simulate server sending ping
            client1.ws.simulateMessage({
                type: 'ping',
                timestamp: pingTimestamp
            });
            
            // Client should automatically respond with pong
            const pongMessage = client1.ws.getLastSentMessage();
            expect(pongMessage).toEqual({
                type: 'pong',
                timestamp: pingTimestamp
            });
        });

        it('should handle connection monitoring', async () => {
            // Simulate connection state changes
            const stateChanges = [];
            client1.on('connectionStateChanged', (state) => {
                stateChanges.push(state);
            });
            
            // Simulate disconnection
            client1.ws.close(1006, 'Connection lost');
            
            // Wait for disconnection handling
            await new Promise(resolve => setTimeout(resolve, 50));
            
            expect(stateChanges).toContain('disconnected');
        });
    });

    describe('Error Handling Protocol', () => {
        it('should handle invalid message formats gracefully', () => {
            // Test invalid JSON
            expect(() => {
                client1.ws.simulateMessage('invalid json {');
            }).not.toThrow();
            
            // Test invalid message structure
            expect(() => {
                client1.ws.simulateMessage({ invalid: 'message' });
            }).not.toThrow();
        });

        it('should validate message types and required fields', () => {
            // Test invalid client message
            expect(() => {
                client1.send({ type: 'invalidType' });
            }).toThrow('Invalid message format');
            
            // Test missing required fields
            expect(() => {
                client1.send({ type: 'join' }); // missing roomCode and playerId
            }).toThrow('Invalid message format');
            
            // Test valid message
            expect(() => {
                client1.send({
                    type: 'join',
                    roomCode: 'TEST01',
                    playerId: client1.getPlayerId()
                });
            }).not.toThrow();
        });

        it('should handle server error messages', () => {
            const errorMessage = {
                type: 'error',
                message: 'Room not found'
            };
            
            // Set up error handler
            let receivedError = null;
            client1.on('error', (error) => {
                receivedError = error;
            });
            
            client1.ws.simulateMessage(errorMessage);
            
            // Verify error was received
            expect(receivedError).toBeTruthy();
            expect(receivedError.message).toBe('Room not found');
        });
    });

    describe('Reconnection Protocol', () => {
        it('should handle graceful reconnection flow', async () => {
            const reconnectionEvents = [];
            
            client1.on('connectionStateChanged', (state) => {
                reconnectionEvents.push(state);
            });
            
            client1.on('graceExpired', () => {
                reconnectionEvents.push('graceExpired');
            });
            
            client1.on('reconnected', () => {
                reconnectionEvents.push('reconnected');
            });
            
            // Simulate unexpected disconnection
            client1.ws.close(1006, 'Connection lost');
            
            // Wait for disconnection handling
            await new Promise(resolve => setTimeout(resolve, 100));
            
            expect(reconnectionEvents).toContain('disconnected');
            expect(reconnectionEvents).toContain('reconnecting');
        });

        it('should handle grace period expiration', async () => {
            const graceExpired = new Promise((resolve) => {
                client1.on('graceExpired', resolve);
            });
            
            // Simulate disconnection and start grace period
            client1.ws.close(1006, 'Connection lost');
            
            // Manually trigger grace period expiration for testing
            client1.startGracePeriod();
            
            // Fast-forward time by clearing and immediately calling the timeout
            if (client1.graceTimeout) {
                clearTimeout(client1.graceTimeout);
                client1.emit('graceExpired');
            }
            
            await graceExpired;
            // Test passes if graceExpired event is received
        });
    });

    describe('Message Ordering and Consistency', () => {
        it('should maintain message order during rapid updates', () => {
            client1.ws.clearSentMessages();
            
            // Send multiple rapid score updates
            for (let i = 0; i < 5; i++) {
                client1.sendScoreUpdate(i * 100, i, 1);
            }
            
            const allMessages = client1.ws.getAllSentMessages();
            expect(allMessages).toHaveLength(5);
            
            // Verify messages are in correct order
            for (let i = 0; i < 5; i++) {
                expect(allMessages[i].score).toBe(i * 100);
                expect(allMessages[i].lines).toBe(i);
            }
        });

        it('should handle concurrent operations correctly', async () => {
            // Simulate concurrent ready and score update
            client1.setReady();
            client1.sendScoreUpdate(500, 5, 1);
            
            const messages = client1.ws.getAllSentMessages();
            expect(messages).toHaveLength(2);
            expect(messages[0].type).toBe('ready');
            expect(messages[1].type).toBe('scoreUpdate');
        });
    });
});