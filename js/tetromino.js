class Tetromino {
    static SHAPES = {
        I: [
            [0,0,0,0],
            [1,1,1,1],
            [0,0,0,0],
            [0,0,0,0]
        ],
        O: [
            [1,1],
            [1,1]
        ],
        T: [
            [0,1,0],
            [1,1,1],
            [0,0,0]
        ],
        S: [
            [0,1,1],
            [1,1,0],
            [0,0,0]
        ],
        Z: [
            [1,1,0],
            [0,1,1],
            [0,0,0]
        ],
        J: [
            [1,0,0],
            [1,1,1],
            [0,0,0]
        ],
        L: [
            [0,0,1],
            [1,1,1],
            [0,0,0]
        ]
    };

    static COLORS = {
        I: '#00FFFF',
        O: '#FFFF00',
        T: '#800080',
        S: '#00FF00',
        Z: '#FF0000',
        J: '#0000FF',
        L: '#FFA500'
    };

    static TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

    constructor(type, x = 0, y = 0) {
        this.type = type;
        this.shape = Tetromino.SHAPES[type];
        this.color = Tetromino.COLORS[type];
        this.x = x;
        this.y = y;
        this.rotation = 0;
    }

    rotate() {
        const rotated = [];
        const size = this.shape.length;
        
        for (let i = 0; i < size; i++) {
            rotated[i] = [];
            for (let j = 0; j < size; j++) {
                rotated[i][j] = this.shape[size - 1 - j][i];
            }
        }
        
        return rotated;
    }

    getRotatedShape() {
        let shape = this.shape;
        for (let i = 0; i < this.rotation; i++) {
            const rotated = [];
            const size = shape.length;
            
            for (let row = 0; row < size; row++) {
                rotated[row] = [];
                for (let col = 0; col < size; col++) {
                    rotated[row][col] = shape[size - 1 - col][row];
                }
            }
            shape = rotated;
        }
        return shape;
    }

    copy() {
        const copy = new Tetromino(this.type, this.x, this.y);
        copy.rotation = this.rotation;
        return copy;
    }
}

class TetrominoBag {
    constructor() {
        this.bag = [];
        this.refillBag();
    }

    refillBag() {
        this.bag = [...Tetromino.TYPES];
        // Fisher-Yates shuffle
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

/**
 * SynchronizedTetrominoBag - Deterministic version of TetrominoBag for multiplayer synchronization
 * Uses a seeded random number generator to ensure identical piece sequences across clients
 */
class SynchronizedTetrominoBag {
    constructor(seed) {
        this.bag = [];
        this.seededRandom = new SeededRandom(seed);
        this.originalSeed = seed;
        this.refillBag();
    }

    /**
     * Deterministic refill using seeded random number generator
     */
    refillBag() {
        this.bag = [...Tetromino.TYPES];
        // Fisher-Yates shuffle using seeded random
        for (let i = this.bag.length - 1; i > 0; i--) {
            const j = Math.floor(this.seededRandom.next() * (i + 1));
            [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
        }
    }

    /**
     * Get the next piece from the bag, refilling if necessary
     */
    getNext() {
        if (this.bag.length === 0) {
            this.refillBag();
        }
        return this.bag.pop();
    }

    /**
     * Reset the bag to initial state with the same or new seed
     */
    reset(newSeed) {
        const seedToUse = newSeed !== undefined ? newSeed : this.originalSeed;
        this.seededRandom.reset(seedToUse);
        this.originalSeed = seedToUse;
        this.bag = [];
        this.refillBag();
    }

    /**
     * Get the current seed being used
     */
    getSeed() {
        return this.originalSeed;
    }
}