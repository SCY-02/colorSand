import { Board, Fall, Grid, Move, Resolution, Tile } from './Board';
import { Deposit, Ledger, LedgerState } from './Ledger';
import { Level, Tools } from './Levels';
import { Sand } from './Palette';
import { Random } from './Random';

interface Chase {
    target: Sand;
    streak: number;
    points: number;
}

export enum Phase {
    Init = '初始化', Ready = '等待操作', Swap = '交换动画', Match = '匹配检测', Infection = '侵染动画',
    Crumble = '消除动画', Sand = '砂粒结算', Gravity = '重力下落', Refill = '补充方块', Chain = '连锁检测',
    Painting = '画布结算', Won = '关卡胜利', Lost = '关卡失败', Paused = '暂停',
}
export interface Round {
    before: Grid;
    tinted: Grid;
    after: Grid;
    resolution: Resolution;
    falls: Fall[];
    deposits: Deposit[];
    ledger: LedgerState;
}
export interface Turn { initial: Grid; moved: Grid; valid: boolean; rounds: Round[]; shuffled: boolean }
export interface GameSnapshot {
    chase?: Chase;
    grid: Tile[];
    steps: number;
    random: number;
    ledger: LedgerState;
    tools: Tools;
    chain: number;
    shuffles: number;
}

export class Game {
    chase?: Chase;
    readonly board: Board;
    readonly random: Random;
    ledger: Ledger;
    grid: Grid;
    steps: number;
    tools: Tools;
    phase = Phase.Init;
    chain = 0;
    shuffles = 0;
    infinite = false;
    private history?: GameSnapshot;
    private paused?: Phase;

    constructor(readonly level: Level, seed = level.seed) {
        this.board = new Board(level);
        this.random = new Random(seed);
        this.grid = this.board.generate(this.random);
        this.ledger = new Ledger(level.regions);
        this.steps = level.steps;
        this.tools = { ...level.tools };
        this.phase = Phase.Ready;
        if (level.daily) this.chase = { target: this.nextTarget(), streak: 0, points: 0 };
    }

    // Pick a reachable first-wave color without consuming the refill RNG.
    private nextTarget(previous?: Sand): Sand {
        const colors = new Set<Sand>();
        for (const move of this.board.legal(this.grid)) {
            this.preview(move)!.units.forEach((count, color) => {
                if (count) colors.add(color);
            });
        }
        if (colors.size > 1 && previous !== undefined) colors.delete(previous);
        return [...colors][this.random.state % colors.size];
    }

    get dailyScore(): number {
        if (!this.chase) return 0;
        return this.chase.points + (this.ledger.complete ? this.steps * 50 : 0);
    }

    snapshot(): GameSnapshot {
        return { chase: this.chase && { ...this.chase }, grid: this.grid.map(tile => ({ ...tile })), steps: this.steps, random: this.random.state,
            ledger: this.ledger.snapshot(), tools: { ...this.tools }, chain: this.chain, shuffles: this.shuffles };
    }

    preview(move: Move): Resolution | undefined {
        if (!this.board.neighbors(move.a).includes(move.b)) return;
        return this.board.resolve(this.board.swapped(this.grid, move), move);
    }

    swap(move: Move): Turn | undefined {
        if (this.phase !== Phase.Ready) return;
        const resolution = this.preview(move);
        if (!resolution) return;
        const initial = this.grid;
        const moved = this.board.swapped(initial, move);
        const turn: Turn = { initial, moved, valid: !!resolution.removed.length, rounds: [], shuffled: false };
        this.phase = Phase.Swap;
        if (!turn.valid) return turn;
        this.history = this.snapshot();
        this.steps--;
        this.resolve(turn, resolution);
        if (this.chase) {
            const hit = resolution.units[this.chase.target] > 0;
            this.chase.streak = hit ? this.chase.streak + 1 : 0;
            this.chase.points += Math.min(3, this.chase.streak) * 100;
            if (hit && this.chase.streak % 3 === 0) this.tools.paint++;
            if (!this.ledger.complete && this.steps > 0) this.chase.target = this.nextTarget(this.chase.target);
        }
        return turn;
    }

