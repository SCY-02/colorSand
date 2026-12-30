import { INFECT_PRIORITY, mix, quantities, Sand } from './Palette';
import { Random } from './Random';

export type Special = 'row' | 'column' | 'cross' | 'burst' | 'rainbow';
export interface Tile { color: Sand; innerColor?: Sand; special?: Special; charge?: number }
export type Grid = readonly Tile[];
export interface BoardConfig {
    columns: number;
    rows: number;
    weights: readonly number[];
    infection: boolean;
    directional?: boolean;
    specials: boolean;
}
export interface Line { cells: number[]; axis: 'row' | 'column' | 'square' }
export interface Move { a: number; b: number }
export interface Field { guard?: Sand; vines?: readonly number[]; light?: number; fresh?: ReadonlySet<Tile> }
export interface Infection { at: number; from: number; color: Sand }
export interface Resolution {
    removed: number[];
    units: number[];
    infections: Infection[];
    creations: { at: number; kind: Special }[];
}
export interface Fall { from: number; to: number; distance: number }

export class Board {
    readonly count: number;

    constructor(readonly config: BoardConfig) {
        this.count = config.columns * config.rows;
        if (!Number.isInteger(config.columns) || !Number.isInteger(config.rows) || config.columns < 3 || config.rows < 3 ||
            config.weights.length > 6 || config.weights.some(w => !Number.isFinite(w) || w < 0) ||
            config.weights.filter(w => w > 0).length < 3) {
            throw new Error('棋盘至少 3×3，生成池至少包含三色');
        }
    }

    neighbors(at: number): number[] {
        if (!Number.isInteger(at) || at < 0 || at >= this.count) return [];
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
        if (this.config.specials) {
            const read = (i: number) => grid[i].color;
            for (let y = 0; y < rows - 1; y++) for (let x = 0; x < columns - 1; x++) {
                const i = y * columns + x;
                if (this.square(i, read)) result.push({ axis: 'square', cells: [i,i+1,i+columns,i+columns+1] });
            }
        }
        return result;
    }

