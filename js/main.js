// Main entry point
document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    
    // Disable image smoothing for pixel-perfect rendering
    ctx.imageSmoothingEnabled = false;
    ctx.webkitImageSmoothingEnabled = false;
    ctx.mozImageSmoothingEnabled = false;
    ctx.msImageSmoothingEnabled = false;
    
    // Initialize scene manager
    const sceneManager = new SceneManager(canvas, ctx);
    
    // Start the game
    sceneManager.start();
    
    // Focus the canvas for keyboard input
    canvas.focus();
    canvas.tabIndex = 1;
});