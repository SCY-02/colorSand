import { Board, Fall, Grid, Move, Resolution, Tile } from './Board';
import { Deposit, Ledger, LedgerState } from './Ledger';
import { Level, Tools } from './Levels';
import { activate, awakenings, evaluate, grows, objectivesMet, previewEffects } from './Mechanics';
import { NAMES, Sand } from './Palette';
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
    readonly abilities: ReturnType<typeof awakenings>;
    readonly vinesAfter: readonly number[];
    before: Grid;
    tinted: Grid;
    after: Grid;
    resolution: Resolution;
    falls: Fall[];
    deposits: Deposit[];
    ledger: LedgerState;
}
export interface Turn { initial: Grid; moved: Grid; valid: boolean; grew?: boolean; rounds: Round[]; shuffled: boolean }
export interface GameSnapshot {
    choice: number;
    vines: number[];
    growth: number;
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
    choice = 0;
    vines: number[] = [];

    get field() {
        return {
            guard: this.level.trial === 'guard' ? [Sand.Green,Sand.Yellow,Sand.Blue][this.choice] : undefined,
            light: this.level.trial === 'light' ? (3+this.level.steps-this.steps)%this.level.rows : undefined,
            vines: this.vines,
        };
    }

    get canSwitchPipe(): boolean {
        return !!this.level.mechanics?.pipe && [0,1].every(i => this.ledger.state.filled[i] < this.level.regions[i].units);
    }

    get canSwitchBlend(): boolean {
        return this.level.trial === 'blend' && this.level.regions.every((r,i)=>!r.recipe || this.ledger.state.filled[i]<r.units);
    }

    switchTrial(): boolean {
        if (this.phase !== Phase.Ready) return false;
        if (this.level.trial === 'guard') this.choice = (this.choice+1)%3;
        else if (this.canSwitchPipe || this.canSwitchBlend) this.choice = 1-this.choice;
        else return false;
        return true;
    }

