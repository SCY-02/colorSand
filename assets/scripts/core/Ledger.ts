import { Region } from './Levels';
import { COLORS, quantities, RECIPES, Recipe, Sand } from './Palette';

export interface LedgerState {
    filled: number[];
    stored: number[];
    produced: number[];
    pending: number[];
    overflow: number[];
    stage: number;
}
export interface Deposit { region: number; color: Sand; count: number; release: boolean; recipe?: Recipe }

export class Ledger {
    readonly total: number;
    readonly stageCount: number;
    state: LedgerState;

    constructor(readonly regions: readonly Region[], state?: LedgerState) {
        for (const r of regions) if (r.recipe && (r.units % 2 || r.color !== RECIPES[r.recipe].first)) {
            throw new Error('调色区域需要偶数份且主色必须符合配方');
        }
        this.total = regions.reduce((sum, region) => sum + region.units, 0);
        this.stageCount = Math.max(...regions.map(region => region.stage)) + 1;
        this.state = state ?? {
            filled: regions.map(() => 0), stored: quantities(), produced: quantities(),
            pending: quantities(), overflow: quantities(), stage: 0,
        };
    }

    get complete(): boolean { return this.state.stage >= this.stageCount; }
    get progress(): number { return this.state.filled.reduce((sum, n) => sum + n, 0) / this.total; }

    snapshot(): LedgerState {
        const s = this.state;
        return { filled: s.filled.slice(), stored: s.stored.slice(), produced: s.produced.slice(),
            pending: s.pending.slice(), overflow: s.overflow.slice(), stage: s.stage };
    }

    accept(units: readonly number[]): void {
        for (const color of COLORS) {
            if (!Number.isSafeInteger(units[color]) || units[color] < 0) throw new Error('非法砂量');
        }
        for (const color of COLORS) {
            this.state.produced[color] += units[color];
            this.state.pending[color] += units[color];
        }
        this.assert();
    }

    settle(priority = 0): Deposit[] {
        const s = this.state;
        const deposits: Deposit[] = [];
        while (!this.complete) {
            this.regions.forEach((_, offset) => {
                const index = (offset + priority) % this.regions.length;
                const region = this.regions[index];
                if (region.stage > s.stage) return;
                const color = region.color;
                const remaining = region.units - s.filled[index];
                if (region.recipe) {
                    const { first, second } = RECIPES[region.recipe];
                    const pairs = Math.min(remaining / 2, s.pending[first] + s.stored[first], s.pending[second] + s.stored[second]);
                    if (!pairs) return;
                    for (const source of [first, second]) {
                        const fresh = Math.min(pairs, s.pending[source]);
                        s.pending[source] -= fresh;
                        s.stored[source] -= pairs - fresh;
                    }
                    s.filled[index] += pairs * 2;
                    deposits.push({region:index, color, count:pairs * 2, release:true, recipe:region.recipe});
                    return;
                }
                const direct = Math.min(remaining, s.pending[color]);
                const stored = Math.min(remaining - direct, s.stored[color]);
                if (direct) deposits.push({ region: index, color, count: direct, release: false });
                if (stored) deposits.push({ region: index, color, count: stored, release: true });
                s.pending[color] -= direct;
                s.stored[color] -= stored;
                s.filled[index] += direct + stored;
            });
            if (this.regions.some((region, index) => region.stage === s.stage && s.filled[index] < region.units)) {
                this.storePending();
                this.assert();
                return deposits;
            }
            // Future-stage sand already collected during this wave is released from its jar.
            if (s.stage + 1 < this.stageCount) this.storePending();
            s.stage++;
        }
        this.storePending();
        this.assert();
        return deposits;
    }

    private storePending(): void {
        for (const color of COLORS) {
            const total = this.state.stored[color] + this.state.pending[color];
            const capacity = this.regions.some(r=>(r.color===color || (r.recipe && RECIPES[r.recipe].second===color)) && r.stage>this.state.stage) ? 5 : Infinity;
            this.state.stored[color] = Math.min(capacity,total);
            this.state.overflow[color] += total-this.state.stored[color];
            this.state.pending[color] = 0;
        }
    }

    consumed(): number[] {
        const used = quantities();
        this.regions.forEach((region, index) => {
            const amount = this.state.filled[index];
            if (region.recipe) {
                used[region.color] += amount / 2;
                used[RECIPES[region.recipe].second] += amount / 2;
            } else used[region.color] += amount;
        });
        return used;
    }

    assert(): void {
        const { filled, produced, pending, overflow, stored } = this.state;
        const valid = (n: number) => Number.isSafeInteger(n) && n >= 0;
        const used = this.consumed();
        if (filled.some((n, i) => !valid(n) || n > this.regions[i].units) || COLORS.some(
            c => ![produced[c], pending[c], overflow[c], stored[c]].every(valid) ||
                produced[c] !== used[c] + pending[c] + overflow[c] + stored[c],
        )) throw new Error('彩砂账本未守恒');
    }
}
