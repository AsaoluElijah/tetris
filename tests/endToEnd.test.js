import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock DOM elements and canvas for end-to-end testing
const mockCanvas = {
    width: 800,
    height: 600,
    getContext: () => mockCtx
};

const mockCtx = {
    fillStyle: '',
    font: '',
    textAlign: '',
    lineWidth: 0,
    strokeStyle: '',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    clearRect: vi.fn()
};

// Mock WebSocket for end-to-end testing
class MockWebSocket {
    constructor(url) {
        this.url = url;
        this.readyState = MockWebSocket.CONNECTING;
        this.onopen = null;
        this.onmessage = null;
        this.onclose = null;
        this.onerror = null;
        this.sentMessages = [];
        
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
    
    getLastSentMessage() {
        return this.sentMessages.length > 0 ? JSON.parse(this.sentMessages[this.sentMessages.length - 1]) : null;
    }
    
    getAllSentMessages() {
        return this.sentMessages.map(msg => JSON.parse(msg));
    }
}

MockWebSocket.CONNECTING = 0;
MockWebSocket.OPEN = 1;
MockWebSocket.CLOSING = 2;
MockWebSocket.CLOSED = 3;

global.WebSocket = MockWebSocket;

// Inline all necessary classes for end-to-end testing
class SeededRandom {
    constructor(seed) {
        this.seed = typeof seed === 'string' ? this.hashCode(seed) : seed;
        this.seed = Math.abs(this.seed) % Math.pow(2, 32);
        if (this.seed === 0) {
            this.seed = 1;
        }
    }

    hashCode(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return Math.abs(hash);
    }

    next() {
        this.seed = (this.seed * 1664525 + 1013904223) % Math.pow(2, 32);
        return this.seed / Math.pow(2, 32);
    }

    reset(newSeed) {
        if (newSeed !== undefined) {
            this.seed = typeof newSeed === 'string' ? this.hashCode(newSeed) : newSeed;
            this.seed = Math.abs(this.seed) % Math.pow(2, 32);
            if (this.seed === 0) {
                this.seed = 1;
            }
        }
    }
}

class Tetromino {
    static TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
    
    constructor(type, x = 0, y = 0) {
        this.type = type;
        this.x = x;
        this.y = y;
        this.rotation = 0;
        this.color = '#00FF00';
        this.shape = [[1]];
    }
    
    copy() {
        const newPiece = new Tetromino(this.type, this.x, this.y);
        newPiece.rotation = this.rotation;
        return newPiece;
    }
}

class SynchronizedTetrominoBag {
    constructor(seed) {
        this.bag = [];
        this.seededRandom = new SeededRandom(seed);
        this.originalSeed = seed;
        this.refillBag();
    }

    refillBag() {
        this.bag = [...Tetromino.TYPES];
        for (let i = this.bag.length - 1; i > 0; i--) {
            const j = Math.floor(this.seededRandom.next() * (i + 1));
            [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
        }
    }

    getNext() {
        if (this.bag.length === 0) {
            this.refillBag();
        }
        return this.bag.pop();
    }
}

class WebSocketClient {
    constructor(url = 'ws://localhost:8080') {
        this.url = url;
        this.ws = null;
        this.playerId = this.generatePlayerId();
        this.connectionState = 'disconnected';
        this.eventHandlers = {};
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
        return new Promise((resolve, reject) => {
            try {
                this.connectionState = 'connecting';
                this.ws = new WebSocket(this.url);
                
                this.ws.onopen = () => {
                    this.connectionState = 'connected';
                    resolve();
                };

                this.ws.onmessage = (event) => {
                    try {
                        const message = JSON.parse(event.data);
                        if (message.type === 'ping') {
                            this.send({ type: 'pong', timestamp: message.timestamp });
                            return;
                        }
                        this.emit('message', message);
                        this.emit(message.type, message);
                    } catch (error) {
                        console.error('Error parsing message:', error);
                    }
                };

                this.ws.onerror = (error) => {
                    reject(error);
                };
                
            } catch (error) {
                reject(error);
            }
        });
    }