    get trialTip(): string {
        if (this.level.mechanics?.pipe) {
            if (this.ledger.state.filled.slice(0,2).every((n,i) => n === this.level.regions[i].units)) {
                return '水路已满 · 角标为内层颜色';
            }
            return (this.choice ? '湖面送竖消' : '天空送横消') +
                (this.canSwitchPipe ? ' · 点击换向 · 角标为内层颜色' : ' · 角标为内层颜色');
        }
        switch (this.level.trial) {
            case 'blend': return this.ledger.state.stage ? '调色完成 · 消红砂填花朵' :
                (this.choice ? '黄＋绿调嫩绿 · 草地' : '蓝＋绿调青 · 天空') +
                (this.canSwitchBlend ? '优先 · 点此切换' : ' · 各一份调两份');
            case 'guard': return '黄蓝混绿 · 保护' + NAMES[this.field.guard!] + '砂 · 点击换色';
            case 'ivy': return this.vines.length ? '必须清除藤蔓 · 邻消破藤 · 余 ' + this.vines.length : '藤蔓已清，继续填画';
            case 'layers': return ['第一层 · 角标为内层颜色','第二层 · 织毯与围巾','第三层 · 橘猫与蝴蝶','三层画作已完成'][this.ledger.state.stage];
            default: return this.level.tip;
        }
    }
    growth = 0;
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
        const initial = this.board.generate(this.random);
        this.grid = initial;
        this.vines = level.mechanics?.vines?.slice() ?? [];
        for (const { at, color } of level.mechanics?.layers ?? []) {
            initial[at] = { ...initial[at], innerColor: color };
        }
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
        return this.chase.points + (this.complete ? this.steps * 50 : 0);
    }

    snapshot(): GameSnapshot {
        return { choice:this.choice, vines:this.vines.slice(), growth: this.growth, chase: this.chase && { ...this.chase }, grid: this.grid.map(tile => ({ ...tile })), steps: this.steps, random: this.random.state,
            ledger: this.ledger.snapshot(), tools: { ...this.tools }, chain: this.chain, shuffles: this.shuffles };
    }

    preview(move: Move): Resolution | undefined {
        if (!this.board.neighbors(move.a).includes(move.b)) return;
        return this.board.resolve(this.board.swapped(this.grid, move), move, this.field);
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
        turn.grew = grows(this.level, this.growth, moved, resolution);
        if (turn.grew && ++this.growth === 2) this.tools.paint++;
        this.resolve(turn, resolution);
        if (this.chase) {
            const hit = resolution.units[this.chase.target] > 0;
            this.chase.streak = hit ? this.chase.streak + 1 : 0;
            this.chase.points += Math.min(3, this.chase.streak) * 100;
            if (hit && this.chase.streak % 3 === 0) this.tools.paint++;
            if (!this.complete && this.steps > 0) this.chase.target = this.nextTarget(this.chase.target);
        }
        return turn;
    }

    recolor(at: number, color: Sand): Turn | undefined {
        const tile = this.grid[at];
        if (this.phase !== Phase.Ready || !tile || tile.special || tile.color === color ||
            !Number.isInteger(color) || color < 0 || color > 5 || this.level.mechanics?.mixOnly?.includes(color) || !this.available('paint')) return;
        this.history = this.snapshot();
        this.spend('paint');
        this.phase = Phase.Infection;
        const moved = this.grid.slice();
        moved[at] = tile.innerColor === undefined ? { color } : { color, innerColor: tile.innerColor };
        const turn: Turn = { initial: this.grid, moved, valid: true, rounds: [], shuffled: false };
        this.resolve(turn, this.board.resolve(moved));
        if (this.chase && !this.complete) this.chase.target = this.nextTarget();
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
        this.choice = snap.choice;
        this.vines = snap.vines;
        this.growth = snap.growth;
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
        let best: Move | undefined;
        let score = -Infinity;
        const moves = this.board.legal(this.grid);
        if (this.level.directional) moves.push(...moves.map(({a,b})=>({a:b,b:a})));
        for (const move of moves) {
            const result = this.preview(move)!;
            if (this.chase && !result.units[this.chase.target]) continue;
            const effects = this.previewMechanics(move, result);
            const value = evaluate(this.level, this.ledger, this.growth, effects.moved, result, effects);
            if (value > score) {
                score = value;
                best = move;
            }
        }
        if (best && spend) this.spend('hint');
        return best;
    }

    private get priority(): number {
        return this.level.mechanics?.pipe || this.level.trial === 'blend' ? this.choice : 0;
    }

    previewMechanics(move: Move, result: Resolution) {
        return previewEffects(this.board, this.level, this.ledger, this.priority, this.growth,
            this.vines, this.board.swapped(this.grid, move), result);
    }

    get complete(): boolean {
        return this.ledger.complete && objectivesMet(this.level, this.growth, this.vines);
    }

    finish(): void {
        if ([Phase.Ready, Phase.Paused, Phase.Won, Phase.Lost].includes(this.phase)) return;
        this.phase = this.complete ? Phase.Won : this.steps <= 0 ? Phase.Lost : Phase.Ready;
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
        const fresh = new Set<Tile>();
        for (let depth = 0; result.removed.length && depth < 8; depth++) {
            const before = this.grid;
            const tinted = this.board.afterInfection(before, result);
            const { grid, falls } = this.board.fall(tinted, result.removed, this.random);
            this.ledger.accept(result.units);
            const stage = this.ledger.state.stage;
            const prior = this.ledger.state.filled.slice();
            const deposits = this.ledger.settle(this.priority);
            const abilities = awakenings(this.level, prior, this.ledger.state.filled);
            activate(grid, abilities);
            for (const fall of falls) if (fall.from < 0) fresh.add(grid[fall.to]);
            if ((this.level.mechanics?.pipe || this.level.trial === 'blend') && !this.ledger.state.stage &&
                this.ledger.state.filled[this.choice] === this.level.regions[this.choice].units) this.choice = 1-this.choice;
            if (this.vines.length) {
                const broken = this.board.brokenVines(this.vines,new Set(result.removed));
                this.vines = this.vines.filter(at=>!broken.includes(at));
            }
            if (!this.level.trial && this.level.regions[0].artwork && stage === 0 && this.ledger.state.stage > 0) this.tools.paint++;
            // Vines are replaced, never mutated. Playback must not read future waves.
            turn.rounds.push({ before, tinted, after: grid, resolution: result, falls, deposits,
                abilities, vinesAfter: this.vines, ledger: this.ledger.snapshot() });
            this.grid = grid;
            result = this.board.resolve(grid, undefined, { fresh });
        }
        this.chain = turn.rounds.length;
        if (result.removed.length || (!this.complete && this.steps > 0 && !this.board.legal(this.grid).length)) {
            this.grid = this.board.shuffle(this.grid, this.random);
            turn.shuffled = true;
            this.shuffles++;
        }
    }
}
