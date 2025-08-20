// Main entry point - handles multiplayer game mode transitions (Requirement 9.1, 9.2)
document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    
    // Disable image smoothing for pixel-perfect rendering (consistent visual style - Requirement 9.1)
    ctx.imageSmoothingEnabled = false;
    ctx.webkitImageSmoothingEnabled = false;
    ctx.mozImageSmoothingEnabled = false;
    ctx.msImageSmoothingEnabled = false;
    
    // Initialize scene manager with multiplayer integration
    const sceneManager = new SceneManager(canvas, ctx);
    
    // Handle page unload to ensure proper cleanup (Requirement 9.4)
    window.addEventListener('beforeunload', () => {
        // Clean up multiplayer resources when page is closed
        if (sceneManager.wsClient) {
            try {
                sceneManager.wsClient.disconnect();
            } catch (error) {
                console.error('Error during page unload cleanup:', error);
            }
        }
    });
    
    // Handle visibility change to pause game when tab is not active
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && sceneManager.currentScene === 'game' && sceneManager.game) {
            // Auto-pause when tab becomes hidden to preserve game state
            if (!sceneManager.game.gameOver && !sceneManager.game.paused) {
                sceneManager.game.paused = true;
            }
        }
    });
    
    // Start the game with integrated multiplayer support
    sceneManager.start();
    
    // Focus the canvas for keyboard input (preserve existing controls - Requirement 9.3)
    canvas.focus();
    canvas.tabIndex = 1;
    
    console.log('Tetris game initialized with multiplayer support');
});