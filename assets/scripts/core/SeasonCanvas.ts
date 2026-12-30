import { PAINTINGS } from './SeasonData';
import { NAP } from './NapData';
import { Region } from './Levels';
import { HEX, RECIPES } from './Palette';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const PALETTE_BYTES = 768;

// Build once per picture, never per animation frame. Lift and darken all three
// channels together so highlights and shadows stay in the same pigment family.
function tones(region: Region): Uint8Array {
    const hex = region.recipe ? RECIPES[region.recipe].hex : HEX[region.color];
    const rgb = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    const ramp = new Uint8Array(256 * 3);
    const mid = rgb[0]*.25 + rgb[1]*.55 + rgb[2]*.20;
    for (let i=0;i<256;i++) {
        const shade = .27 + .73 * Math.min(1,i/mid);
        const light = .62 * Math.max(0,(i-mid)/(255-mid));
        rgb.forEach((value,k)=>{ ramp[i*3+k] = Math.round(value*shade+(255-value)*light); });
    }
    return ramp;
}

export function pixels(encoded: string): Uint8Array {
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
    private readonly mold: Uint8Array;
    private readonly targetCells: number;
    private readonly buffer: Uint8Array;

    static forRegions(regions: readonly Region[], width: number, height: number): SeasonCanvas | undefined {
        const key = regions[0]?.artwork ?? regions.map(region => region.id).join(',');
        const encoded = key === 'nap' ? NAP : PAINTINGS[key];
        if (encoded) return new SeasonCanvas(pixels(encoded), width, height, regions);
    }

    private constructor(data: Uint8Array, private readonly cellsWide: number, cellsHigh: number, regions: readonly Region[]) {
        const ramps = regions.map(tones);
        const nap = regions[0]?.artwork === 'nap';
        const cells = cellsWide * cellsHigh;
        this.mask = data.slice(PALETTE_BYTES, PALETTE_BYTES + cells);
        this.width = cellsWide * 2;
        this.height = cellsHigh * 2;
        this.color = new Uint8Array(this.width * this.height * 4);
        this.outline = new Uint8Array(this.color.length);
        this.mold = new Uint8Array(this.color.length);
        this.targetCells = this.mask.reduce((n,id) => n + Number(id > 0),0);
        this.buffer = new Uint8Array(this.color.length);
        for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
            const at = y * this.width + x;
            const cell = (y >> 1) * cellsWide + (x >> 1);
            const id = this.mask[cell];
            const edge = ((x & 1) === 0 && x > 0 && this.mask[cell - 1] !== id) ||
                ((y & 1) === 0 && y > 0 && this.mask[cell - cellsWide] !== id);
            const pigment = data[PALETTE_BYTES + cells + at] * 3;
            const luminance = data[pigment] * .25 + data[pigment + 1] * .55 + data[pigment + 2] * .2;
            const light = (luminance - 164) * (nap ? .23 : .36);
            const lip = ((x & 1) && x+1 < this.width && this.mask[cell+1] !== id) ||
                ((y & 1) && y+1 < this.height && this.mask[cell+cellsWide] !== id);
            const tone = Math.min(255, 228 + light - (edge ? 42 : 0) + (lip ? 24 : 0));
            const p = at * 4;
            const depth = Math.round(Math.max(0, Math.min(255, luminance +
                12 * (.5 - y / this.height) - (edge ? 9 : 0) + (lip ? 7 : 0))));
            // Mask zero is preprinted scenery. Only the target pigments
            // start unfilled, with a faint wash to indicate the sand color.
            // The nap atlas uses four 64-tone bands. Ivory cloud highlights are part of sky.
            const band = Math.floor(pigment / 192);
            const local = nap && (band + 1 === id || (id === 1 && band === 3));
            for (let channel = 0; channel < 3; channel++) {
                const ink = local ? data[pigment+channel] : id ? ramps[id-1][depth*3+channel] :
                    Math.round(data[pigment+channel]*.82 + luminance*.18);
                this.color[p+channel] = ink;
                // The printed landscape gains pigment as the player fills the mold.
                const slope = x && y ? (this.mold[p-4] - this.mold[p-4*this.width]) * .12 : 0;
                const ivory = tone + (channel === 0 ? 13 : channel === 1 ? 2 : -17) + slope;
                this.mold[p+channel] = Math.max(0, Math.min(255, ivory * .88 + ink * .12));
                this.outline[p + channel] = id ? tone * .77 + ink * .23 : ink;
            }
            this.color[p + 3] = this.outline[p + 3] = 255;
        }
    }

    render(sand: Uint8Array, relief = false, hiddenAfter = Infinity): Uint8Array {
        const output = this.buffer;
        let occupied = 0;
        if (relief) for (let i=0; i<sand.length; i++) occupied += sand[i];
        const progress = relief && this.targetCells ? Math.min(1, occupied / this.targetCells) : 1;
        for (let y = 0; y < this.height; y++) {
            const row = (y >> 1) * this.cellsWide;
            for (let x = 0; x < this.width; x++) {
                const cell = row + (x >> 1);
                const sample = sand[cell] ? this.color : this.outline;
                const at = (y * this.width + x) * 4;
                if (this.mask[cell] > hiddenAfter) {
                    const paper = 226 + (cell*13+at)%11;
                    output[at]=paper; output[at+1]=paper-14; output[at+2]=paper-39; output[at+3]=255;
                    continue;
                }
                if (relief && !sand[cell]) {
                    // Only non-playable scenery follows overall progress. Locked areas stay ivory.
                    const amount = this.mask[cell] ? 0 : progress;
                    for (let k=at; k<at+3; k++) output[k] = this.mold[k] + (this.color[k]-this.mold[k])*amount;
                    output[at+3] = 255;
                    continue;
                }
                output[at] = sample[at];
                output[at + 1] = sample[at + 1];
                output[at + 2] = sample[at + 2];
                output[at + 3] = 255;
                if (relief && sand[cell]) {
                    // Only shade exposed slopes. Flat sand keeps the original pigment.
                    const left = x < 2 || !sand[cell-1], right = x >= this.width-2 || !sand[cell+1];
                    const light = Number(left)+Number(!sand[cell-this.cellsWide]);
                    const shade = Number(right)+Number(!sand[cell+this.cellsWide]);
                    if (light !== shade) for (let k=0;k<3;k++) {
                        const value = sample[at+k];
                        output[at+k] = light>shade ? value+(255-value)*.115 : value*.85;
                    }
                }
            }
        }
        return output;
    }
}
