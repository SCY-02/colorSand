import { Artwork, ART_HEIGHT as H, ART_WIDTH as W } from './Artwork';
import { Random } from './Random';
import type { Round } from './Game';
import type { Deposit } from './Ledger';

type Source = readonly [x: number, y: number, delay?: number];

// Coordinates are in mold cells, with the lip at y=0 and the board above it.
// A visible grain carries a small packet of texture cells, never a ledger unit.
interface Grain {
    x: number;
    y: number;
    vx: number;
    vy: number;
    delay: number;
    region: number;
    size: number;
    mass: number;
    bright: boolean;
    column?: number;
}

const RATE = 90;
const GRAVITY = 2600;

export class GravityPour {
    readonly grains: Grain[] = [];
    private readonly columns: number[][][];
    private readonly levels: Uint16Array[];
    private readonly reserved: Uint16Array[];
    private readonly scheduled: number[];
    private readonly random = new Random(193);
    private previous?: { levels: Uint16Array[]; seed: number; scheduled: number[] };
    private elapsed = 0;
    private moving = false;

    constructor(private readonly art: Artwork) {
        this.columns = art.regions.map(() => Array.from({length: W}, (): number[] => []));
        this.levels = art.regions.map(() => new Uint16Array(W));
        this.reserved = art.regions.map(() => new Uint16Array(W));
        this.scheduled = art.regions.map(() => 0);
        for (let i=W*H-1; i>=0; i--) {
            const id = art.mask[i];
            if (id) this.columns[id-1][i%W].push(i);
        }
    }

    get active(): boolean { return this.moving || this.grains.length > 0; }

    // Ledger settles a whole cascade up front. Playback opens each new mold
    // only once the preceding region surfaces are actually full.
    get stage(): number {
        let stage = Infinity;
        for (let i=0;i<this.art.regions.length;i++) {
            if (this.art.amounts[i]<this.art.order[i].length) stage = Math.min(stage,this.art.regions[i].stage);
        }
        return stage === Infinity ? 1+Math.max(...this.art.regions.map(r=>r.stage)) : stage;
    }

    // Invert the texture-area rounding used by release, for the progress display only.
    get landed(): number[] {
        return this.art.regions.map((r,i)=>Math.floor((this.art.amounts[i]*r.units+r.units-1)/this.art.order[i].length));
    }

    emit(round: Round, origin: (at:number, region:number)=>Source,
        outlet?: (deposit:Deposit)=>Source, store?: (at:number)=>void): void {
        const remaining = new Set(round.resolution.removed);
        // Assign each original tile at most once, even when two regions share
        // one pigment. A release may use stored sand from a much earlier turn.
        for (const d of round.deposits) {
            if (d.release) continue;
            let needed = d.count;
            for (const at of remaining) {
                if (round.before[at].color!==d.color) continue;
                remaining.delete(at);
                this.release(d.region,...origin(at,d.region));
                if (--needed===0) break;
            }
        }
        if (store) remaining.forEach(store);
        for (const d of round.deposits) {
            if (!d.release) continue;
            if (!outlet) throw new Error('Missing outlet for stored sand');
            const source = outlet(d);
            for (let i=0;i<d.count;i++) this.release(d.region,...source);
        }
    }

    checkpoint(): void {
        this.previous = { levels: this.levels.map(a=>a.slice()), seed:this.random.state, scheduled:this.scheduled.slice() };
    }

    undo(): void {
        const previous = this.previous;
        if (!previous) return;
        this.previous = undefined;
        this.elapsed = 0;
        this.moving = false;
        this.grains.length = 0;
        this.random.state = previous.seed;
        previous.levels.forEach((levels,r)=>{
            this.reserved[r].fill(0);
            this.scheduled[r] = previous.scheduled[r];
            for (let x=0;x<W;x++) {
                while (this.levels[r][x] > levels[x]) this.remove(r,x);
                while (this.levels[r][x] < levels[x]) this.add(r,x);
            }
        });
    }

    // Called exactly once for each unit routed into an open region by Ledger.settle.
    release(region: number, x: number, y: number, delay = 0): void {
        const n = this.scheduled[region]++;
        const units = this.art.regions[region].units;
        const area = this.art.order[region].length;
        const cells = Math.floor(area*(n+1)/units)-Math.floor(area*n/units);
        const count = Math.min(cells,192);
        for (let i=0; i<count; i++) {
            const phase = i/count;
            const offset = (this.random.next()-.5)*(16-10*phase);
            this.grains.push({
                region, x:x+offset, y:y+(this.random.next()-.5)*13,
                vx:(this.random.next()-.5)*10-offset*1.2, vy:this.random.next()*28,
                delay:delay+phase*.39+this.random.next()*.012, size:.8+this.random.next()*1.25,
                mass:Math.floor(cells*(i+1)/count)-Math.floor(cells*i/count), bright:i%5===0,
            });
        }
    }

