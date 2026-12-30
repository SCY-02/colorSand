import { Board, Grid, Resolution, Tile } from './Board';
import { Ledger } from './Ledger';
import { Level } from './Levels';
import { quantities, RECIPES } from './Palette';

export function objectivesMet(level: Level, growth: number, vines: readonly number[]): boolean {
    return level.objectives?.every(goal => goal === 'bloom' ? growth >= 2 : vines.length === 0) ?? true;
}

export function grows(level: Level, growth: number, moved: Grid, result: Resolution): boolean {
    const garden = level.garden;
    return !!garden && growth < 2 && result.infections.some(hit =>
        garden.beds.includes(hit.at) && moved[hit.from].color === garden.dye);
}

// A region crosses its threshold only once, including deposits from storage.
export function awakenings(level: Level, before: readonly number[], after: readonly number[]) {
    return (level.mechanics?.abilities ?? []).filter(effect => {
        const i = level.regions.findIndex(r => r.id === effect.region);
        return i >= 0 && before[i] < level.regions[i].units && after[i] === level.regions[i].units;
    });
}

export function activate(grid: Tile[], effects: ReturnType<typeof awakenings>): void {
    for (const effect of effects) {
        const center = Math.floor(grid.length / 2);
        for (let n = 0; n < grid.length; n++) {
            const at = (center + n) % grid.length;
            if (grid[at].special) continue;
            grid[at] = { ...grid[at], special: effect.special };
            break;
        }
    }
}

export function previewEffects(board: Board, level: Level, ledger: Ledger, priority: number,
    growth: number, vines: readonly number[], moved: Grid, result: Resolution) {
    const projected = new Ledger(level.regions, ledger.snapshot());
    projected.accept(result.units);
    projected.settle(priority);
    return {
        moved, projected,
        grow: grows(level, growth, moved, result),
        broken: board.brokenVines(vines, new Set(result.removed)),
        abilities: awakenings(level, ledger.state.filled, projected.state.filled),
    };
}

export function evaluate(level: Level, ledger: Ledger, growth: number, moved: Grid,
    result: Resolution, effects: ReturnType<typeof previewEffects>): number {
    const before = ledger.state, after = effects.projected.state;
    const need = quantities();
    let painting = 0;
    level.regions.forEach((region, i) => {
        painting += after.filled[i] - before.filled[i];
        const left = region.units - after.filled[i];
        if (region.recipe) {
            need[region.color] += left / 2;
            need[RECIPES[region.recipe].second] += left / 2;
        } else need[region.color] += left;
    });
    const useful = (color: number) => need[color] > after.stored[color];
    const stored = need.reduce((n, amount, c) =>
        n + Math.max(0, Math.min(amount, after.stored[c]) - before.stored[c]), 0);
    const overflow = after.overflow.reduce((n, amount, c) => n + amount - before.overflow[c], 0);
    let infection = 0;
    for (const hit of result.infections) {
        const old = moved[hit.at].color;
        if (old === hit.color) continue;
        if (useful(hit.color)) infection += level.mechanics?.mixOnly?.includes(hit.color) ? 15 : 6;
        if (useful(old)) infection -= 2;
    }
    const layers = result.removed.filter(i => {
        const inner = moved[i].innerColor;
        return inner !== undefined && useful(inner);
    }).length;
    const garden = effects.grow ? (level.objectives?.includes('bloom') ? (growth ? 60 : 30) : 6) : 0;
    return painting * 10 + stored * 4 + infection + garden + effects.broken.length * 12 +
        effects.abilities.length * 35 + result.creations.length * 8 + layers * 6 - overflow * 5 +
        result.removed.length * .12;
}