    private square(i: number, read: (at: number) => Sand): boolean {
        const below = i + this.config.columns, c = read(i);
        return c === read(i+1) && c === read(below) && c === read(below+1);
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
                if (grid[a].special === 'rainbow' || grid[b].special === 'rainbow' ||
                    (grid[a].color !== grid[b].color && (this.formsMatch(grid, a, b) || this.formsMatch(grid, b, a)))) moves.push({ a, b });
            }
        }
        return moves;
    }

    private formsMatch(grid: Grid, at: number, other: number): boolean {
        const { columns, rows } = this.config;
        const color = grid[other].color;
        const x = at % columns, y = Math.floor(at / columns);
        const read = (i: number) => i === at ? color : i === other ? grid[at].color : grid[i].color;
        const run = (position: number, end: number, stride: number) => {
            let count = 1;
            for (let i = 1; i <= 2 && position >= i && read(at - i * stride) === color; i++) count++;
            for (let i = 1; i <= 2 && position + i < end && read(at + i * stride) === color; i++) count++;
            return count >= 3;
        };
        if (run(x, columns, 1) || run(y, rows, columns)) return true;
        if (this.config.specials) {
            for (let iy = Math.max(0,y-1); iy <= Math.min(y,rows-2); iy++) {
                for (let ix = Math.max(0,x-1); ix <= Math.min(x,columns-2); ix++) {
                    if (this.square(iy * columns + ix, read)) return true;
                }
            }
        }
        return false;
    }

    resolve(grid: Grid, move?: Move, field: Field = {}): Resolution {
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
        const creations = this.config.specials && !rainbow.size ? this.specials(grid, lines, move, field.fresh) : [];
        if (field.light !== undefined && move && !rainbow.size && !creations.length) {
            const at = [...removed].find(i => !grid[i].special && Math.floor(i/this.config.columns) === field.light);
            if (at !== undefined) creations.push({at,kind:'rainbow'});
        }
        const protectedCells = new Set(creations.map(tile => tile.at));
        for (const at of protectedCells) removed.delete(at);
        const add = (at: number) => {
            if (!protectedCells.has(at)) removed.add(at);
        };
        const { columns, rows } = this.config;
        for (const at of removed) {
            const x = at % columns;
            const y = Math.floor(at / columns);
            switch (grid[at].special) {
                case 'cross':
                    for (let i = 0; i < columns; i++) add(y * columns + i);
                    for (let i = 0; i < rows; i++) add(i * columns + x);
                    break;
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
        const infections = !this.config.infection ? [] : this.config.directional
            ? this.spread(grid, removed, protectedCells, move, field)
            : this.infect(grid, removed, protectedCells);
        const ordered = [...removed].sort((a, b) => a - b);
        const units = quantities();
        for (const at of ordered) units[grid[at].color]++;
        return { removed: ordered, units, infections, creations };
    }

    private specials(grid: Grid, lines: Line[], move?: Move, fresh?: ReadonlySet<Tile>): Resolution['creations'] {
        const pending = new Set(lines);
        const creations: Resolution['creations'] = [];
        while (pending.size) {
            const first = pending.values().next().value!;
            const group = [first];
            pending.delete(first);
            const cells = new Set(first.cells);
            for (const line of group) {
                for (const next of pending) {
                    if (!next.cells.some(at => line.cells.includes(at))) continue;
                    next.cells.forEach(at => cells.add(at));
                    group.push(next);
                    pending.delete(next);
                }
            }
            const five = group.find(line => line.cells.length >= 5);
            const square = group.some(line => line.axis === 'square');
            const four = group.find(line => line.cells.length === 4 && line.axis !== 'square');
            // One reward per connected match. A five outranks a square.
            const pattern = five?.cells ?? (square || group.length > 1 ? [...cells] : four?.cells);
            if (!pattern) continue;
            const eligible = pattern.filter(at => !grid[at].special).sort((a, b) => a - b);
            const at = [move?.b, move?.a, ...eligible].find(index => index !== undefined && eligible.includes(index));
            const kind = five ? 'rainbow' : square ? 'cross' : group.length > 1 ? 'burst' : four?.axis;
            // Only refill-assisted cascades lose high-tier rewards.
            if (fresh && kind !== 'row' && kind !== 'column' && [...cells].some(i => fresh.has(grid[i]))) continue;
            if (at !== undefined && kind && kind !== 'square') creations.push({ at, kind });
        }
        return creations;
    }

    private spread(grid: Grid, removed: Set<number>, reserved: ReadonlySet<number>, move: Move | undefined, field: Field): Infection[] {
        if (!move) return [];
        const hits = new Map<number, Infection>();
        const ruptures: number[] = [];
        const offer = (from: number, at: number, primary: boolean) => {
            if (removed.has(at) || reserved.has(at) || grid[at].special ||
                field.guard === grid[at].color || field.vines?.includes(at)) return;
            if (primary && grid[at].charge === 3) {
                ruptures.push(at);
                return;
            }
            const prior = hits.get(at);
            const source = grid[from].color;
            if (prior && INFECT_PRIORITY.indexOf(grid[prior.from].color) <= INFECT_PRIORITY.indexOf(source)) return;
            hits.set(at,{at,from,color:mix(source,grid[at].color) ?? grid[at].color});
        };
        for (const from of removed) {
            const at = from + move.b - move.a;
            if (this.neighbors(from).includes(at)) offer(from,at,true);
        }
        // Only the original wave can rupture a tile. Count each actual removal once.
        for (const at of ruptures) removed.add(at);
        for (const from of ruptures) for (const at of this.neighbors(from)) offer(from,at,false);
        for (const from of this.brokenVines(field.vines,removed)) {
            for (const at of this.neighbors(from)) offer(from,at,false);
        }
        return [...hits.values()].sort((a,b)=>a.at-b.at);
    }

    brokenVines(vines: readonly number[] = [], removed: Set<number>): number[] {
        return vines.filter(i=>removed.has(i) || this.neighbors(i).some(at=>removed.has(at)));
    }

    private infect(grid: Grid, removed: Set<number>, reserved: ReadonlySet<number>): Infection[] {
        const targets = new Map<number, Map<Sand, number[]>>();
        for (const from of removed) {
            const source = grid[from].color;
            for (const at of this.neighbors(from)) {
                if (removed.has(at) || reserved.has(at)) continue;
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
        for (const { at, color } of result.infections) {
            next[at] = { ...next[at], color };
            if (this.config.directional) next[at].charge = Math.min(3,(grid[at].charge ?? 1)+1);
        }
        for (const { at, kind } of result.creations) {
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
                const inner = grid[from].innerColor;
                if (holes.has(from) && inner === undefined) continue;
                const to = dest * columns + x;
                next[to] = holes.has(from) ? { color: inner! } : grid[from];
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
        // Check the final geometry, including both sides of gaps and 2×2 matches.
        // One weighted retry leaves occasional lucky drops possible.
        for (const { from, to } of falls) {
            if (from < 0 && this.formsMatch(next, to, to) && random.next() < .75) {
                next[to] = this.tile(random, [next[to].color]);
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
                grid.push(this.tile(random, this.excluded(grid, at)));
            }
            if (this.legal(grid).length) return grid;
        }
        const available = this.config.weights.flatMap((weight, color) => weight > 0 ? [color] : []);
        const pattern = [0, 1, 0, 1, 0, 2, 2, 1, 0];
        const grid: Tile[] = [];
        for (let at = 0; at < this.count; at++) {
            const x = at % columns, y = Math.floor(at / columns);
            grid.push(x < 3 && y < 3 ? { color: available[pattern[y * 3 + x]] } : this.tile(random, this.excluded(grid, at)));
        }
        return grid;
    }

    shuffle(grid: Grid, random: Random): Tile[] {
        const next = grid.slice();
        const permute = (tiles: Tile[]) => {
            for (let i = tiles.length - 1; i > 0; i--) {
                const j = random.int(i + 1);
                [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
            }
        };
        for (let attempt = 0; attempt < 40; attempt++) {
            permute(next);
            if (!this.lines(next).length && this.legal(next).length) return next;
        }
        for (let attempt = 0; attempt < 120; attempt++) {
            permute(next);
            const bins: Tile[][] = Array.from({ length: 6 }, () => []);
            for (const tile of next) bins[tile.color].push(tile);
            const stable: Tile[] = [];
            for (let at = 0; at < this.count; at++) {
                const blocked = this.excluded(stable, at);
                const available = bins.filter((bin, color) => bin.length > 0 && !blocked.includes(color));
                const weight = available.reduce((sum, bin) => sum + bin.length ** 2, 0);
                if (weight === 0) break;
                let n = random.int(weight);
                const bin = available.find(bin => (n -= bin.length ** 2) < 0)!;
                stable.push(bin.pop()!);
            }
            if (stable.length === this.count && this.legal(stable).length) return stable;
        }
        // Recover from a degenerate inventory without leaving the board locked.
        const fresh = this.generate(random);
        grid.filter(tile => tile.special || tile.innerColor !== undefined).forEach((tile, index) => {
            fresh[index] = { ...tile, color: fresh[index].color };
        });
        return fresh;
    }

    private excluded(grid: Grid, at: number): Sand[] {
        const { columns } = this.config;
        const colors: Sand[] = [];
        if (this.config.specials && at >= columns && at % columns > 0 &&
            grid[at-1].color === grid[at-columns].color && grid[at-1].color === grid[at-columns-1].color) {
            colors.push(grid[at-1].color);
        }
        if (at % columns >= 2 && grid[at - 1].color === grid[at - 2].color) colors.push(grid[at - 1].color);
        if (at >= 2 * columns && grid[at - columns].color === grid[at - 2 * columns].color) colors.push(grid[at - columns].color);
        return colors;
    }
}