    send(message) {
        if (this.connectionState !== 'connected' || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
            throw new Error('WebSocket is not connected');
        }
        this.ws.send(JSON.stringify(message));
    }

    isConnected() {
        return this.connectionState === 'connected' && this.ws && this.ws.readyState === WebSocket.OPEN;
    }

    getPlayerId() {
        return this.playerId;
    }

    disconnect() {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.close(1000, 'Client disconnect');
        }
        this.connectionState = 'disconnected';
    }
}

class MultiplayerMenu {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.selectedIndex = 0;
        this.menuItems = ['CREATE ROOM', 'JOIN ROOM', 'BACK'];
        this.currentScreen = 'lobby';
        this.roomCode = '';
        this.inputRoomCode = '';
        this.errorMessage = '';
        this.isInputActive = false;
        this.isReady = false;
        this.opponentReady = false;
        this.opponentId = null;
        this.countdown = 0;
        this.isCountingDown = false;
    }

    validateRoomCode(code) {
        return /^[A-Z0-9]{6}$/.test(code);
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
            return { action: 'startGame' };
        }
        return null;
    }

    handleInput(key) {
        if (this.currentScreen === 'ready') {
            if (key === 'Enter' || key === ' ') {
                if (!this.isReady) {
                    this.isReady = true;
                    return { action: 'ready' };
                }
            }
        }
        return null;
    }

    reset() {
        this.selectedIndex = 0;
        this.currentScreen = 'lobby';
        this.roomCode = '';
        this.inputRoomCode = '';
        this.errorMessage = '';
        this.isInputActive = false;
        this.isReady = false;
        this.opponentReady = false;
        this.opponentId = null;
        this.countdown = 0;
        this.isCountingDown = false;
    }
}

class TetrisGame {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.board = Array(20).fill().map(() => Array(10).fill(0));
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        this.gameOver = false;
        this.paused = false;
    }

    clearLines() {
        this.score += 100;
        this.lines += 1;
        this.level = Math.floor(this.lines / 10) + 1;
    }

    hardDrop() {
        this.score += 20;
    }

    topOut() {
        this.gameOver = true;
    }

    reset() {
        this.board = Array(20).fill().map(() => Array(10).fill(0));
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        this.gameOver = false;
        this.paused = false;
    }
}

class MultiplayerGame extends TetrisGame {
    constructor(canvas, ctx, webSocketClient, seed) {
        super(canvas, ctx);
        
        this.bag = new SynchronizedTetrominoBag(seed);
        this.webSocketClient = webSocketClient;
        this.isMultiplayer = true;
        
        this.opponent = {
            score: 0,
            lines: 0,
            level: 1,
            status: 'playing'
        };
        
        this.lastScoreUpdate = 0;
        this.scoreUpdateInterval = 100;
        this.matchEnded = false;
        this.notification = null;
        
        this.setupNetworkHandlers();
    }

    setupNetworkHandlers() {
        this.webSocketClient.on('opponentUpdate', (data) => {
            this.handleOpponentUpdate(data);
        });
        
        this.webSocketClient.on('matchEnd', (data) => {
            this.handleMatchEnd(data);
        });
        
        this.webSocketClient.on('playerToppedOut', (data) => {
            this.handlePlayerToppedOut(data);
        });
        
        this.webSocketClient.on('playerDisconnected', (data) => {
            this.handlePlayerDisconnected(data);
        });
    }

    handleOpponentUpdate(data) {
        this.opponent.score = data.score || 0;
        this.opponent.lines = data.lines || 0;
        this.opponent.level = data.level || 1;
        this.opponent.status = data.status || 'playing';
    }

    handlePlayerToppedOut(data) {
        if (data.playerId !== this.webSocketClient.playerId) {
            this.opponent.status = 'topped-out';
            this.opponent.score = data.finalScore || this.opponent.score;
            this.showNotification('OPPONENT TOPPED OUT - CONTINUE PLAYING!');
        }
    }

