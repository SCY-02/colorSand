import { INFECT_PRIORITY, mix, quantities, Sand } from './Palette';
import { Random } from './Random';

export type Special = 'row' | 'column' | 'burst' | 'rainbow';
export interface Tile { color: Sand; special?: Special }
export type Grid = readonly Tile[];
export interface BoardConfig {
    columns: number;
    rows: number;
    weights: readonly number[];
    infection: boolean;
    specials: boolean;
}
export interface Line { cells: number[]; axis: 'row' | 'column' }
export interface Move { a: number; b: number }
export interface Infection { at: number; from: number; color: Sand }
export interface Resolution {
    removed: number[];
    units: number[];
    infections: Infection[];
    creation?: { at: number; kind: Special };
}
export interface Fall { from: number; to: number; distance: number }

export class Board {
    readonly count: number;

    constructor(readonly config: BoardConfig) {
        this.count = config.columns * config.rows;
        if (config.columns < 3 || config.rows < 3 || config.weights.filter(w => w > 0).length < 3) {
            throw new Error('棋盘至少 3×3，生成池至少包含三色');
        }
    }

    neighbors(at: number): number[] {
        const { columns } = this.config;
        const result: number[] = [];
        if (at % columns > 0) result.push(at - 1);
        if (at % columns < columns - 1) result.push(at + 1);
        if (at >= columns) result.push(at - columns);
        if (at + columns < this.count) result.push(at + columns);
        return result;
    }

    lines(grid: Grid): Line[] {
        const { columns, rows } = this.config;
        const result: Line[] = [];
        const scan = (start: number, stride: number, length: number, axis: Line['axis']) => {
            for (let first = 0, end = 1; first < length; first = end, end++) {
                const color = grid[start + first * stride].color;
                while (end < length && grid[start + end * stride].color === color) end++;
                if (end - first >= 3) {
                    result.push({ axis, cells: Array.from({ length: end - first }, (_, k) => start + (first + k) * stride) });
                }
            }
        };
        for (let y = 0; y < rows; y++) scan(y * columns, 1, columns, 'row');
        for (let x = 0; x < columns; x++) scan(x, columns, rows, 'column');
        return result;
    }

    swapped(grid: Grid, { a, b }: Move): Tile[] {
        const copy = grid.slice();
        [copy[a], copy[b]] = [copy[b], copy[a]];
        return copy;
    }

    legal(grid: Grid): Move[] {
        const moves: Move[] = [];
        for (let a = 0; a < this.count; a++) {
            for (const b of this.neighbors(a)) {
                if (b <= a) continue;
                if (grid[a].special === 'rainbow' || grid[b].special === 'rainbow') moves.push({ a, b });
                else if (grid[a].color !== grid[b].color && this.lines(this.swapped(grid, { a, b })).length) moves.push({ a, b });
            }
        }
        return moves;
    }

    resolve(grid: Grid, move?: Move): Resolution {
        const lines = this.lines(grid);
        const removed = new Set(lines.flatMap(line => line.cells));
        const rainbow = new Map<number, Sand>();
        if (move) {
            for (const [at, other] of [[move.a, move.b], [move.b, move.a]]) {
                if (grid[at].special === 'rainbow') {
                    rainbow.set(at, grid[other].color);
                    removed.add(at);
                }
            }
        }
        let creation: Resolution['creation'];
        if (this.config.specials && !rainbow.size) {
            const five = lines.find(line => line.cells.length >= 5);
            const cross = lines.filter(line => line.axis === 'row').flatMap(line => line.cells.filter(
                at => lines.some(other => other.axis === 'column' && other.cells.includes(at))));
            const four = lines.find(line => line.cells.length === 4);
            const pattern = five?.cells ?? (cross.length ? cross : four?.cells);
            if (pattern) {
                const eligible = pattern.filter(at => !grid[at].special);
                const at = [move?.b, move?.a, ...eligible].find(index => index !== undefined && eligible.includes(index));
                if (at !== undefined) {
                    creation = { at, kind: five ? 'rainbow' : cross.length ? 'burst' : four!.axis };
                    removed.delete(at);
                }
            }
        }
        const add = (at: number) => {
            if (at !== creation?.at) removed.add(at);
        };
        const { columns, rows } = this.config;
        for (const at of removed) {
            const x = at % columns;
            const y = Math.floor(at / columns);
            switch (grid[at].special) {
                case 'row':
                    for (let i = 0; i < columns; i++) add(y * columns + i);
                    break;
                case 'column':
                    for (let i = 0; i < rows; i++) add(i * columns + x);
                    break;
                case 'burst':
                    for (let iy = Math.max(0, y - 1); iy <= Math.min(rows - 1, y + 1); iy++) {
                        for (let ix = Math.max(0, x - 1); ix <= Math.min(columns - 1, x + 1); ix++) add(iy * columns + ix);
                    }
                    break;
                case 'rainbow': {
                    const target = rainbow.get(at) ?? grid[at].color;
                    grid.forEach((tile, index) => { if (tile.color === target) add(index); });
                    break;
                }
            }
        }
        const ordered = [...removed].sort((a, b) => a - b);
        const units = quantities();
        for (const at of ordered) units[grid[at].color]++;
        const infections = this.config.infection ? this.infect(grid, removed, creation?.at) : [];
        return { removed: ordered, units, infections, creation };
    }