    // Fixed time steps keep collision order independent of the display refresh rate.
    advance(seconds: number): boolean {
        if (!this.active) return false;
        this.elapsed += seconds*RATE;
        let changed = false;
        while (this.elapsed >= 1 && this.active) {
            this.elapsed--;
            let disturbed = this.moving;
            this.moving = false;
            const stage = this.stage;
            for (let i=this.grains.length-1; i>=0; i--) {
                const g = this.grains[i];
                if ((g.delay-=1/RATE)>0) continue;
                if (this.art.regions[g.region].stage>stage) {
                    g.delay = 1/RATE;
                    continue;
                }
                if (g.y < 0) g.x += g.vx/RATE;
                g.vy += GRAVITY/RATE;
                g.y += g.vy/RATE;
                if (g.y<0) continue;
                if (g.column===undefined) this.route(g);
                const r = g.region, x = g.column!;
                const col = this.columns[r][x], level = this.levels[r][x];
                const floor = Math.floor(col[level]/W);
                const dx = x+.5-g.x;
                if (Math.abs(dx)>.5) {
                    // The lip guides overflow to the closest open channel. Keep the
                    // horizontal run visible rather than steering grains in midair.
                    g.x += Math.sign(dx)*Math.min(4.5,Math.abs(dx));
                    g.y = Math.min(g.y,floor*.65);
                    g.vy = Math.min(g.vy, 100+floor*2);
                    continue;
                }
                if (g.y<floor) continue;
                // A packet breaks up on contact, then its grains slide down the pile.
                this.reserved[r][x] -= g.mass;
                for (let j=0;j<g.mass;j++) this.add(r,x);
                changed = disturbed = true;
                const last = this.grains.pop()!;
                if (i<this.grains.length) this.grains[i] = last;
            }
            if (disturbed) {
                for (let pass=0;pass<24;pass++) {
                    this.moving = this.relax(pass%2 ? 1 : -1);
                    changed ||= this.moving;
                    if (!this.moving) break;
                }
            }
        }
        if (!this.active) this.elapsed = 0;
        return changed;
    }

    // Reserve space at the frame so simultaneous streams never race for the
    // same last cell or jump back up to a new entry point after landing.
    private route(g: Grain): void {
        const r = g.region, origin = Math.min(W-1,Math.max(0,Math.floor(g.x)));
        const free = (x:number) => x<0 || x>=W ? 0 :
            this.columns[r][x].length-this.levels[r][x]-this.reserved[r][x];
        let d=0;
        while (d<W && !free(origin-d) && !free(origin+d)) d++;
        if (d===W) throw new Error('No free sand cell for this deposit');
        const x = free(origin-d) ? origin-d : origin+d;
        const capacity = free(x);
        if (capacity<g.mass) {
            this.grains.push({...g,mass:g.mass-capacity,y:0,vy:0});
            g.mass = capacity;
        }
        this.reserved[r][x] += g.mass;
        g.column = x;
    }

    private add(r: number, x: number): void {
        const at = this.columns[r][x][this.levels[r][x]++];
        this.art.sand[at] = 1;
        if (!this.art.detailed) this.art.pixels.set(this.art.tinted.subarray(at*4,at*4+4),at*4);
        this.art.amounts[r]++;
    }

    private remove(r: number, x: number): void {
        const at = this.columns[r][x][--this.levels[r][x]];
        this.art.sand[at] = 0;
        if (!this.art.detailed) this.art.pixels.set(this.art.base.subarray(at*4,at*4+4),at*4);
        this.art.amounts[r]--;
    }

    private relax(direction: number): boolean {
        let moved = false;
        for (let r=0;r<this.columns.length;r++) {
            const columns = this.columns[r], heights = this.levels[r];
            for (let i=1;i<W;i++) {
                const a = direction>0 ? i-1 : W-i, b = a+direction;
                if (!heights[a] && !heights[b]) continue;
                // Neighboring columns can belong to separate petals at very
                // different heights. Sand must have a continuous path downhill.
                const topA = heights[a] ? Math.floor(columns[a][heights[a]-1]/W) : H;
                const topB = heights[b] ? Math.floor(columns[b][heights[b]-1]/W) : H;
                const freeA = heights[a]+this.reserved[r][a]<columns[a].length ? Math.floor(columns[a][heights[a]]/W) : -1;
                const freeB = heights[b]+this.reserved[r][b]<columns[b].length ? Math.floor(columns[b][heights[b]]/W) : -1;
                if (topA < freeB && this.connected(r,b,topA,freeB)) {
                    this.remove(r,a); this.add(r,b); moved=true;
                } else if (topB < freeA && this.connected(r,a,topB,freeA)) {
                    this.remove(r,b); this.add(r,a); moved=true;
                } else if (topB===topA+1 && topB<H && (a*37+r*13)%11>1) {
                    // A grain on a steep slope can roll over its downhill neighbor.
                    // Small variations in friction break up perfectly straight ridges.
                    const c = b+direction;
                    if (c<0 || c>=W || heights[c]+this.reserved[r][c]>=columns[c].length) continue;
                    const freeC = Math.floor(columns[c][heights[c]]/W);
                    if (topA < freeC && this.connected(r,c,topA,freeC)) {
                        this.remove(r,a); this.add(r,c); moved=true;
                    }
                }
            }
        }
        return moved;
    }

    private connected(region: number, x: number, from: number, to: number): boolean {
        for (let row=from+1; row<to; row++) {
            if (this.art.mask[row*W+x]!==region+1) return false;
        }
        return true;
    }
}
