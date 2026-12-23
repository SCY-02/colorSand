// Export the exact runtime partition; never infer masks from independently drawn art.
const { Artwork, ART_WIDTH, ART_HEIGHT } = require('../.test-output/core/Artwork.js');
const { LEVELS } = require('../.test-output/core/Levels.js');
const { mkdirSync, writeFileSync } = require('node:fs');
mkdirSync('art/source/paintings', { recursive: true });
for (const level of LEVELS) {
    const art = new Artwork(level.regions);
    const detailed = art.detailed;
    const width = detailed?.width ?? ART_WIDTH;
    const height = detailed?.height ?? ART_HEIGHT;
    const mask = detailed ? Array.from({ length: width * height }, (_, i) =>
        art.mask[(Math.floor(i / width) >> 1) * ART_WIDTH + ((i % width) >> 1)]) : [...art.mask];
    writeFileSync(`art/source/paintings/level-${level.id}.json`, JSON.stringify({
        level, width, height, mask,
        base: [...(detailed?.outline ?? art.base)], color: [...(detailed?.color ?? art.tinted)],
    }));
}