    private infect(grid: Grid, removed: Set<number>, reserved?: number): Infection[] {
        const targets = new Map<number, Map<Sand, number[]>>();
        for (const from of removed) {
            const source = grid[from].color;
            for (const at of this.neighbors(from)) {
                if (removed.has(at) || at === reserved) continue;
                const color = mix(source, grid[at].color);
                if (color === undefined || color === grid[at].color) continue;
                if (!targets.has(at)) targets.set(at, new Map());
                const votes = targets.get(at)!;
                if (!votes.has(source)) votes.set(source, []);
                votes.get(source)!.push(from);
            }
        }
        return [...targets.keys()].sort((a, b) => a - b).map(at => {
            const votes = targets.get(at)!;
            let best: Sand | undefined;
            for (const color of INFECT_PRIORITY) {
                if (votes.has(color) && (best === undefined || votes.get(color)!.length > votes.get(best)!.length)) best = color;
            }
            return { at, from: Math.min(...votes.get(best!)!), color: mix(best!, grid[at].color)! };
        });
    }

    afterInfection(grid: Grid, result: Resolution): Tile[] {
        const next = grid.slice();
        for (const { at, color } of result.infections) next[at] = { ...next[at], color };
        if (result.creation) {
            const { at, kind } = result.creation;
            next[at] = { ...next[at], special: kind };
        }
        return next;
    }

    fall(grid: Grid, removed: readonly number[], random: Random): { grid: Tile[]; falls: Fall[] } {
        const next = grid.slice();
        const holes = new Set(removed);
        const falls: Fall[] = [];
        const { columns, rows } = this.config;
        for (let x = 0; x < columns; x++) {
            let dest = rows - 1;
            for (let y = rows - 1; y >= 0; y--) {
                const from = y * columns + x;
                if (holes.has(from)) continue;
                const to = dest * columns + x;
                next[to] = grid[from];
                if (from !== to) falls.push({ from, to, distance: dest - y });
                dest--;
            }
            const distance = dest + 1;
            for (; dest >= 0; dest--) {
                const to = dest * columns + x;
                next[to] = this.tile(random);
                falls.push({ from: -1, to, distance });
            }
        }
        return { grid: next, falls };
    }

    private tile(random: Random, excluded: readonly Sand[] = []): Tile {
        const weights = this.config.weights;
        const total = weights.reduce((sum, w, c) => sum + (excluded.includes(c) ? 0 : w), 0);
        let roll = random.next() * total;
        for (let c = 0; c < weights.length; c++) {
            if (excluded.includes(c)) continue;
            roll -= weights[c];
            if (roll < 0) return { color: c };
        }
        throw new Error('颜色权重配置无效');
    }

    generate(random: Random): Tile[] {
        const { columns } = this.config;
        for (let attempt = 0; attempt < 300; attempt++) {
            const grid: Tile[] = [];
            for (let at = 0; at < this.count; at++) {
                const exclude: Sand[] = [];
                if (at % columns >= 2 && grid[at - 1].color === grid[at - 2].color) exclude.push(grid[at - 1].color);
                if (at >= 2 * columns && grid[at - columns].color === grid[at - 2 * columns].color) exclude.push(grid[at - columns].color);
                grid.push(this.tile(random, exclude));
            }
            if (this.legal(grid).length) return grid;
        }
        const available = this.config.weights.flatMap((weight, color) => weight > 0 ? [color] : []);
        const grid: Tile[] = Array.from({ length: this.count }, (_, at) =>
            ({ color: available[(at % columns + Math.floor(at / columns)) % 3] }));
        [0, 1, 2, columns, columns + 1, columns + 2, 2 * columns, 2 * columns + 1, 2 * columns + 2].forEach((at, i) => {
            grid[at] = { color: available[[0, 1, 0, 1, 0, 2, 2, 1, 0][i]] };
        });
        // Preserve the guaranteed move without introducing matches at the patch seam.
        if (this.lines(grid).length) {
            for (let at = 0; at < this.count; at++) {
                if (at % columns < 3 && at < 3 * columns) continue;
                const excluded: Sand[] = [];
                if (at % columns >= 2 && grid[at - 1].color === grid[at - 2].color) excluded.push(grid[at - 1].color);
                if (at >= 2 * columns && grid[at - columns].color === grid[at - 2 * columns].color) excluded.push(grid[at - columns].color);
                grid[at] = this.tile(random, excluded);
            }
        }
        return grid;
    }

    shuffle(grid: Grid, random: Random): Tile[] {
        const next = grid.slice();
        for (let attempt = 0; attempt < 180; attempt++) {
            for (let i = next.length - 1; i > 0; i--) {
                const j = random.int(i + 1);
                [next[i], next[j]] = [next[j], next[i]];
            }
            if (!this.lines(next).length && this.legal(next).length) return next;
        }
        const fresh = this.generate(random);
        grid.filter(tile => tile.special).forEach((tile, index) => { fresh[index] = { ...fresh[index], special: tile.special }; });
        return fresh;
    }
}
