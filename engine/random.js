// Seeded pseudo-random numbers (mulberry32). The generator state lives inside the world object,
// so a saved world replays deterministically.

export function nextRandom(world) {
    world.randomState = (world.randomState + 0x6D2B79F5) >>> 0;
    let mixedValue = world.randomState;
    mixedValue = Math.imul(mixedValue ^ (mixedValue >>> 15), mixedValue | 1);
    mixedValue ^= mixedValue + Math.imul(mixedValue ^ (mixedValue >>> 7), mixedValue | 61);
    return ((mixedValue ^ (mixedValue >>> 14)) >>> 0) / 4294967296;
}

export function randomChance(world, probability) {
    return nextRandom(world) < probability;
}

export function randomPick(world, items) {
    if (!items.length) return undefined;
    return items[Math.floor(nextRandom(world) * items.length)];
}

export function randomBetween(world, lowerBound, upperBound) {
    return lowerBound + (upperBound - lowerBound) * nextRandom(world);
}

// Picks an item with probability proportional to weightOf(item).
export function randomWeightedPick(world, items, weightOf) {
    let totalWeight = 0;
    for (const item of items) totalWeight += Math.max(0, weightOf(item));
    if (totalWeight <= 0) return undefined;
    let remainingWeight = nextRandom(world) * totalWeight;
    for (const item of items) {
        remainingWeight -= Math.max(0, weightOf(item));
        if (remainingWeight <= 0) return item;
    }
    return items[items.length - 1];
}

export function shuffleInPlace(world, items) {
    for (let index = items.length - 1; index > 0; index--) {
        const swapIndex = Math.floor(nextRandom(world) * (index + 1));
        const temporary = items[index];
        items[index] = items[swapIndex];
        items[swapIndex] = temporary;
    }
    return items;
}
