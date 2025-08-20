class Menu {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.selectedIndex = 0;
        this.menuItems = ['PLAY', 'MULTIPLAYER', 'HELP', 'ABOUT'];
        this.currentScreen = 'main'; // main, help, about
    }

    handleInput(key) {
        if (this.currentScreen === 'main') {
            switch (key) {
                case 'ArrowUp':
                    this.selectedIndex = (this.selectedIndex - 1 + this.menuItems.length) % this.menuItems.length;
                    break;
                case 'ArrowDown':
                    this.selectedIndex = (this.selectedIndex + 1) % this.menuItems.length;
                    break;
                case 'Enter':
                    return this.selectMenuItem();
            }
        } else {
            if (key === 'Escape') {
                this.currentScreen = 'main';
            }
        }
        return null;
    }

    selectMenuItem() {
        const selected = this.menuItems[this.selectedIndex];
        
        switch (selected) {
            case 'PLAY':
                return 'game';
            case 'MULTIPLAYER':
                return 'multiplayer';
            case 'HELP':
                this.currentScreen = 'help';
                break;
            case 'ABOUT':
                this.currentScreen = 'about';
                break;
        }
        return null;
    }

    render() {
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        switch (this.currentScreen) {
            case 'main':
                this.renderMainMenu();
                break;
            case 'help':
                this.renderHelpScreen();
                break;
            case 'about':
                this.renderAboutScreen();
                break;
        }
    }

    renderMainMenu() {
        // Title
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '32px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('RETRO TETRIS', this.canvas.width / 2, 150);
        
        // Subtitle with pixel art effect
        this.ctx.fillStyle = '#FFFF00';
        this.ctx.font = '12px "Press Start 2P"';
        this.ctx.fillText('CLASSIC BLOCK PUZZLE', this.canvas.width / 2, 180);
        
        // Menu items
        this.ctx.font = '16px "Press Start 2P"';
        const startY = 280;
        const itemSpacing = 60;
        
        for (let i = 0; i < this.menuItems.length; i++) {
            const y = startY + i * itemSpacing;
            
            if (i === this.selectedIndex) {
                // Selected item highlight
                this.ctx.fillStyle = '#FFFF00';
                this.ctx.fillRect(this.canvas.width / 2 - 100, y - 25, 200, 40);
                
                // Selection arrows
                this.ctx.fillStyle = '#FF0000';
                this.ctx.fillText('>', this.canvas.width / 2 - 120, y);
                this.ctx.fillText('<', this.canvas.width / 2 + 100, y);
                
                this.ctx.fillStyle = '#000';
            } else {
                this.ctx.fillStyle = '#00FF00';
            }
            
            this.ctx.fillText(this.menuItems[i], this.canvas.width / 2, y);
        }
        
        // Instructions
        this.ctx.fillStyle = '#888';
        this.ctx.font = '10px "Press Start 2P"';
        this.ctx.fillText('USE ↑↓ TO NAVIGATE, ENTER TO SELECT', this.canvas.width / 2, 500);
        
        // Decorative elements
        this.renderPixelArt();
        
        this.ctx.textAlign = 'left';
    }

    renderHelpScreen() {
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '20px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('HELP', this.canvas.width / 2, 80);
        
        this.ctx.font = '12px "Press Start 2P"';
        this.ctx.textAlign = 'left';
        
        const controls = [
            'GAME CONTROLS:',
            '',
            '← → ARROWS: Move piece left/right',
            '↓ ARROW: Soft drop (faster fall)',
            '↑ ARROW: Rotate piece clockwise',
            'SPACEBAR: Hard drop (instant fall)',
            'ESC: Return to menu',
            '',
            'GAMEPLAY:',
            '',
            '• Complete horizontal lines to clear them',
            '• Clear multiple lines for bonus points',
            '• Game speeds up every 10 lines',
            '• Game ends when pieces reach the top',
            '',
            'SCORING:',
            '',
            '• Single line: 40 × level',
            '• Double line: 100 × level',
            '• Triple line: 300 × level',
            '• Tetris (4 lines): 1200 × level',
            '• Soft drop: 1 point per cell',
            '• Hard drop: 2 points per cell'
        ];
        
        let y = 120;
        for (const line of controls) {
            if (line === '') {
                y += 15;
                continue;
            }
            
            if (line.endsWith(':')) {
                this.ctx.fillStyle = '#FFFF00';
            } else if (line.startsWith('•')) {
                this.ctx.fillStyle = '#00FFFF';
            } else {
                this.ctx.fillStyle = '#00FF00';
            }
            
            this.ctx.fillText(line, 50, y);
            y += 20;
        }
        
        this.ctx.fillStyle = '#FF0000';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('PRESS ESC TO RETURN', this.canvas.width / 2, 550);
        
        this.ctx.textAlign = 'left';
    }

    renderAboutScreen() {
        this.ctx.fillStyle = '#00FF00';
        this.ctx.font = '20px "Press Start 2P"';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('ABOUT', this.canvas.width / 2, 80);
        
        this.ctx.font = '12px "Press Start 2P"';
        
        const aboutText = [
            'RETRO TETRIS',
            '',
            'A classic implementation of the',
            'legendary puzzle game.',
            '',
            'Built with vanilla HTML5, CSS3,',
            'and JavaScript for that authentic',
            'retro gaming experience.',
            '',
            'Features:',
            '• 7 classic tetromino pieces',
            '• Bag randomizer system',
            '• Progressive difficulty',
            '• Retro CRT visual effects',
            '• Pixel-perfect rendering',
            '',
            'Created with ❤️ for retro',
            'gaming enthusiasts.',
            '',
            'Version 1.0',
            '© 2024 Retro Games'
        ];
        
        let y = 140;
        for (const line of aboutText) {
            if (line === '') {
                y += 15;
                continue;
            }
            
            if (line === 'RETRO TETRIS' || line === 'Features:') {
                this.ctx.fillStyle = '#FFFF00';
            } else if (line.startsWith('•')) {
                this.ctx.fillStyle = '#00FFFF';
            } else if (line.startsWith('Version') || line.startsWith('©')) {
                this.ctx.fillStyle = '#888';
            } else {
                this.ctx.fillStyle = '#00FF00';
            }
            
            this.ctx.fillText(line, this.canvas.width / 2, y);
            y += 20;
        }
        
        this.ctx.fillStyle = '#FF0000';
        this.ctx.fillText('PRESS ESC TO RETURN', this.canvas.width / 2, 550);
        
        this.ctx.textAlign = 'left';
    }

    renderPixelArt() {
        // Simple tetromino shapes as decoration
        const shapes = [
            { x: 100, y: 400, color: '#FF0000', blocks: [[1,1,0],[0,1,1]] },
            { x: 650, y: 350, color: '#00FFFF', blocks: [[1,1,1,1]] },
            { x: 150, y: 200, color: '#FFFF00', blocks: [[1,1],[1,1]] },
            { x: 600, y: 450, color: '#800080', blocks: [[0,1,0],[1,1,1]] }
        ];
        
        const blockSize = 20;
        
        for (const shape of shapes) {
            this.ctx.fillStyle = shape.color;
            for (let row = 0; row < shape.blocks.length; row++) {
                for (let col = 0; col < shape.blocks[row].length; col++) {
                    if (shape.blocks[row][col]) {
                        this.ctx.fillRect(
                            shape.x + col * blockSize,
                            shape.y + row * blockSize,
                            blockSize - 2,
                            blockSize - 2
                        );
                    }
                }
            }
        }
    }

    reset() {
        this.selectedIndex = 0;
        this.currentScreen = 'main';
    }
}