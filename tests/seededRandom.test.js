import { describe, it, expect, beforeEach } from 'vitest';

// Inline the classes for testing since they're browser-focused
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

    nextInt(min, max) {
        return Math.floor(this.next() * (max - min)) + min;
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

    reset(newSeed) {
        const seedToUse = newSeed !== undefined ? newSeed : this.originalSeed;
        this.seededRandom.reset(seedToUse);
        this.originalSeed = seedToUse;
        this.bag = [];
        this.refillBag();
    }

    getSeed() {
        return this.originalSeed;
    }
}

describe('SeededRandom', () => {
    let seededRandom;

    beforeEach(() => {
        seededRandom = new SeededRandom('test-seed');
    });

    it('should create a SeededRandom instance with string seed', () => {
        expect(seededRandom).toBeInstanceOf(SeededRandom);
        expect(seededRandom.seed).toBeGreaterThan(0);
    });

    it('should create a SeededRandom instance with numeric seed', () => {
        const numericSeeded = new SeededRandom(12345);
        expect(numericSeeded).toBeInstanceOf(SeededRandom);
        expect(numericSeeded.seed).toBe(12345);
    });

    it('should generate deterministic sequences with same seed', () => {
        const random1 = new SeededRandom('identical-seed');
        const random2 = new SeededRandom('identical-seed');

        const sequence1 = [];
        const sequence2 = [];

        for (let i = 0; i < 10; i++) {
            sequence1.push(random1.next());
            sequence2.push(random2.next());
        }

        expect(sequence1).toEqual(sequence2);
    });

    it('should generate different sequences with different seeds', () => {
        const random1 = new SeededRandom('seed-one');
        const random2 = new SeededRandom('seed-two');

        const sequence1 = [];
        const sequence2 = [];

        for (let i = 0; i < 10; i++) {
            sequence1.push(random1.next());
            sequence2.push(random2.next());
        }

        expect(sequence1).not.toEqual(sequence2);
    });

    it('should generate numbers between 0 and 1', () => {
        for (let i = 0; i < 100; i++) {
            const value = seededRandom.next();
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThan(1);
        }
    });

    it('should generate integers in specified range', () => {
        for (let i = 0; i < 100; i++) {
            const value = seededRandom.nextInt(5, 15);
            expect(value).toBeGreaterThanOrEqual(5);
            expect(value).toBeLessThan(15);
            expect(Number.isInteger(value)).toBe(true);
        }
    });

    it('should reset to initial state', () => {
        const initialSequence = [];
        const resetSequence = [];

        // Generate initial sequence
        for (let i = 0; i < 5; i++) {
            initialSequence.push(seededRandom.next());
        }

        // Reset and generate again
        seededRandom.reset('test-seed');
        for (let i = 0; i < 5; i++) {
            resetSequence.push(seededRandom.next());
        }

        expect(initialSequence).toEqual(resetSequence);
    });

    it('should handle zero seed correctly', () => {
        const zeroSeeded = new SeededRandom(0);
        expect(zeroSeeded.seed).toBe(1); // Should convert 0 to 1
        
        const value = zeroSeeded.next();
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
    });

    it('should hash string seeds consistently', () => {
        const random1 = new SeededRandom('consistent-string');
        const random2 = new SeededRandom('consistent-string');
        
        expect(random1.seed).toBe(random2.seed);
    });
});

