import { Region, Shape } from './Levels';
import { HEX } from './Palette';
import { Random } from './Random';
import { SeasonCanvas } from './SeasonCanvas';

export const ART_WIDTH = 240;
export const ART_HEIGHT = 160;
const MAX_ACTIVE_PER_REGION = 1024;
const W = ART_WIDTH;
const H = ART_HEIGHT;
const ell = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
    ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const polygon = (x: number, y: number, points: readonly number[]) => {
    let inside = false;
    for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const yi = points[i + 1];
        const yj = points[j + 1];
        if ((yi > y) !== (yj > y) && x < (points[j] - points[i]) * (y - yi) / (yj - yi) + points[i]) inside = !inside;
    }
    return inside;
};
const ears = [68, 68, 69, 25, 76, 24, 101, 43, 138, 43, 161, 24, 168, 25, 170, 68];
const innerLeft = [76, 45, 76, 30, 93, 43];
const innerRight = [146, 43, 163, 29, 163, 47];
const roof = [125, 98, 164, 62, 203, 98];
const tail = [68, 89, 34, 65, 45, 90, 34, 116];
const antlerLeft = [106, 62, 95, 51, 91, 32, 94, 30, 99, 44, 105, 43, 102, 34, 106, 32, 113, 49];
const antlerRight = [130, 49, 137, 31, 141, 34, 138, 44, 145, 43, 150, 29, 154, 31, 151, 51, 139, 62];
const petal = (x: number, y: number, cx: number, cy: number, size: number) => {
    if (Math.abs(x - cx) > size || Math.abs(y - cy) > size) return false;
    for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * .4;
        if (ell(x, y, cx + size * .55 * Math.sin(a), cy - size * .55 * Math.cos(a), size * .41, size * .44)) return true;
    }
    return false;
};
const garden = [[19, 126, 9], [47, 119, 11], [204, 127, 10], [224, 115, 8], [34, 144, 6], [190, 145, 7]];
const cloud = (x: number, y: number, cx: number, cy: number, s: number) =>
    ell(x, y, cx, cy, s, s * .30) || ell(x, y, cx - s * .25, cy - s * .25, s * .45, s * .55) ||
    ell(x, y, cx + s * .30, cy - s * .21, s * .36, s * .44);
const hills = (x: number) => 97 - 17 * Math.sin(x / 48) + 5 * Math.cos(x / 22);
const ORDER: Shape[] = ['sky', 'clouds', 'ground', 'water', 'sun', 'tree', 'house', 'deer', 'fish', 'cat', 'flowers', 'butterfly'];

function shape(id: Shape, x: number, y: number, single: boolean, cat: boolean, field: boolean, hasClouds: boolean): boolean {
    switch (id) {
        case 'sky': return hasClouds || (!cloud(x, y, 40, 40, 23) && !cloud(x, y, 153, 25, 15));
        case 'clouds': return cloud(x, y, 48, 50, 30) || cloud(x, y, 145, 41, 37) || cloud(x, y, 207, 70, 20);
        case 'sun': {
            const dx = x - (single ? 120 : 198);
            const dy = y - (single ? 80 : 32);
            const r = Math.hypot(dx, dy);
            const s = single ? 2.15 : 1;
            const spoke = Math.atan2(dy, dx) * 5 / Math.PI;
            return r < 17 * s || (r > 21 * s && r < 26 * s && Math.abs(spoke - Math.round(spoke)) < .115);
        }
        case 'ground': return y > hills(x);
        case 'water': return y > 88 + 7 * Math.sin(x / 26);
        case 'flowers': return !field
            ? petal(x, y, 113, 83, 42) || petal(x, y, 66, 120, 17) || petal(x, y, 175, 121, 22)
            : garden.some(([cx, cy, size]) => petal(x, y, cx, cy, size)) ||
              (cat && (ell(x, y, 118, 108, 28, 6) || polygon(x, y, [140, 106, 154, 105, 163, 121, 154, 124, 158, 138, 143, 130])));
        case 'cat': return polygon(x, y, ears) || ell(x, y, 118, 71, 53, 34) ||
            ell(x, y, 118, 119, 43, 27) || ell(x, y, 101, 141, 16, 8) || ell(x, y, 136, 141, 16, 8) ||
            (ell(x, y, 163, 114, 27, 25) && !ell(x, y, 156, 110, 24, 18));
        case 'butterfly': {
            const dx = (x - (cat ? 200 : field ? 137 : 164)) / (cat ? 1 : field ? 1.45 : 1.9);
            const dy = (y - (cat ? 81 : field ? 55 : 62)) / (cat ? 1 : field ? 1.45 : 1.9);
            return ell(Math.abs(dx), dy, 9, -6, 8, 10) || ell(Math.abs(dx), dy, 7, 7, 6, 7) || ell(dx, dy, 0, 0, 2.5, 11);
        }
        case 'tree': return ell(x, y, 99, 65, 37, 31) || ell(x, y, 123, 49, 33, 30) ||
            ell(x, y, 144, 69, 33, 26) || ell(x, y, 121, 80, 36, 24) || (x > 111 && x < 127 && y > 93 && y < 142);
        case 'fish': return ell(x, y, 125, 88, 57, 29) || polygon(x, y, tail) ||
            polygon(x, y, [91, 67, 109, 48, 132, 57, 143, 72, 122, 114, 107, 131, 94, 111]);
        case 'house': return polygon(x, y, roof) || (x > 134 && x < 194 && y > 95 && y < 138) ||
            (x > 178 && x < 185 && y > 69 && y < 86);
        case 'deer': return ell(x, y, 120, 74, 32, 24) || ell(x, y, 129, 110, 36, 21) ||
            polygon(x, y, antlerLeft) || polygon(x, y, antlerRight) ||
            (y > 115 && y < 144 && (Math.abs(x - 111) < 5 || Math.abs(x - 148) < 5)) ||
            ell(x, y, 92, 60, 13, 6) || ell(x, y, 147, 60, 13, 6);
    }
}