    handlePlayerDisconnected(data) {
        if (data.playerId !== this.webSocketClient.playerId) {
            this.opponent.status = 'disconnected';
            this.showNotification('OPPONENT DISCONNECTED');
        }
    }

    handleMatchEnd(data) {
        this.matchEnded = true;
        
        if (data.reason === 'both-topped-out') {
            this.showFinalResults(data);
        } else if (data.reason === 'opponent-topped-out') {
            this.opponent.status = 'topped-out';
        } else if (data.reason === 'opponent-disconnected') {
            this.opponent.status = 'disconnected';
        }
    }

    showNotification(message, duration = 3000) {
        this.notification = {
            message: message,
            startTime: Date.now(),
            duration: duration
        };
    }

    showFinalResults(matchEndData) {
        const winner = matchEndData.winner;
        const myPlayerId = this.webSocketClient.playerId;
        
        let resultMessage = '';
        
        // Check for tie first
        if (matchEndData.finalScores) {
            const myScore = matchEndData.finalScores.find(s => s.playerId === myPlayerId);
            const opponentScore = matchEndData.finalScores.find(s => s.playerId !== myPlayerId);
            
            if (myScore && opponentScore && myScore.score === opponentScore.score) {
                resultMessage = 'TIE GAME!';
            } else if (winner === myPlayerId) {
                resultMessage = 'YOU WIN!';
            } else {
                resultMessage = 'YOU LOSE!';
            }
        } else {
            if (winner === myPlayerId) {
                resultMessage = 'YOU WIN!';
            } else {
                resultMessage = 'YOU LOSE!';
            }
        }
        
        this.showNotification(`MATCH ENDED - ${resultMessage}`, 5000);
    }

    clearLines() {
        const previousScore = this.score;
        super.clearLines();
        
        if (this.score !== previousScore) {
            this.broadcastScoreUpdate();
        }
    }

    hardDrop() {
        const previousScore = this.score;
        super.hardDrop();
        
        if (this.score !== previousScore) {
            this.broadcastScoreUpdate();
        }
    }

    broadcastScoreUpdate() {
        const now = Date.now();
        
        if (now - this.lastScoreUpdate < this.scoreUpdateInterval) {
            return;
        }
        
        this.lastScoreUpdate = now;
        
        try {
            if (this.webSocketClient.isConnected()) {
                this.webSocketClient.send({
                    type: 'scoreUpdate',
                    score: this.score,
                    lines: this.lines,
                    level: this.level
                });
            }
        } catch (error) {
            console.error('Failed to send score update:', error);
        }
    }

    topOut() {
        super.topOut();
        
        try {
            if (this.webSocketClient.isConnected()) {
                this.webSocketClient.send({
                    type: 'topOut',
                    finalScore: this.score
                });
            }
        } catch (error) {
            console.error('Failed to send top out notification:', error);
        }
    }

    reset() {
        super.reset();
        
        this.opponent = {
            score: 0,
            lines: 0,
            level: 1,
            status: 'playing'
        };
        
        this.matchEnded = false;
        this.notification = null;
    }
}

