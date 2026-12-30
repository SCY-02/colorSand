import { Grid } from './Board';
import { Phase, Round, Turn } from './Game';

export type CueKind = 'swap' | 'return' | 'paint' | 'match' | 'tint' | 'crumble' | 'sand' | 'fall' | 'refill' | 'chain' | 'settle' | 'shuffle';
export interface Cue {
    kind: CueKind;
    phase: Phase;
    seconds: number;
    grid: Grid;
    round?: Round;
    wave?: number;
}

export function turnCues(turn: Turn, final: Grid, isSwap: boolean): Cue[] {
    const cues: Cue[] = [
        { kind: isSwap ? 'swap' : 'paint', phase: isSwap ? Phase.Swap : Phase.Infection,
            seconds: isSwap ? .15 : .20, grid: turn.initial },
        { kind: 'match', phase: Phase.Match, seconds: .025, grid: turn.moved },
    ];
    if (!turn.valid) {
        cues.push({ kind: 'return', phase: Phase.Swap, seconds: .22, grid: turn.moved });
        return cues;
    }
    turn.rounds.forEach((round, wave) => {
        const speed = wave ? .69 : 1;
        const push = (kind: CueKind, phase: Phase, seconds: number, grid: Grid) =>
            cues.push({ kind, phase, seconds: seconds * speed, grid, round, wave });
        if (round.resolution.infections.length) push('tint', Phase.Infection, .26, round.before);
        const overloaded = round.resolution.removed.some(i => round.before[i].charge === 3);
        push('crumble', Phase.Crumble, overloaded ? .35 : .20, round.tinted);
        // Keep the mixer visible until both inputs arrive and the output lands.
        const mixing = round.deposits.some(d=>d.recipe);
        push('sand', Phase.Sand, mixing ? 1.45 / speed : .035, round.tinted);
        const distance = round.falls.reduce((max,f) => Math.max(max,f.distance),0);
        push('fall', Phase.Gravity, Math.min(.35,.16 + distance*.025), round.after);
        push('refill', Phase.Refill, .08, round.after);
        push('chain', Phase.Chain, .025, round.after);
        push('settle', Phase.Painting, .025, round.after);
    });
    if (turn.shuffled) cues.push({ kind: 'shuffle', phase: Phase.Refill, seconds: .24, grid: final });
    return cues;
}

export class Timeline<T extends { seconds: number }> {
    private index = 0;
    private elapsed = 0;
    private started = false;
    private cancelled = false;

    constructor(private readonly cues: readonly T[], private readonly enter: (cue: T) => void,
        private readonly draw: (cue: T, progress: number) => void, private readonly complete: () => void) {}

    tick(dt: number): void {
        if (this.cancelled) return;
        let remaining = Math.max(0, dt);
        while (this.index < this.cues.length) {
            const cue = this.cues[this.index];
            if (!this.started) {
                this.started = true;
                this.enter(cue);
                if (this.cancelled) return;
            }
            const used = Math.min(remaining, cue.seconds - this.elapsed);
            this.elapsed += used;
            remaining -= used;
            this.draw(cue, cue.seconds > 0 ? this.elapsed / cue.seconds : 1);
            if (this.cancelled || this.elapsed < cue.seconds) return;
            this.index++;
            this.elapsed = 0;
            this.started = false;
        }
        this.cancelled = true;
        this.complete();
    }

    cancel(): void { this.cancelled = true; }
}
