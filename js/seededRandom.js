/**
 * SeededRandom - A deterministic random number generator using Linear Congruential Generator (LCG)
 * This ensures identical random sequences when initialized with the same seed
 */
class SeededRandom {
    constructor(seed) {
        // Convert string seed to numeric seed using a simple hash function
        this.seed = typeof seed === 'string' ? this.hashCode(seed) : seed;
        // Ensure seed is positive and within 32-bit range
        this.seed = Math.abs(this.seed) % Math.pow(2, 32);
        // Avoid seed of 0 which can cause issues with LCG
        if (this.seed === 0) {
            this.seed = 1;
        }
    }

    /**
     * Simple hash function to convert string to numeric seed
     */
    hashCode(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }

    /**
     * Generate next random number using Linear Congruential Generator
     * Uses parameters from Numerical Recipes: a = 1664525, c = 1013904223
     * Returns a value between 0 and 1 (exclusive)
     */
    next() {
        // LCG formula: (a * seed + c) mod m
        this.seed = (this.seed * 1664525 + 1013904223) % Math.pow(2, 32);
        // Convert to 0-1 range
        return this.seed / Math.pow(2, 32);
    }

    /**
     * Generate random integer between min (inclusive) and max (exclusive)
     */
    nextInt(min, max) {
        return Math.floor(this.next() * (max - min)) + min;
    }

    /**
     * Reset the generator to its initial seed state
     */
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