const pigment = HEX.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
const hash = (x: number, y: number) => ((Math.imul(x + 37, 374761393) ^ Math.imul(y + 19, 668265263)) >>> 19) % 24;
const EARTH = [158, 113, 74];
const CREAM = [251, 235, 203];
const INK = [109, 72, 54];

export class Artwork {
    readonly detailed?: SeasonCanvas;
    readonly mask = new Uint8Array(W * H);
    readonly sand = new Uint8Array(W * H);
    readonly pixels = new Uint8Array(W * H * 4);
    readonly base = new Uint8Array(W * H * 4);
    readonly tinted = new Uint8Array(W * H * 4);
    readonly order: number[][];
    readonly entries: number[][];
    private readonly active: Uint32Array[];
    private readonly activeCount: Uint16Array;
    readonly amounts: number[];
    private readonly random = new Random(2468);
    private readonly entryCursor: number[];
    private readonly baseCursor: number[];
    private readonly limit: number[];

    constructor(readonly regions: readonly Region[]) {
        this.detailed = SeasonCanvas.forRegions(regions, W, H);
        this.order = regions.map(() => []);
        this.entries = regions.map(() => []);
        this.active = regions.map(() => new Uint32Array(MAX_ACTIVE_PER_REGION));
        this.activeCount = new Uint16Array(regions.length);
        this.amounts = regions.map(() => 0);
        this.entryCursor = regions.map(() => 0);
        this.baseCursor = regions.map(() => 0);
        this.limit = regions.map(() => 0);
        const ordered = ORDER.flatMap(id => regions.flatMap((region, index) => region.id === id ? [index] : []));
        const cat = regions.some(region => region.id === 'cat');
        const field = regions.some(region => region.id === 'ground');
        const hasClouds = regions.some(region => region.id === 'clouds');
        if (this.detailed) this.mask.set(this.detailed.mask);
        else for (const i of ordered) {
            const id = regions[i].id;
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
                if (shape(id, x, y, regions.length === 1, cat, field, hasClouds)) this.mask[y * W + x] = i + 1;
            }
        }
        for (let i = 0; i < this.mask.length; i++) {
            const region = this.mask[i] - 1;
            const x = i % W;
            const y = Math.floor(i / W);
            const noise = hash(x, y) - 11;
            if (region >= 0) {
                this.order[region].push(i);
                if (y === 0 || this.mask[i - W] !== region + 1) this.entries[region].push(i);
            }
            if (this.detailed) {
                const at = (y * 2 * this.detailed.width + x * 2) * 4;
                this.base.set(this.detailed.outline.subarray(at, at + 4), i * 4);
                this.tinted.set(this.detailed.color.subarray(at, at + 4), i * 4);
                continue;
            }
            const edge = region >= 0 && ((x > 0 && this.mask[i - 1] !== region + 1) ||
                (x < W - 1 && this.mask[i + 1] !== region + 1) || (y > 0 && this.mask[i - W] !== region + 1) ||
                (y < H - 1 && this.mask[i + W] !== region + 1));
            const detail = region >= 0 ? this.detail(regions[region].id, x, y, cat, field) : undefined;
            const shade = region < 0 ? [246, 232, 207] : edge ? [197, 169, 133] : [238, 221, 192];
            const color = region < 0 ? shade : detail ?? (edge ? pigment[regions[region].color].map(v => v * .71) : pigment[regions[region].color]);
            for (let c = 0; c < 3; c++) {
                this.base[i * 4 + c] = Math.max(0, Math.min(255, (detail ? shade[c] * .82 + detail[c] * .18 : shade[c]) + noise * .6));
                this.tinted[i * 4 + c] = Math.max(0, Math.min(255, color[c] + noise + 8 - y * .075));
            }
            this.base[i * 4 + 3] = this.tinted[i * 4 + 3] = 255;
        }
        // Keep the same settled contour after a redraw or undo. Only the fill order
        // changes, never the region mask or the number of grains.
        const ridge = regions[0]?.artwork === 'nap' ?
            Array.from({length: W}, (_,x) => 4*Math.sin(x/17) + 1.5*Math.sin(x/7)) : undefined;
        const depth = (i: number) => Math.floor(i / W) + (ridge ? ridge[i % W] + hash(i % W,i / W | 0)/18 : 0);
        for (const cells of this.order) cells.sort((a, b) => depth(b) - depth(a) ||
            hash(a % W, a / W | 0) - hash(b % W, b / W | 0));
        for (const entries of this.entries) {
            // Feed separated pockets in a reproducible order without a left-to-right bias.
            for (let i = entries.length - 1; i > 0; i--) {
                const k = this.random.int(i + 1);
                [entries[i], entries[k]] = [entries[k], entries[i]];
            }
        }
        this.pixels.set(this.base);
    }

    private detail(id: Shape, x: number, y: number, cat: boolean, field: boolean): number[] | undefined {
        if (id === 'cat') {
            if (ell(x, y, 94, 69, 3, 5) || ell(x, y, 142, 69, 3, 5) || ell(x, y, 118, 79, 3.4, 2.3)) return INK;
            const d = Math.abs(x - 118);
            if (d > 29 && d < 52 && (Math.abs(y - 81 + (d - 40) * .16) < .56 ||
                Math.abs(y - 87 - (d - 41) * .19) < .56)) return EARTH;
            if (d < 9 && Math.abs(y - 84 - 2 * Math.sin(d * .38)) < .7) return INK;
            if (polygon(x, y, innerLeft) || polygon(x, y, innerRight) || ell(x, y, 89, 80, 6, 2.7) || ell(x, y, 147, 80, 6, 2.7)) return [229, 139, 123];
            if (ell(x, y, 118, 85, 16, 8) || ell(x, y, 118, 126, 23, 15) || ell(x, y, 102, 142, 14, 5) || ell(x, y, 135, 142, 14, 5)) return CREAM;
            if (y < 58 && y > 46 && [108, 118, 128].some(cx => Math.abs(cx - x) < (58 - y) * .24)) return EARTH;
        }
        if (id === 'fish') {
            if (ell(x, y, 160, 81, 4.2, 5)) return INK;
            if (ell(x, y, 157, 96, 8, 3)) return CREAM;
            if (x < 142 && y > 66 && y < 109 && Math.abs((x + 4 * Math.sin(y * .2)) % 14) < 2) return [224, 124, 69];
        }
        if (id === 'house') {
            if (y < 98) return [205, 106, 81];
            if (x > 159 && x < 170 && y > 112) return EARTH;
            if ((Math.abs(x - 145) < 4 || Math.abs(x - 183) < 4) && y > 107 && y < 119) return CREAM;
        }
        if (id === 'deer') {
            if (ell(x, y, 106, 71, 3, 4) || ell(x, y, 133, 71, 3, 4) || ell(x, y, 119, 82, 4, 3)) return INK;
            if (ell(x, y, 119, 87, 14, 6) || ell(x, y, 129, 107, 4, 2) || ell(x, y, 142, 112, 4, 2)) return CREAM;
        }
        if (id === 'flowers' && [...garden, [113, 83, 28], [66, 120, 15], [175, 121, 18]]
            .some(([cx, cy, r]) => ell(x, y, cx, cy, r * .21, r * .21))) return [255, 210, 100];
        if (id === 'butterfly' && Math.abs(x - (cat ? 200 : field ? 137 : 164)) < (cat ? 2 : 3)) return INK;
        if (id === 'tree' && y > 93 && x > 111 && x < 127) return EARTH;
        if (id === 'tree' && y > 49 && y < 96 &&
            (Math.abs(x - 106 + (y - 70) * .2) < 1.2 || Math.abs(x - 141 + (y - 72) * .57) < 1.3)) return [117, 191, 127];
        if (id === 'ground' && (Math.abs((x + y * .47) % 29 - 16) < .8 ||
            Math.abs((x - y * .41) % 27 - 12) < 1.1) && (y + x * .31) % 22 > 18) return [112, 163, 95];
        if ((id === 'ground' || id === 'water') && Math.abs(y - (113 + (id === 'water' ? 4 : 9) * Math.sin(x / 39))) < 1.2) return id === 'ground' ? [156, 202, 116] : [192, 227, 236];
        return undefined;
    }

    target(region: number, fraction: number): void {
        this.limit[region] = Math.floor(this.order[region].length * Math.max(0, Math.min(1, fraction)));
    }

    reset(fractions: readonly number[]): void {
        this.sand.fill(0);
        this.pixels.set(this.base);
        for (let region = 0; region < this.order.length; region++) {
            this.activeCount[region] = 0;
            this.amounts[region] = 0;
            this.entryCursor[region] = 0;
            this.baseCursor[region] = 0;
            this.target(region, fractions[region]);
            this.complete(region);
        }
    }

    complete(region: number): void {
        for (const at of this.order[region]) {
            if (this.amounts[region] >= this.limit[region]) break;
            if (this.sand[at]) continue;
            this.deposit(region, at);
        }
    }

    step(): boolean {
        let changed = false;
        for (let region = 0; region < this.order.length; region++) {
            const left = this.limit[region] - this.amounts[region];
            let activeCount = this.activeCount[region];
            if (this.limit[region] === this.order[region].length && left <= 90) {
                if (!left && !activeCount) continue;
                this.complete(region);
                this.activeCount[region] = 0;
                changed = true;
                continue;
            }
            const active = this.active[region];
            const entries = this.entries[region];
            const steps = Math.min(left, 280);
            for (let n = 0; n < steps; n++) {
                const entry = entries[this.entryCursor[region]++ % entries.length];
                if (!this.sand[entry] && activeCount < active.length) {
                    this.deposit(region, entry);
                    active[activeCount++] = entry;
                    changed = true;
                } else {
                    // Feed obstructed or disconnected pockets along their lower contour.
                    const cells = this.order[region];
                    let cursor = this.baseCursor[region];
                    while (cursor < cells.length && this.sand[cells[cursor]]) cursor++;
                    if (cursor === cells.length) cursor = cells.findIndex(at => !this.sand[at]);
                    if (cursor >= 0) {
                        this.baseCursor[region] = cursor + 1;
                        this.deposit(region, cells[cursor]);
                        changed = true;
                    }
                }
            }
            for (let j = activeCount - 1; j >= 0; j--) {
                let at = active[j];
                const start = at;
                let resting = false;
                for (let drop = 0; drop < 8; drop++) {
                    const below = at + W;
                    const leftFirst = this.random.int(2) === 0;
                    const a = at % W > 0 ? below - 1 : -1;
                    const b = at % W < W - 1 ? below + 1 : -1;
                    const next = this.open(region, below) ? below :
                        this.open(region, leftFirst ? a : b) ? (leftFirst ? a : b) :
                        this.open(region, leftFirst ? b : a) ? (leftFirst ? b : a) : -1;
                    if (next < 0) {
                        active[j] = active[--activeCount];
                        resting = true;
                        break;
                    }
                    at = next;
                }
                if (at !== start) {
                    this.sand[start] = 0;
                    for (let c = 0; c < 3; c++) this.pixels[start * 4 + c] = this.base[start * 4 + c];
                    this.deposit(region, at, false);
                    if (!resting) active[j] = at;
                    changed = true;
                }
            }
            this.activeCount[region] = activeCount;
        }
        return changed;
    }

    private open(region: number, at: number): boolean { return this.mask[at] === region + 1 && !this.sand[at]; }

    private deposit(region: number, at: number, increment = true): void {
        this.sand[at] = 1;
        const p = at * 4;
        for (let c = 0; c < 3; c++) this.pixels[p + c] = this.tinted[p + c];
        if (increment) this.amounts[region]++;
    }
}