    recolor(at: number, color: Sand): Turn | undefined {
        const tile = this.grid[at];
        if (this.phase !== Phase.Ready || !tile || tile.special || tile.color === color ||
            !Number.isInteger(color) || color < 0 || color > 5 || !this.available('paint')) return;
        this.history = this.snapshot();
        this.spend('paint');
        this.phase = Phase.Infection;
        const moved = this.grid.slice();
        moved[at] = { color };
        const turn: Turn = { initial: this.grid, moved, valid: true, rounds: [], shuffled: false };
        this.resolve(turn, this.board.resolve(moved));
        if (this.chase && !this.ledger.complete) this.chase.target = this.nextTarget();
        return turn;
    }

    shuffle(): boolean {
        if (this.phase !== Phase.Ready || !this.available('shuffle')) return false;
        this.history = this.snapshot();
        this.spend('shuffle');
        this.grid = this.board.shuffle(this.grid, this.random);
        if (this.chase) this.chase.target = this.nextTarget();
        this.chain = 0;
        return true;
    }

    get canUndo(): boolean {
        return !!this.history && (this.phase === Phase.Ready || this.phase === Phase.Lost) && this.available('undo');
    }

    undo(): boolean {
        const snap = this.history;
        if (!snap || !this.canUndo) return false;
        const remaining = this.tools.undo;
        this.grid = snap.grid;
        this.steps = snap.steps;
        this.random.state = snap.random;
        this.ledger = new Ledger(this.level.regions, snap.ledger);
        this.tools = { ...snap.tools, undo: remaining };
        this.spend('undo');
        this.chain = snap.chain;
        this.shuffles = snap.shuffles;
        this.chase = snap.chase;
        this.history = undefined;
        this.phase = Phase.Ready;
        return true;
    }

    hint(spend = true): Move | undefined {
        if (this.phase !== Phase.Ready || (spend && !this.available('hint'))) return;
        const { stage, filled, stored } = this.ledger.state;
        const weights = [0, 0, 0, 0, 0, 0];
        const available = stored.slice();
        for (let current = stage; current < this.ledger.stageCount; current++) {
            this.level.regions.forEach((region, i) => {
                if (region.stage !== current) return;
                const remaining = region.units - filled[i];
                const reserved = Math.min(remaining, available[region.color]);
                available[region.color] -= reserved;
                if (remaining > reserved) weights[region.color] += current === stage ? 7 : 1.7;
            });
        }
        let best: Move | undefined;
        let score = -Infinity;
        for (const move of this.board.legal(this.grid)) {
            const result = this.preview(move)!;
            if (this.chase && !result.units[this.chase.target]) continue;
            const value = result.units.reduce((sum, n, color) => sum + n * (0.12 + weights[color]), 0) +
                result.infections.reduce((sum, infection) => sum + weights[infection.color] * 0.34, 0) + result.creations.length * 2;
            if (value > score) {
                score = value;
                best = move;
            }
        }
        if (best && spend) this.spend('hint');
        return best;
    }

    finish(): void {
        if ([Phase.Ready, Phase.Paused, Phase.Won, Phase.Lost].includes(this.phase)) return;
        this.phase = this.ledger.complete ? Phase.Won : this.steps <= 0 ? Phase.Lost : Phase.Ready;
    }

    pause(): void {
        if (this.phase === Phase.Paused) return;
        this.paused = this.phase;
        this.phase = Phase.Paused;
    }

    resume(): void {
        if (this.phase === Phase.Paused && this.paused) this.phase = this.paused;
    }

    available(key: keyof Tools): boolean { return this.infinite || this.tools[key] > 0; }

    private spend(key: keyof Tools): void { if (!this.infinite) this.tools[key]--; }

    private resolve(turn: Turn, result: Resolution): void {
        this.grid = turn.moved;
        for (let depth = 0; result.removed.length && depth < 80; depth++) {
            const before = this.grid;
            const tinted = this.board.afterInfection(before, result);
            const { grid, falls } = this.board.fall(tinted, result.removed, this.random);
            this.ledger.accept(result.units);
            const deposits = this.ledger.settle();
            turn.rounds.push({ before, tinted, after: grid, resolution: result, falls, deposits, ledger: this.ledger.snapshot() });
            this.grid = grid;
            result = this.board.resolve(grid);
        }
        this.chain = turn.rounds.length;
        if (result.removed.length || (!this.ledger.complete && this.steps > 0 && !this.board.legal(this.grid).length)) {
            this.grid = this.board.shuffle(this.grid, this.random);
            turn.shuffled = true;
            this.shuffles++;
        }
    }
}
