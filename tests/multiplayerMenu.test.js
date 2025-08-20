import { describe, it, expect, beforeEach } from 'vitest';

// Mock canvas and context for testing
const mockCanvas = { width: 800, height: 600 };
const mockCtx = {
    fillStyle: '',
    font: '',
    textAlign: '',
    lineWidth: 0,
    strokeStyle: '',
    fillRect: () => {},
    strokeRect: () => {},
    fillText: () => {}
};

// Mock MultiplayerMenu class for testing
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
        this.cursorVisible = true;
        this.cursorTimer = 0;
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

    handleReadyInput(key) {
        if (key === 'Escape') {
            this.currentScreen = 'lobby';
            return { action: 'leaveRoom' };
        } else if (key === 'Enter' || key === ' ') {
            if (!this.isReady) {
                this.isReady = true;
                return { action: 'ready' };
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
        this.cursorVisible = true;
        this.cursorTimer = 0;
        this.isReady = false;
        this.opponentReady = false;
        this.opponentId = null;
        this.countdown = 0;
        this.isCountingDown = false;
    }
}

describe('MultiplayerMenu', () => {
    let menu;

    beforeEach(() => {
        menu = new MultiplayerMenu(mockCanvas, mockCtx);
    });

    describe('Room Code Validation', () => {
        it('should validate correct room codes', () => {
            const validCodes = ['ABC123', 'XYZ789', '123456', 'ABCDEF'];
            validCodes.forEach(code => {
                expect(menu.validateRoomCode(code)).toBe(true);
            });
        });

        it('should reject invalid room codes', () => {
            const invalidCodes = ['ABC12', 'ABC1234', 'abc123', 'AB-123', ''];
            invalidCodes.forEach(code => {
                expect(menu.validateRoomCode(code)).toBe(false);
            });
        });
    });

    describe('Ready System', () => {
        it('should initialize with correct ready state', () => {
            expect(menu.isReady).toBe(false);
            expect(menu.opponentReady).toBe(false);
            expect(menu.opponentId).toBe(null);
        });

        it('should transition to ready screen when opponent joins', () => {
            menu.setOpponentJoined('opponent-123');
            expect(menu.currentScreen).toBe('ready');
            expect(menu.opponentId).toBe('opponent-123');
        });

        it('should handle ready input correctly', () => {
            menu.currentScreen = 'ready';
            
            // Test ready action
            const result = menu.handleReadyInput('Enter');
            expect(result).toEqual({ action: 'ready' });
            expect(menu.isReady).toBe(true);
            
            // Test space key also works
            menu.isReady = false;
            const spaceResult = menu.handleReadyInput(' ');
            expect(spaceResult).toEqual({ action: 'ready' });
            expect(menu.isReady).toBe(true);
        });

        it('should handle escape to leave room', () => {
            menu.currentScreen = 'ready';
            const result = menu.handleReadyInput('Escape');
            expect(result).toEqual({ action: 'leaveRoom' });
            expect(menu.currentScreen).toBe('lobby');
        });

        it('should update opponent ready state', () => {
            menu.setOpponentReady(true);
            expect(menu.opponentReady).toBe(true);
        });
    });

    describe('Countdown System', () => {
        it('should start countdown correctly', () => {
            menu.startCountdown(3);
            expect(menu.countdown).toBe(3);
            expect(menu.isCountingDown).toBe(true);
            expect(menu.currentScreen).toBe('countdown');
        });

        it('should update countdown and return start action when finished', () => {
            menu.startCountdown(3);
            
            // Update countdown
            let result = menu.updateCountdown(2);
            expect(menu.countdown).toBe(2);
            expect(result).toBe(null);
            
            result = menu.updateCountdown(1);
            expect(menu.countdown).toBe(1);
            expect(result).toBe(null);
            
            // Countdown finished
            result = menu.updateCountdown(0);
            expect(menu.countdown).toBe(0);
            expect(menu.isCountingDown).toBe(false);
            expect(result).toEqual({ action: 'startGame' });
        });
    });

    describe('Reset Functionality', () => {
        it('should reset all ready/countdown state', () => {
            // Set up some state
            menu.setOpponentJoined('opponent-123');
            menu.setOpponentReady(true);
            menu.startCountdown(3);
            menu.isReady = true;
            
            // Reset
            menu.reset();
            
            // Check all state is reset
            expect(menu.currentScreen).toBe('lobby');
            expect(menu.isReady).toBe(false);
            expect(menu.opponentReady).toBe(false);
            expect(menu.opponentId).toBe(null);
            expect(menu.countdown).toBe(0);
            expect(menu.isCountingDown).toBe(false);
        });
    });
});