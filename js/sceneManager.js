class SceneManager {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.currentScene = 'menu';
        
        this.menu = new Menu(canvas, ctx);
        this.game = new TetrisGame(canvas, ctx);
        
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
            }
        } else if (this.currentScene === 'game') {
            if (key === 'Escape') {
                this.switchToMenu();
                return;
            }
            
            if (this.game.gameOver) {
                if (key === 'Escape') {
                    this.switchToMenu();
                }
                return;
            }
            
            switch (key) {
                case 'ArrowLeft':
                    this.game.movePiece(-1, 0);
                    break;
                case 'ArrowRight':
                    this.game.movePiece(1, 0);
                    break;
                case 'ArrowDown':
                    this.game.dropPiece();
                    this.game.score += 1;
                    break;
                case 'ArrowUp':
                    this.game.rotatePiece();
                    break;
                case ' ':
                    this.game.hardDrop();
                    break;
                case 'p':
                case 'P':
                    this.game.paused = !this.game.paused;
                    break;
            }
        }
    }

    switchToMenu() {
        this.currentScene = 'menu';
        this.menu.reset();
    }

    switchToGame() {
        this.currentScene = 'game';
        this.game.reset();
    }

    update(currentTime) {
        const deltaTime = currentTime - this.lastTime;
        this.lastTime = currentTime;
        
        if (this.currentScene === 'game') {
            this.game.update(deltaTime);
        }
    }

    render() {
        if (this.currentScene === 'menu') {
            this.menu.render();
        } else if (this.currentScene === 'game') {
            this.game.render();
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