import { CAT_CANVAS } from './CatCanvasData';
import { Region } from './Levels';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const REGIONS = ['sky', 'sun', 'ground', 'flowers', 'cat', 'butterfly'];
const PALETTE_BYTES = 768;
let decoded: Uint8Array | undefined;

function pixels(): Uint8Array {
    if (decoded) return decoded;
    const bytes = new Uint8Array(Math.floor(CAT_CANVAS.length * 3 / 4));
    let word = 0, bits = 0, target = 0;
    for (const char of CAT_CANVAS) {
        const digit = ALPHABET.indexOf(char);
        if (digit < 0) break;
        word = (word << 6) | digit;
        bits += 6;
        if (bits >= 8) bytes[target++] = word >> (bits -= 8);
    }
    return decoded = bytes;
}

export class CatCanvas {
    readonly mask: Uint8Array;
    readonly width: number;
    readonly height: number;
    readonly color: Uint8Array;
    readonly outline: Uint8Array;
    private readonly buffer: Uint8Array;

    static forRegions(regions: readonly Region[], width: number, height: number): CatCanvas | undefined {
        if (regions.length !== REGIONS.length || !REGIONS.every(id => regions.some(region => region.id === id))) return;
        return new CatCanvas(regions, width, height);
    }

    private constructor(regions: readonly Region[], private readonly cellsWide: number, cellsHigh: number) {
        const data = pixels();
        const cells = cellsWide * cellsHigh;
        const map = [0, ...REGIONS.map(id => regions.findIndex(region => region.id === id) + 1)];
        this.mask = data.slice(PALETTE_BYTES, PALETTE_BYTES + cells).map(id => map[id]);
        this.width = cellsWide * 2;
        this.height = cellsHigh * 2;
        this.color = new Uint8Array(this.width * this.height * 4);
        this.outline = new Uint8Array(this.color.length);
        this.buffer = new Uint8Array(this.color.length);
        for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
            const at = y * this.width + x;
            const cell = (y >> 1) * cellsWide + (x >> 1);
            const id = this.mask[cell];
            const edge = ((x & 1) === 0 && x > 0 && this.mask[cell - 1] !== id) ||
                ((y & 1) === 0 && y > 0 && this.mask[cell - cellsWide] !== id);
            const pigment = data[PALETTE_BYTES + cells + at] * 3;
            const light = (data[pigment] * .25 + data[pigment + 1] * .55 + data[pigment + 2] * .2 - 164) * .23;
            const shade = edge ? 46 : 0;
            this.color.set([data[pigment], data[pigment + 1], data[pigment + 2], 255], at * 4);
            this.outline.set([238 + light - shade, 218 + light - shade, 181 + light - shade, 255], at * 4);
        }
    }

    render(sand: Uint8Array): Uint8Array {
        const output = this.buffer;
        for (let y = 0; y < this.height; y++) {
            const row = (y >> 1) * this.cellsWide;
            for (let x = 0; x < this.width; x++) {
                const sample = sand[row + (x >> 1)] ? this.color : this.outline;
                const at = (y * this.width + x) * 4;
                output[at] = sample[at];
                output[at + 1] = sample[at + 1];
                output[at + 2] = sample[at + 2];
                output[at + 3] = 255;
            }
        }
        return output;
    }
}