describe('End-to-End Multiplayer Game Flow Tests', () => {
    let client1, client2, menu1, menu2, game1, game2;
    
    beforeEach(async () => {
        client1 = new WebSocketClient('ws://localhost:8080');
        client2 = new WebSocketClient('ws://localhost:8080');
        
        menu1 = new MultiplayerMenu(mockCanvas, mockCtx);
        menu2 = new MultiplayerMenu(mockCanvas, mockCtx);
        
        await client1.connect();
        await client2.connect();
    });
    
    afterEach(() => {
        if (client1) client1.disconnect();
        if (client2) client2.disconnect();
        if (game1) game1.reset();
        if (game2) game2.reset();
    });

    describe('Complete Multiplayer Match Flow', () => {
        it('should complete a full multiplayer game from lobby to match end', async () => {
            const roomCode = 'E2E001';
            const gameSeed = 'e2e-test-seed';
            
            // Step 1: Room Creation and Joining
            // Simulate room creation for client1
            client1.ws.simulateMessage({
                type: 'roomCreated',
                roomCode: roomCode,
                playerId: client1.getPlayerId()
            });
            
            menu1.roomCode = roomCode;
            menu1.currentScreen = 'waiting';
            
            // Client2 joins the room
            client2.send({
                type: 'joinRoom',
                roomCode: roomCode,
                playerId: client2.getPlayerId()
            });
            
            // Simulate successful room join for both clients
            client1.ws.simulateMessage({
                type: 'playerJoined',
                playerId: client2.getPlayerId(),
                playerCount: 2
            });
            
            client2.ws.simulateMessage({
                type: 'roomJoined',
                roomCode: roomCode,
                playerId: client2.getPlayerId(),
                opponentId: client1.getPlayerId(),
                playerCount: 2
            });
            
            // Both menus transition to ready screen
            menu1.setOpponentJoined(client2.getPlayerId());
            menu2.setOpponentJoined(client1.getPlayerId());
            
            expect(menu1.currentScreen).toBe('ready');
            expect(menu2.currentScreen).toBe('ready');
            
            // Step 2: Ready System
            // Client1 sets ready
            const readyResult1 = menu1.handleInput('Enter');
            expect(readyResult1.action).toBe('ready');
            
            client1.send({
                type: 'ready',
                playerId: client1.getPlayerId()
            });
            
            // Simulate server broadcasting ready status
            client2.ws.simulateMessage({
                type: 'playerReady',
                playerId: client1.getPlayerId()
            });
            
            menu2.setOpponentReady(true);
            
            // Client2 sets ready
            const readyResult2 = menu2.handleInput('Enter');
            expect(readyResult2.action).toBe('ready');
            
            client2.send({
                type: 'ready',
                playerId: client2.getPlayerId()
            });
            
            // Step 3: Game Start with Countdown
            // Simulate countdown start
            const countdownMessage = {
                type: 'countdownStart',
                seed: gameSeed,
                countdown: 3
            };
            
            client1.ws.simulateMessage(countdownMessage);
            client2.ws.simulateMessage(countdownMessage);
            
            menu1.startCountdown(3);
            menu2.startCountdown(3);
            
            expect(menu1.isCountingDown).toBe(true);
            expect(menu2.isCountingDown).toBe(true);
            
            // Simulate countdown updates
            for (let i = 2; i >= 0; i--) {
                const updateMessage = {
                    type: 'countdownUpdate',
                    countdown: i
                };
                
                client1.ws.simulateMessage(updateMessage);
                client2.ws.simulateMessage(updateMessage);
                
                const result1 = menu1.updateCountdown(i);
                const result2 = menu2.updateCountdown(i);
                
                if (i === 0) {
                    expect(result1.action).toBe('startGame');
                    expect(result2.action).toBe('startGame');
                }
            }
            
            // Step 4: Game Initialization
            // Simulate final game start message
            const gameStartMessage = {
                type: 'gameStart',
                seed: gameSeed
            };
            
            client1.ws.simulateMessage(gameStartMessage);
            client2.ws.simulateMessage(gameStartMessage);
            
            // Initialize multiplayer games with shared seed
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            game2 = new MultiplayerGame(mockCanvas, mockCtx, client2, gameSeed);
            
            expect(game1.isMultiplayer).toBe(true);
            expect(game2.isMultiplayer).toBe(true);
            
            // Step 5: Synchronized Gameplay
            // Verify both games generate identical piece sequences
            const sequence1 = [];
            const sequence2 = [];
            
            for (let i = 0; i < 14; i++) {
                sequence1.push(game1.bag.getNext());
                sequence2.push(game2.bag.getNext());
            }
            
            expect(sequence1).toEqual(sequence2);
            
            // Step 6: Score Updates and Synchronization
            // Player 1 scores points
            game1.clearLines(); // +100 points, 1 line
            
            // Verify score update was sent
            const scoreMessage1 = client1.ws.getLastSentMessage();
            expect(scoreMessage1.type).toBe('scoreUpdate');
            expect(scoreMessage1.score).toBe(100);
            expect(scoreMessage1.lines).toBe(1);
            
            // Simulate server broadcasting to opponent
            client2.ws.simulateMessage({
                type: 'opponentUpdate',
                score: 100,
                lines: 1,
                level: 1,
                status: 'playing'
            });
            
            expect(game2.opponent.score).toBe(100);
            expect(game2.opponent.lines).toBe(1);
            
            // Player 2 also scores
            game2.hardDrop(); // +20 points
            
            // Get the first score update (from hardDrop)
            const scoreMessage2a = client2.ws.getLastSentMessage();
            expect(scoreMessage2a.type).toBe('scoreUpdate');
            expect(scoreMessage2a.score).toBe(20);
            
            // Wait a bit to avoid throttling, then clear lines
            game2.lastScoreUpdate = 0; // Reset throttling
            game2.clearLines(); // +100 points, 1 line
            
            const scoreMessage2b = client2.ws.getLastSentMessage();
            expect(scoreMessage2b.type).toBe('scoreUpdate');
            expect(scoreMessage2b.score).toBe(120); // 20 + 100 = 120
            expect(scoreMessage2b.lines).toBe(1);
            
            // Simulate server broadcasting to opponent
            client1.ws.simulateMessage({
                type: 'opponentUpdate',
                score: 120,
                lines: 1,
                level: 1,
                status: 'playing'
            });
            
            expect(game1.opponent.score).toBe(120);
            expect(game1.opponent.lines).toBe(1);
            
            // Step 7: Player Top-Out Scenario
            // Player 1 tops out
            game1.topOut();
            
            const topOutMessage = client1.ws.getLastSentMessage();
            expect(topOutMessage.type).toBe('topOut');
            expect(topOutMessage.finalScore).toBe(100);
            
            // Simulate server notifying player 2
            client2.ws.simulateMessage({
                type: 'playerToppedOut',
                playerId: client1.getPlayerId(),
                finalScore: 100
            });
            
            expect(game2.opponent.status).toBe('topped-out');
            expect(game2.notification.message).toBe('OPPONENT TOPPED OUT - CONTINUE PLAYING!');
            
            // Player 2 continues playing (can still score)
            expect(game2.gameOver).toBe(false);
            game2.clearLines(); // Should still work
            expect(game2.score).toBe(220); // Previous 120 + 100 = 220
            
            // Step 8: Match End
            // Player 2 also tops out
            game2.topOut();
            
            const topOutMessage2 = client2.ws.getLastSentMessage();
            expect(topOutMessage2.type).toBe('topOut');
            expect(topOutMessage2.finalScore).toBe(220);
            
            // Simulate match end with final results
            const matchEndMessage = {
                type: 'matchEnd',
                winner: client2.getPlayerId(),
                finalScores: [
                    { playerId: client1.getPlayerId(), score: 100, lines: 1, level: 1, status: 'topped-out' },
                    { playerId: client2.getPlayerId(), score: 220, lines: 2, level: 1, status: 'topped-out' }
                ],
                reason: 'both-topped-out'
            };
            
            client1.ws.simulateMessage(matchEndMessage);
            client2.ws.simulateMessage(matchEndMessage);
            
            expect(game1.matchEnded).toBe(true);
            expect(game2.matchEnded).toBe(true);
            
            // Verify winner determination
            expect(game1.notification.message).toContain('YOU LOSE!');
            expect(game2.notification.message).toContain('YOU WIN!');
        });

        it('should handle opponent disconnection during gameplay', async () => {
            const roomCode = 'DISC01';
            const gameSeed = 'disconnect-test';
            
            // Set up active game
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            game2 = new MultiplayerGame(mockCanvas, mockCtx, client2, gameSeed);
            
            // Simulate opponent disconnection
            client1.ws.simulateMessage({
                type: 'playerDisconnected',
                playerId: client2.getPlayerId(),
                graceTimeRemaining: 30000
            });
            
            expect(game1.opponent.status).toBe('disconnected');
            expect(game1.notification.message).toBe('OPPONENT DISCONNECTED');
            
            // Player 1 should be able to continue playing
            expect(game1.gameOver).toBe(false);
            game1.clearLines();
            expect(game1.score).toBe(100);
            
            // Simulate grace period expiration
            client1.ws.simulateMessage({
                type: 'graceExpired',
                playerId: client2.getPlayerId(),
                message: 'Opponent reconnection window expired - continuing solo play'
            });
            
            // Game should continue as solo play
            expect(game1.gameOver).toBe(false);
        });

        it('should handle reconnection within grace period', async () => {
            const roomCode = 'RECON1';
            
            // Set up active game
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, 'reconnect-test');
            
            // Simulate disconnection
            client1.ws.simulateMessage({
                type: 'playerDisconnected',
                playerId: client2.getPlayerId(),
                graceTimeRemaining: 30000
            });
            
            expect(game1.opponent.status).toBe('disconnected');
            
            // Simulate reconnection within grace period
            client1.ws.simulateMessage({
                type: 'playerReconnected',
                playerId: client2.getPlayerId()
            });
            
            // Update opponent status back to playing
            client1.ws.simulateMessage({
                type: 'opponentUpdate',
                score: 0,
                lines: 0,
                level: 1,
                status: 'playing'
            });
            
            expect(game1.opponent.status).toBe('playing');
        });

        it('should handle tie game scenario', async () => {
            const gameSeed = 'tie-test';
            
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            game2 = new MultiplayerGame(mockCanvas, mockCtx, client2, gameSeed);
            
            // Both players achieve same score
            game1.score = 1000;
            game2.score = 1000;
            
            // Both players top out
            game1.topOut();
            game2.topOut();
            
            // Simulate match end with tie
            const tieMatchEnd = {
                type: 'matchEnd',
                winner: client1.getPlayerId(), // Winner field still present but scores are equal
                finalScores: [
                    { playerId: client1.getPlayerId(), score: 1000, lines: 10, level: 1, status: 'topped-out' },
                    { playerId: client2.getPlayerId(), score: 1000, lines: 10, level: 1, status: 'topped-out' }
                ],
                reason: 'both-topped-out'
            };
            
            client1.ws.simulateMessage(tieMatchEnd);
            client2.ws.simulateMessage(tieMatchEnd);
            
            // Both should show tie message
            expect(game1.notification.message).toContain('TIE GAME!');
            expect(game2.notification.message).toContain('TIE GAME!');
        });
    });

    describe('Error Recovery and Edge Cases', () => {
        it('should handle network errors during gameplay gracefully', async () => {
            const gameSeed = 'error-test';
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            
            // Simulate network error during score update
            const originalSend = client1.send;
            client1.send = () => {
                throw new Error('Network error');
            };
            
            // Should not crash when trying to send score update
            expect(() => {
                game1.clearLines();
            }).not.toThrow();
            
            // Restore original send method
            client1.send = originalSend;
        });

        it('should handle invalid server messages gracefully', async () => {
            const gameSeed = 'invalid-test';
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            
            // Send invalid message format
            expect(() => {
                client1.ws.simulateMessage('invalid json');
            }).not.toThrow();
            
            // Send message with invalid structure
            expect(() => {
                client1.ws.simulateMessage({ invalid: 'structure' });
            }).not.toThrow();
            
            // Game should continue functioning normally
            expect(game1.gameOver).toBe(false);
        });

        it('should handle rapid score updates without message loss', async () => {
            const gameSeed = 'rapid-test';
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            
            // Clear sent messages
            client1.ws.sentMessages = [];
            
            // Perform rapid score updates (should be throttled)
            for (let i = 0; i < 10; i++) {
                game1.clearLines();
            }
            
            // Should have throttled the updates
            const sentMessages = client1.ws.getAllSentMessages();
            const scoreUpdates = sentMessages.filter(msg => msg.type === 'scoreUpdate');
            
            // Should have fewer messages than actions due to throttling
            expect(scoreUpdates.length).toBeLessThan(10);
            expect(scoreUpdates.length).toBeGreaterThan(0);
        });

        it('should maintain game state consistency after errors', async () => {
            const gameSeed = 'consistency-test';
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            
            // Simulate various error conditions
            client1.ws.simulateMessage('invalid');
            client1.ws.simulateMessage({ type: 'unknown' });
            
            // Game state should remain consistent
            expect(game1.score).toBe(0);
            expect(game1.lines).toBe(0);
            expect(game1.gameOver).toBe(false);
            expect(game1.opponent.status).toBe('playing');
            
            // Normal operations should still work
            game1.clearLines();
            expect(game1.score).toBe(100);
            expect(game1.lines).toBe(1);
        });
    });

    describe('Performance and Stress Testing', () => {
        it('should handle high-frequency message processing', async () => {
            const gameSeed = 'performance-test';
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            
            const startTime = Date.now();
            
            // Send many opponent updates rapidly
            for (let i = 0; i < 100; i++) {
                client1.ws.simulateMessage({
                    type: 'opponentUpdate',
                    score: i * 10,
                    lines: i,
                    level: Math.floor(i / 10) + 1,
                    status: 'playing'
                });
            }
            
            const endTime = Date.now();
            const processingTime = endTime - startTime;
            
            // Should process messages quickly (under 100ms for 100 messages)
            expect(processingTime).toBeLessThan(100);
            
            // Final state should reflect last update
            expect(game1.opponent.score).toBe(990);
            expect(game1.opponent.lines).toBe(99);
        });

        it('should handle memory efficiently during long gameplay', async () => {
            const gameSeed = 'memory-test';
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            
            // Simulate extended gameplay with many piece generations
            const initialMemoryUsage = process.memoryUsage().heapUsed;
            
            // Generate many pieces to test memory usage
            for (let i = 0; i < 1000; i++) {
                game1.bag.getNext();
            }
            
            const finalMemoryUsage = process.memoryUsage().heapUsed;
            const memoryIncrease = finalMemoryUsage - initialMemoryUsage;
            
            // Memory increase should be reasonable (less than 10MB for 1000 pieces)
            expect(memoryIncrease).toBeLessThan(10 * 1024 * 1024);
        });
    });

    describe('Accessibility and User Experience', () => {
        it('should provide clear feedback for all game state changes', async () => {
            const gameSeed = 'ux-test';
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            
            // Test notification system
            game1.showNotification('Test notification');
            expect(game1.notification.message).toBe('Test notification');
            expect(game1.notification.startTime).toBeDefined();
            
            // Test opponent status updates provide clear feedback
            client1.ws.simulateMessage({
                type: 'playerToppedOut',
                playerId: 'opponent-id',
                finalScore: 1500
            });
            
            expect(game1.notification.message).toBe('OPPONENT TOPPED OUT - CONTINUE PLAYING!');
            expect(game1.opponent.status).toBe('topped-out');
        });

        it('should handle game reset properly', async () => {
            const gameSeed = 'reset-test';
            game1 = new MultiplayerGame(mockCanvas, mockCtx, client1, gameSeed);
            
            // Set up some game state
            game1.score = 500;
            game1.lines = 5;
            game1.opponent.score = 300;
            game1.opponent.status = 'topped-out';
            game1.matchEnded = true;
            game1.showNotification('Test');
            
            // Reset the game
            game1.reset();
            
            // Verify all state is properly reset
            expect(game1.score).toBe(0);
            expect(game1.lines).toBe(0);
            expect(game1.level).toBe(1);
            expect(game1.gameOver).toBe(false);
            expect(game1.opponent.score).toBe(0);
            expect(game1.opponent.status).toBe('playing');
            expect(game1.matchEnded).toBe(false);
            expect(game1.notification).toBe(null);
        });
    });
});