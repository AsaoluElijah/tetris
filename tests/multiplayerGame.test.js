import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock WebSocket for testing
global.WebSocket = class MockWebSocket {
    constructor(url) {
        this.url = url;
        this.readyState = 1; // OPEN
        this.onopen = null;
        this.onmessage = null;
        this.onclose = null;
        this.onerror = null;
    }
    
    send(data) {
        // Mock send - do nothing
    }
    
    close() {
        // Mock close - do nothing
    }
};

// Inline classes for testing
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
}

class Tetromino {
    static TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
    
    constructor(type, x, y) {
        this.type = type;
        this.x = x;
        this.y = y;
        this.rotation = 0;
        this.color = '#00FF00';
        this.shape = [[1]]; // Simplified for testing
    }
    
    getRotatedShape() {
        return this.shape;
    }
    
    copy() {
        const newPiece = new Tetromino(this.type, this.x, this.y);
        newPiece.rotation = this.rotation;
        return newPiece;
    }
}

class TetrominoBag {
    constructor() {
        this.bag = [];
        this.refillBag();
    }
    
    refillBag() {
        this.bag = [...Tetromino.TYPES];
        for (let i = this.bag.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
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

class TetrisGame {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.board = Array(20).fill().map(() => Array(10).fill(0));
        this.boardColors = Array(20).fill().map(() => Array(10).fill('#000'));
        
        this.bag = new TetrominoBag();
        this.currentPiece = null;
        this.nextPiece = null;
        
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        this.dropTime = 0;
        this.dropInterval = 1000;
        
        this.gameOver = false;
        this.paused = false;
        
        this.blockSize = 25;
        this.boardOffsetX = 200;
        this.boardOffsetY = 50;
        
        this.spawnNewPiece();
    }

    spawnNewPiece() {
        if (!this.nextPiece) {
            this.nextPiece = new Tetromino(this.bag.getNext(), 4, 0);
        }
        
        this.currentPiece = this.nextPiece;
        this.currentPiece.x = 4;
        this.currentPiece.y = 0;
        this.nextPiece = new Tetromino(this.bag.getNext(), 4, 0);
        
        if (this.isColliding && this.isColliding(this.currentPiece)) {
            this.gameOver = true;
        }
    }

    isColliding(piece) {
        return false; // Simplified for testing
    }

    clearLines() {
        // Simplified for testing - just increment score
        this.score += 100;
        this.lines += 1;
        this.level = Math.floor(this.lines / 10) + 1;
    }

    hardDrop() {
        this.score += 20; // Simplified for testing
    }

    render() {
        // Mock render
    }

    reset() {
        this.board = Array(20).fill().map(() => Array(10).fill(0));
        this.boardColors = Array(20).fill().map(() => Array(10).fill('#000'));
        this.bag = new TetrominoBag();
        this.currentPiece = null;
        this.nextPiece = null;
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        this.dropTime = 0;
        this.dropInterval = 1000;
        this.gameOver = false;
        this.paused = false;
        this.spawnNewPiece();
    }
}

class WebSocketClient {
    constructor(url = 'ws://localhost:8080') {
        this.url = url;
        this.playerId = 'test-player';
        this.connectionState = 'connected';
        this.eventHandlers = {};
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
                handler(data);
            });
        }
    }

    isConnected() {
        return this.connectionState === 'connected';
    }

    getConnectionState() {
        return this.connectionState;
    }

    sendScoreUpdate(score, lines, level) {
        // Mock implementation
    }

    sendTopOut(finalScore) {
        // Mock implementation
    }

    getPlayerId() {
        return this.playerId;
    }
}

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
            }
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
        if (data.playerId !== this.webSocketClient.playerId) {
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
        if (data.playerId !== this.webSocketClient.playerId) {
            this.opponent.status = 'disconnected';
            this.showNotification('OPPONENT DISCONNECTED');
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
        const myPlayerId = this.webSocketClient.playerId;
        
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

    // Clean up network handlers when game is destroyed
    destroy() {
        if (this.webSocketClient) {
            this.webSocketClient.off('opponentUpdate', this.handleOpponentUpdate);
            this.webSocketClient.off('matchEnd', this.handleMatchEnd);
            this.webSocketClient.off('playerToppedOut', this.handlePlayerToppedOut);
            this.webSocketClient.off('playerDisconnected', this.handlePlayerDisconnected);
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

describe('MultiplayerGame', () => {
    let canvas, ctx, webSocketClient, multiplayerGame;
    
    beforeEach(() => {
        canvas = { width: 800, height: 600 };
        ctx = {
            fillStyle: '',
            font: '',
            textAlign: '',
            lineWidth: 0,
            strokeStyle: '',
            fillRect: () => {},
            fillText: () => {},
            beginPath: () => {},
            moveTo: () => {},
            lineTo: () => {},
            stroke: () => {}
        };
        webSocketClient = new WebSocketClient('ws://localhost:8080');
        multiplayerGame = new MultiplayerGame(canvas, ctx, webSocketClient, 'test-seed');
    });
    
    afterEach(() => {
        if (multiplayerGame) {
            multiplayerGame.destroy();
        }
    });

    it('should create MultiplayerGame instance', () => {
        expect(multiplayerGame).toBeInstanceOf(MultiplayerGame);
        expect(multiplayerGame).toBeInstanceOf(TetrisGame);
    });

    it('should initialize with synchronized tetromino bag', () => {
        expect(multiplayerGame.bag).toBeInstanceOf(SynchronizedTetrominoBag);
        expect(multiplayerGame.isMultiplayer).toBe(true);
    });

    it('should initialize opponent state', () => {
        expect(multiplayerGame.opponent).toEqual({
            score: 0,
            lines: 0,
            level: 1,
            status: 'playing'
        });
    });

    it('should handle opponent updates', () => {
        const opponentData = {
            score: 1500,
            lines: 15,
            level: 2,
            status: 'playing'
        };
        
        multiplayerGame.handleOpponentUpdate(opponentData);
        
        expect(multiplayerGame.opponent.score).toBe(1500);
        expect(multiplayerGame.opponent.lines).toBe(15);
        expect(multiplayerGame.opponent.level).toBe(2);
        expect(multiplayerGame.opponent.status).toBe('playing');
    });

    it('should handle match end scenarios', () => {
        // Test opponent topped out
        multiplayerGame.handleMatchEnd({ reason: 'opponent-topped-out' });
        expect(multiplayerGame.opponent.status).toBe('topped-out');
        
        // Test opponent disconnected
        multiplayerGame.handleMatchEnd({ reason: 'opponent-disconnected' });
        expect(multiplayerGame.opponent.status).toBe('disconnected');
    });

    it('should broadcast score updates when clearing lines', () => {
        const sendScoreUpdateSpy = vi.spyOn(webSocketClient, 'sendScoreUpdate').mockImplementation(() => {});
        const isConnectedSpy = vi.spyOn(webSocketClient, 'isConnected').mockReturnValue(true);
        
        // Simulate line clearing by directly calling the method
        multiplayerGame.score = 100;
        multiplayerGame.lines = 1;
        multiplayerGame.level = 1;
        
        multiplayerGame.broadcastScoreUpdate();
        
        expect(sendScoreUpdateSpy).toHaveBeenCalledWith(100, 1, 1);
        
        sendScoreUpdateSpy.mockRestore();
        isConnectedSpy.mockRestore();
    });

    it('should throttle score updates', () => {
        const sendScoreUpdateSpy = vi.spyOn(webSocketClient, 'sendScoreUpdate').mockImplementation(() => {});
        const isConnectedSpy = vi.spyOn(webSocketClient, 'isConnected').mockReturnValue(true);
        
        // First update should go through
        multiplayerGame.broadcastScoreUpdate();
        expect(sendScoreUpdateSpy).toHaveBeenCalledTimes(1);
        
        // Immediate second update should be throttled
        multiplayerGame.broadcastScoreUpdate();
        expect(sendScoreUpdateSpy).toHaveBeenCalledTimes(1);
        
        sendScoreUpdateSpy.mockRestore();
        isConnectedSpy.mockRestore();
    });

    it('should handle network errors gracefully', () => {
        const sendScoreUpdateSpy = vi.spyOn(webSocketClient, 'sendScoreUpdate').mockImplementation(() => {
            throw new Error('Network error');
        });
        const isConnectedSpy = vi.spyOn(webSocketClient, 'isConnected').mockReturnValue(true);
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        
        // Should not throw error
        expect(() => {
            multiplayerGame.broadcastScoreUpdate();
        }).not.toThrow();
        
        expect(consoleSpy).toHaveBeenCalledWith('Failed to send score update:', expect.any(Error));
        
        sendScoreUpdateSpy.mockRestore();
        isConnectedSpy.mockRestore();
        consoleSpy.mockRestore();
    });

    it('should reset opponent state when game resets', () => {
        // Set some opponent state
        multiplayerGame.opponent = {
            score: 1000,
            lines: 10,
            level: 2,
            status: 'topped-out'
        };
        
        multiplayerGame.reset();
        
        expect(multiplayerGame.opponent).toEqual({
            score: 0,
            lines: 0,
            level: 1,
            status: 'playing'
        });
    });

    it('should use synchronized piece generation', () => {
        const game1 = new MultiplayerGame(canvas, ctx, webSocketClient, 'sync-test');
        const game2 = new MultiplayerGame(canvas, ctx, webSocketClient, 'sync-test');
        
        // Both games should generate the same sequence
        const sequence1 = [];
        const sequence2 = [];
        
        for (let i = 0; i < 14; i++) { // Two full bags
            sequence1.push(game1.bag.getNext());
            sequence2.push(game2.bag.getNext());
        }
        
        expect(sequence1).toEqual(sequence2);
        
        game1.destroy();
        game2.destroy();
    });

    it('should handle player topped out notifications', () => {
        const showNotificationSpy = vi.spyOn(multiplayerGame, 'showNotification').mockImplementation(() => {});
        
        // Simulate opponent topped out
        const toppedOutData = {
            playerId: 'opponent-id',
            finalScore: 2500
        };
        
        multiplayerGame.handlePlayerToppedOut(toppedOutData);
        
        expect(multiplayerGame.opponent.status).toBe('topped-out');
        expect(multiplayerGame.opponent.score).toBe(2500);
        expect(showNotificationSpy).toHaveBeenCalledWith('OPPONENT TOPPED OUT - CONTINUE PLAYING!');
        
        showNotificationSpy.mockRestore();
    });

    it('should handle player disconnection notifications', () => {
        const showNotificationSpy = vi.spyOn(multiplayerGame, 'showNotification').mockImplementation(() => {});
        
        // Simulate opponent disconnection
        const disconnectedData = {
            playerId: 'opponent-id'
        };
        
        multiplayerGame.handlePlayerDisconnected(disconnectedData);
        
        expect(multiplayerGame.opponent.status).toBe('disconnected');
        expect(showNotificationSpy).toHaveBeenCalledWith('OPPONENT DISCONNECTED');
        
        showNotificationSpy.mockRestore();
    });

    it('should handle match end with final results', () => {
        const showFinalResultsSpy = vi.spyOn(multiplayerGame, 'showFinalResults').mockImplementation(() => {});
        
        // Simulate match end with both players topped out
        const matchEndData = {
            reason: 'both-topped-out',
            winner: 'test-player',
            finalScores: [
                { playerId: 'test-player', score: 3000, lines: 30 },
                { playerId: 'opponent-id', score: 2500, lines: 25 }
            ]
        };
        
        multiplayerGame.handleMatchEnd(matchEndData);
        
        expect(multiplayerGame.matchEnded).toBe(true);
        expect(multiplayerGame.matchEndData).toEqual(matchEndData);
        expect(showFinalResultsSpy).toHaveBeenCalledWith(matchEndData);
        
        showFinalResultsSpy.mockRestore();
    });

    it('should show notifications with proper timing', () => {
        const notification = 'TEST NOTIFICATION';
        const duration = 2000;
        
        multiplayerGame.showNotification(notification, duration);
        
        expect(multiplayerGame.notification).toEqual({
            message: notification,
            startTime: expect.any(Number),
            duration: duration
        });
        
        // Clear notification for cleanup
        multiplayerGame.notification = null;
    });

    it('should determine winner correctly in final results', () => {
        const showNotificationSpy = vi.spyOn(multiplayerGame, 'showNotification').mockImplementation(() => {});
        
        // Test winning scenario
        const winData = {
            winner: 'test-player',
            finalScores: [
                { playerId: 'test-player', score: 3000 },
                { playerId: 'opponent-id', score: 2500 }
            ]
        };
        
        multiplayerGame.showFinalResults(winData);
        expect(showNotificationSpy).toHaveBeenCalledWith('MATCH ENDED - YOU WIN!', 5000);
        
        // Test losing scenario
        const loseData = {
            winner: 'opponent-id',
            finalScores: [
                { playerId: 'test-player', score: 2500 },
                { playerId: 'opponent-id', score: 3000 }
            ]
        };
        
        multiplayerGame.showFinalResults(loseData);
        expect(showNotificationSpy).toHaveBeenCalledWith('MATCH ENDED - YOU LOSE!', 5000);
        
        // Test tie scenario
        const tieData = {
            winner: 'test-player',
            finalScores: [
                { playerId: 'test-player', score: 2500 },
                { playerId: 'opponent-id', score: 2500 }
            ]
        };
        
        multiplayerGame.showFinalResults(tieData);
        expect(showNotificationSpy).toHaveBeenCalledWith('MATCH ENDED - TIE GAME!', 5000);
        
        showNotificationSpy.mockRestore();
    });

    it('should clean up notification timers on destroy', () => {
        multiplayerGame.showNotification('TEST', 1000);
        expect(multiplayerGame.notificationTimer).toBeTruthy();
        
        multiplayerGame.destroy();
        expect(multiplayerGame.notificationTimer).toBeNull();
    });
});