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
        
        if (this.isColliding(this.currentPiece)) {
            this.gameOver = true;
        }
    }

    isColliding(piece) {
        const shape = piece.getRotatedShape();
        
        for (let row = 0; row < shape.length; row++) {
            for (let col = 0; col < shape[row].length; col++) {
                if (shape[row][col]) {
                    const boardX = piece.x + col;
                    const boardY = piece.y + row;
                    
                    if (boardX < 0 || boardX >= 10 || boardY >= 20) {
                        return true;
                    }
                    
                    if (boardY >= 0 && this.board[boardY][boardX]) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    movePiece(dx, dy) {
        if (!this.currentPiece || this.gameOver || this.paused) return false;
        
        const newPiece = this.currentPiece.copy();
        newPiece.x += dx;
        newPiece.y += dy;
        
        if (!this.isColliding(newPiece)) {
            this.currentPiece = newPiece;
            return true;
        }
        return false;
    }

    rotatePiece() {
        if (!this.currentPiece || this.gameOver || this.paused) return;
        
        const newPiece = this.currentPiece.copy();
        newPiece.rotation = (newPiece.rotation + 1) % 4;
        
        if (!this.isColliding(newPiece)) {
            this.currentPiece = newPiece;
        }
    }

    dropPiece() {
        if (!this.movePiece(0, 1)) {
            this.lockPiece();
        } else {
            // Add soft drop points (standard Tetris scoring)
            this.score += 1;
        }
    }

    hardDrop() {
        if (!this.currentPiece || this.gameOver || this.paused) return;
        
        while (this.movePiece(0, 1)) {
            this.score += 2;
        }
        this.lockPiece();
    }

    lockPiece() {
        const shape = this.currentPiece.getRotatedShape();
        
        for (let row = 0; row < shape.length; row++) {
            for (let col = 0; col < shape[row].length; col++) {
                if (shape[row][col]) {
                    const boardX = this.currentPiece.x + col;
                    const boardY = this.currentPiece.y + row;
                    
                    if (boardY >= 0) {
                        this.board[boardY][boardX] = 1;
                        this.boardColors[boardY][boardX] = this.currentPiece.color;
                    }
                }
            }
        }
        
        this.clearLines();
        this.spawnNewPiece();
    }

    clearLines() {
        let linesCleared = 0;
        
        for (let row = 19; row >= 0; row--) {
            if (this.board[row].every(cell => cell === 1)) {
                this.board.splice(row, 1);
                this.board.unshift(Array(10).fill(0));
                this.boardColors.splice(row, 1);
                this.boardColors.unshift(Array(10).fill('#000'));
                linesCleared++;
                row++; // Check the same row again
            }
        }
        
        if (linesCleared > 0) {
            this.lines += linesCleared;
            this.level = Math.floor(this.lines / 10) + 1;
            this.dropInterval = Math.max(50, 1000 - (this.level - 1) * 50);
            
            const lineScores = [0, 40, 100, 300, 1200];
            this.score += lineScores[linesCleared] * this.level;
        }
    }

    update(deltaTime) {
        if (this.gameOver || this.paused) return;
        
        this.dropTime += deltaTime;
        if (this.dropTime >= this.dropInterval) {
            this.dropPiece();
            this.dropTime = 0;
        }
    }

    render() {
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.renderBoard();
        this.renderCurrentPiece();
        this.renderUI();
        
        if (this.gameOver) {
            this.renderGameOver();
        }
    }

    renderBoard() {
        // Board background
        this.ctx.fillStyle = '#111';
        this.ctx.fillRect(this.boardOffsetX - 2, this.boardOffsetY - 2, 
                         10 * this.blockSize + 4, 20 * this.blockSize + 4);
        
        // Board grid
        this.ctx.strokeStyle = '#333';
        this.ctx.lineWidth = 1;
        
        for (let row = 0; row <= 20; row++) {
            this.ctx.beginPath();
            this.ctx.moveTo(this.boardOffsetX, this.boardOffsetY + row * this.blockSize);
            this.ctx.lineTo(this.boardOffsetX + 10 * this.blockSize, this.boardOffsetY + row * this.blockSize);
            this.ctx.stroke();
        }
        
        for (let col = 0; col <= 10; col++) {
            this.ctx.beginPath();
            this.ctx.moveTo(this.boardOffsetX + col * this.blockSize, this.boardOffsetY);
            this.ctx.lineTo(this.boardOffsetX + col * this.blockSize, this.boardOffsetY + 20 * this.blockSize);
            this.ctx.stroke();
        }
        
        // Placed blocks
        for (let row = 0; row < 20; row++) {
            for (let col = 0; col < 10; col++) {
                if (this.board[row][col]) {
                    this.renderBlock(col, row, this.boardColors[row][col]);
                }
            }
        }
    }

    renderCurrentPiece() {
        if (!this.currentPiece) return;
        
        const shape = this.currentPiece.getRotatedShape();
        
        for (let row = 0; row < shape.length; row++) {
            for (let col = 0; col < shape[row].length; col++) {
                if (shape[row][col]) {
                    this.renderBlock(
                        this.currentPiece.x + col,
                        this.currentPiece.y + row,
                        this.currentPiece.color
                    );
                }
            }
        }
    }

    renderBlock(x, y, color) {
        const pixelX = this.boardOffsetX + x * this.blockSize;
        const pixelY = this.boardOffsetY + y * this.blockSize;
        
        this.ctx.fillStyle = color;
        this.ctx.fillRect(pixelX + 1, pixelY + 1, this.blockSize - 2, this.blockSize - 2);
        
        // Block highlight
        this.ctx.fillStyle = 'rgba(255,255,255,0.3)';
        this.ctx.fillRect(pixelX + 1, pixelY + 1, this.blockSize - 2, 3);
        this.ctx.fillRect(pixelX + 1, pixelY + 1, 3, this.blockSize - 2);
    }

    renderUI() {
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '12px "Press Start 2P"';
        
        // Score
        this.ctx.fillText('SCORE', 20, 80);
        this.ctx.fillText(this.score.toString(), 20, 100);
        
        // Lines
        this.ctx.fillText('LINES', 20, 140);
        this.ctx.fillText(this.lines.toString(), 20, 160);
        
        // Level
        this.ctx.fillText('LEVEL', 20, 200);
        this.ctx.fillText(this.level.toString(), 20, 220);
        
        // Next piece
        this.ctx.fillText('NEXT', 500, 80);
        if (this.nextPiece) {
            this.renderNextPiece();
        }
        
        // Controls
        this.ctx.font = '8px "Press Start 2P"';
        this.ctx.fillText('CONTROLS:', 500, 200);
        this.ctx.fillText('← → MOVE', 500, 220);
        this.ctx.fillText('↓ SOFT DROP', 500, 235);
        this.ctx.fillText('SPACE HARD DROP', 500, 250);
        this.ctx.fillText('↑ ROTATE', 500, 265);
        this.ctx.fillText('ESC MENU', 500, 280);
    }

    renderNextPiece() {
        const shape = this.nextPiece.shape;
        const startX = 500;
        const startY = 100;
        const miniBlockSize = 15;
        
        for (let row = 0; row < shape.length; row++) {
            for (let col = 0; col < shape[row].length; col++) {
                if (shape[row][col]) {
                    const x = startX + col * miniBlockSize;
                    const y = startY + row * miniBlockSize;
                    
                    this.ctx.fillStyle = this.nextPiece.color;
                    this.ctx.fillRect(x, y, miniBlockSize - 1, miniBlockSize - 1);
                }
            }
        }
    }

    renderGameOver() {
        this.ctx.fillStyle = 'rgba(0,0,0,0.8)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.ctx.fillStyle = '#FF0000';
        this.ctx.font = '24px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('GAME OVER', this.canvas.width / 2, this.canvas.height / 2 - 50);
        
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '12px "Press Start 2P"';
        this.ctx.fillText('FINAL SCORE: ' + this.score, this.canvas.width / 2, this.canvas.height / 2);
        this.ctx.fillText('PRESS ESC TO RETURN TO MENU', this.canvas.width / 2, this.canvas.height / 2 + 50);
        
        this.ctx.textAlign = 'left';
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

    // Base destroy method for cleanup (can be overridden by subclasses)
    destroy() {
        // Base game doesn't need special cleanup, but provides interface for subclasses
        console.log('TetrisGame destroyed');
    }
}