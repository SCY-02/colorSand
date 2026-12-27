import { PAINTINGS } from './SeasonData';
import { Region } from './Levels';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const PALETTE_BYTES = 768;

function pixels(encoded: string): Uint8Array {
    const bytes = new Uint8Array(Math.floor(encoded.length * 3 / 4));
    let word = 0, bits = 0, target = 0;
    for (const char of encoded) {
        const digit = ALPHABET.indexOf(char);
        if (digit < 0) break;
        word = (word << 6) | digit;
        bits += 6;
        if (bits >= 8) bytes[target++] = word >> (bits -= 8);
    }
    return bytes;
}

export class SeasonCanvas {
    readonly mask: Uint8Array;
    readonly width: number;
    readonly height: number;
    readonly color: Uint8Array;
    readonly outline: Uint8Array;
    private readonly buffer: Uint8Array;

    static forRegions(regions: readonly Region[], width: number, height: number): SeasonCanvas | undefined {
        const encoded = PAINTINGS[regions.map(region => region.id).join(',')];
        if (encoded) return new SeasonCanvas(pixels(encoded), width, height);
    }

    private constructor(data: Uint8Array, private readonly cellsWide: number, cellsHigh: number) {
        const cells = cellsWide * cellsHigh;
        this.mask = data.slice(PALETTE_BYTES, PALETTE_BYTES + cells);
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
            const light = (data[pigment] * .25 + data[pigment + 1] * .55 + data[pigment + 2] * .2 - 164) * .36;
            const tone = Math.min(255, 228 + light - (edge ? 30 : 0));
            const p = at * 4;
            this.color[p] = data[pigment];
            this.color[p + 1] = data[pigment + 1];
            this.color[p + 2] = data[pigment + 2];
            // Mask zero is preprinted scenery. Only the target pigments
            // start unfilled, with a faint wash to indicate the sand color.
            for (let channel = 0; channel < 3; channel++) {
                const ink = this.color[p + channel];
                this.outline[p + channel] = id ? tone * .84 + ink * .16 : ink;
            }
            this.color[p + 3] = this.outline[p + 3] = 255;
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