describe('SynchronizedTetrominoBag', () => {
    let bag1, bag2;

    beforeEach(() => {
        bag1 = new SynchronizedTetrominoBag('test-seed');
        bag2 = new SynchronizedTetrominoBag('test-seed');
    });

    it('should create SynchronizedTetrominoBag instances', () => {
        expect(bag1).toBeInstanceOf(SynchronizedTetrominoBag);
    });

    it('should generate identical piece sequences with same seed (Requirement 4.3)', () => {
        const sequence1 = [];
        const sequence2 = [];

        // Generate 21 pieces (3 full bags) to test bag refilling
        for (let i = 0; i < 21; i++) {
            sequence1.push(bag1.getNext());
            sequence2.push(bag2.getNext());
        }

        expect(sequence1).toEqual(sequence2);
    });

    it('should generate different sequences with different seeds', () => {
        const differentBag = new SynchronizedTetrominoBag('different-seed');
        
        const sequence1 = [];
        const sequence2 = [];

        for (let i = 0; i < 14; i++) {
            sequence1.push(bag1.getNext());
            sequence2.push(differentBag.getNext());
        }

        expect(sequence1).not.toEqual(sequence2);
    });

    it('should contain all tetromino types in each bag', () => {
        const firstBag = [];
        
        // Get exactly 7 pieces (one full bag)
        for (let i = 0; i < 7; i++) {
            firstBag.push(bag1.getNext());
        }

        // Sort both arrays to compare content regardless of order
        const sortedBag = [...firstBag].sort();
        const sortedTypes = [...Tetromino.TYPES].sort();
        
        expect(sortedBag).toEqual(sortedTypes);
    });

    it('should refill bag deterministically (Requirement 4.4)', () => {
        // Get first 7 pieces
        const firstBag = [];
        for (let i = 0; i < 7; i++) {
            firstBag.push(bag1.getNext());
        }

        // Get next 7 pieces (should be a new bag)
        const secondBag = [];
        for (let i = 0; i < 7; i++) {
            secondBag.push(bag1.getNext());
        }

        // Both should contain all pieces but in potentially different order
        expect([...firstBag].sort()).toEqual([...Tetromino.TYPES].sort());
        expect([...secondBag].sort()).toEqual([...Tetromino.TYPES].sort());
        
        // Verify deterministic refill by comparing with another bag using same seed
        const bag3 = new SynchronizedTetrominoBag('test-seed');
        const thirdBag = [];
        
        // Skip first 7 pieces to get to second bag
        for (let i = 0; i < 7; i++) {
            bag3.getNext();
        }
        
        // Get second bag from bag3
        for (let i = 0; i < 7; i++) {
            thirdBag.push(bag3.getNext());
        }
        
        expect(secondBag).toEqual(thirdBag);
    });

    it('should reset to initial state', () => {
        const initialSequence = [];
        const resetSequence = [];

        // Generate initial sequence
        for (let i = 0; i < 10; i++) {
            initialSequence.push(bag1.getNext());
        }

        // Reset and generate again
        bag1.reset('test-seed');
        for (let i = 0; i < 10; i++) {
            resetSequence.push(bag1.getNext());
        }

        expect(initialSequence).toEqual(resetSequence);
    });

    it('should reset with new seed', () => {
        const originalSequence = [];
        const newSeedSequence = [];

        // Generate with original seed
        for (let i = 0; i < 7; i++) {
            originalSequence.push(bag1.getNext());
        }

        // Reset with new seed
        bag1.reset('new-seed');
        for (let i = 0; i < 7; i++) {
            newSeedSequence.push(bag1.getNext());
        }

        expect(originalSequence).not.toEqual(newSeedSequence);
    });

    it('should return the current seed', () => {
        expect(bag1.getSeed()).toBe('test-seed');
        
        bag1.reset('new-seed');
        expect(bag1.getSeed()).toBe('new-seed');
    });

    it('should maintain synchronization across multiple bag refills (Requirement 4.3, 4.4)', () => {
        const bag3 = new SynchronizedTetrominoBag('sync-test');
        const bag4 = new SynchronizedTetrominoBag('sync-test');

        const sequence1 = [];
        const sequence2 = [];

        // Generate 35 pieces (5 full bags) to test multiple refills
        for (let i = 0; i < 35; i++) {
            sequence1.push(bag3.getNext());
            sequence2.push(bag4.getNext());
        }

        expect(sequence1).toEqual(sequence2);
    });

    it('should handle edge cases with empty seed', () => {
        const emptyBag = new SynchronizedTetrominoBag('');
        expect(emptyBag.getSeed()).toBe('');
        
        const piece = emptyBag.getNext();
        expect(Tetromino.TYPES).toContain(piece);
    });

    it('should handle numeric seeds consistently', () => {
        const numericBag1 = new SynchronizedTetrominoBag(12345);
        const numericBag2 = new SynchronizedTetrominoBag(12345);
        
        const seq1 = [];
        const seq2 = [];
        
        for (let i = 0; i < 14; i++) {
            seq1.push(numericBag1.getNext());
            seq2.push(numericBag2.getNext());
        }
        
        expect(seq1).toEqual(seq2);
    });

    it('should maintain bag integrity after partial consumption', () => {
        // Consume 3 pieces from bag
        for (let i = 0; i < 3; i++) {
            bag1.getNext();
        }
        
        // Get remaining pieces
        const remaining = [];
        for (let i = 0; i < 4; i++) {
            remaining.push(bag1.getNext());
        }
        
        // Should have 4 unique pieces (no duplicates within same bag)
        const uniqueRemaining = [...new Set(remaining)];
        expect(uniqueRemaining.length).toBe(4);
        
        // Next piece should start a new bag
        const nextPiece = bag1.getNext();
        expect(Tetromino.TYPES).toContain(nextPiece);
    });
});