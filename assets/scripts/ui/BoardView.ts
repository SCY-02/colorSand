import { Graphics, Node, Rect, resources, Sprite, SpriteFrame, Texture2D } from 'cc';
import { Field, Grid, Move, Resolution, Special, Tile } from '../core/Board';
import { GAME_LAYOUT } from '../core/Layout';
import { HEX, Sand } from '../core/Palette';
import { Cue } from '../core/Timeline';
import { SandSurface } from './SandSurface';
import { dot, frame, graphics, item, rect, tint } from './Ui';

const FILE = ['red', 'yellow', 'blue', 'green', 'orange', 'purple'];
const ease = (t: number) => 1 - (1 - t) ** 3;
const INSET = ['#A12D40', '#AC660E', '#245A97', '#247451', '#B64B18', '#684398'];
const IVORY = '#FFFBE5';

function polygon(g: Graphics, x: number, y: number, r: number, points: number[], color: string): void {
    g.fillColor = tint(color);
    g.moveTo(x + points[0] * r, y + points[1] * r);
    for (let i = 2; i < points.length; i += 2) g.lineTo(x + points[i] * r, y + points[i + 1] * r);
    g.close();
    g.fill();
}

function rays(n: number, inner: number): number[] {
    const points: number[] = [];
    for (let i = 0; i < n * 2; i++) {
        const a = Math.PI * i / n, r = i % 2 ? inner : 1;
        points.push(Math.sin(a) * r, Math.cos(a) * r);
    }
    return points;
}

const STAMPS = [
    [0,-.94,-.92,0,-1,.48,-.68,.85,-.3,.85,0,.53,.3,.85,.68,.85,1,.48,.92,0],
    rays(9,.7),
    [0,1.12,.69,.1,.74,-.39,.48,-.82,0,-1,-.48,-.82,-.74,-.39,-.69,.1],
    [-.94,-.87,-.63,.27,-.07,.8,1,1,.69,-.09,.24,-.63,-.68,-.85,.5,.53],
    rays(5,.65), rays(5,.49),
];

/** Miniature of the matching board tile, shared by previews and color controls. */
export function sandBadge(g: Graphics, x: number, y: number, size: number, c: Sand): void {
    const face = (w: number, dy: number, color: string) =>
        rect(g, x - w / 2, y - w / 2 + dy, w, w, color, w * .29);
    face(size * 1.05, -size * .05, '#512C23A0');
    face(size, 0, IVORY);
    face(size * .84, 0, INSET[c]);
    face(size * .76, size * .025, HEX[c]);
    const r = size * .29;
    polygon(g, x, y - size * .045, r, STAMPS[c], INSET[c]);
    polygon(g, x, y, r, STAMPS[c], IVORY);
    if (c === Sand.Orange) dot(g, x, y, r * .29, INSET[c]);
}

export class TileArt {
    readonly surfaces: SandSurface[] = [];
    readonly frames: (SpriteFrame | undefined)[] = [];
    readonly specials: Partial<Record<Special, SpriteFrame[]>> = {};
    private destroyed = false;

    constructor(changed: () => void) {
        const load = (name: string, assign: (texture: Texture2D) => void) =>
            resources.load('art/blocks/' + name + '/texture', Texture2D, (err, texture) => {
                if (err || this.destroyed) return;
                assign(texture);
                changed();
            });
        const frame = (texture: Texture2D, rect: Rect) => {
            const result = new SpriteFrame();
            result.texture = texture;
            result.rect = rect;
            return result;
        };
        FILE.forEach((name, color) => load('sand-' + name, texture => {
            this.frames[color] = frame(texture, new Rect(0, 0, texture.width, texture.height));
        }));
        for (const kind of ['row', 'column', 'cross', 'burst', 'rainbow'] as const) {
            load('special-' + kind, texture => {
                // Each atlas contains complete transparent pieces in palette order.
                this.specials[kind] = FILE.map((_, i) => frame(texture,
                    new Rect(i % 3 * 256, Math.floor(i / 3) * 256, 256, 256)));
            });
        }
    }

    destroy(): void {
        this.destroyed = true;
        this.surfaces.forEach(surface => surface.destroy());
        for (const frame of this.frames) frame?.destroy();
        for (const atlas of Object.values(this.specials)) atlas.forEach(frame => frame.destroy());
    }
}

interface Piece {
    node: Node;
    sprite: Sprite;
    fallback: Graphics;
    color?: Sand;
    special?: Special;
}

export class BoardView {
    readonly root: Node;
    readonly side: number;
    private readonly pieces: Piece[];
    private readonly overlays: Graphics;
    private readonly fieldLayer: Graphics;
    private readonly garden: Graphics;

    constructor(parent: Node, readonly columns: number, readonly rows: number, private readonly art: TileArt) {
        const w = GAME_LAYOUT.width;
        this.root = item(parent, '三消棋盘', 0, GAME_LAYOUT.boardY, w, w);
        this.side = (w - 59) / Math.max(columns, rows);
        const g = graphics(this.root, '奶油砂盘');
        frame(g, w, w, true);
        for (let at = 0; at < rows * columns; at++) {
            const [x, y] = this.position(at);
            const s = this.side - 3;
            rect(g, x - s / 2, y - s / 2, s, s, '#A77D5848', 22);
            rect(g, x - s / 2 + 1, y - s / 2, s - 2, s - 4, '#F3E4CE', 20);
        }
        this.pieces = Array.from({ length: columns * rows }, (_, at) => {
            const node = item(this.root, '砂块 ' + at, 0, 0, this.side, this.side);
            const fallback = graphics(node, '砂块材质');
            const sprite = item(node, '砂块贴图', 0, 0, this.side, this.side).addComponent(Sprite);
            sprite.sizeMode = Sprite.SizeMode.CUSTOM;
            return { node, sprite, fallback };
        });
        this.fieldLayer = graphics(this.root, '棋盘机关');
        this.overlays = graphics(this.root, '消除与侵染提示');
        this.garden = graphics(this.root, '花圃');
    }

    beds(cells: number[], dye: Sand, growth: number): void {
        const g = this.garden;
        g.clear();
        const leaf = [-1,-1,-.65,.45,-.1,.9,1,1,.7,-.3,.28,-.7];
        for (const at of cells) {
            const [cx,cy] = this.position(at);
            const x = cx-this.side*.3, y = cy+this.side*.29;
            dot(g,x,y-1,16,'#634024');
            dot(g,x,y,15,IVORY);
            dot(g,x,y,12,HEX[dye]);
            if (growth===2) polygon(g,x,y,11,rays(6,.65),IVORY);
            else {
                polygon(g,x+2,y+1,7,leaf,'#215936');
                if (growth) polygon(g,x-4,y+1,6,leaf.map((v,i)=>i%2?v:-v),'#EBFFB4');
            }
        }
    }

    position(at: number): [number, number] {
        return [(at % this.columns - this.columns / 2 + .5) * this.side,
            (this.rows / 2 - Math.floor(at / this.columns) - .5) * this.side];
    }

    show(grid: Grid, selected = -1, move?: Move, preview?: Resolution, pulse = 1): void {
        this.overlays.clear();
        grid.forEach((tile, at) => {
            const [x, y] = this.position(at);
            this.piece(at, tile, x, y, at === selected ? .92 : 1);
            if (at === selected || move?.a === at || move?.b === at || preview?.removed.includes(at)) {
                this.outline(x, y, (at === selected || move?.a === at || move?.b === at) ? '#FFFBDA' : '#FFFFFFBB', pulse);
            }
        });
        if (move && preview) {
            const [x,y] = this.position(move.a), [tx,ty] = this.position(move.b);
            const dx = (tx-x)/this.side, dy = (ty-y)/this.side;
            const arrow: number[] = [];
            for (const [u,v] of [[1,0],[-.4,.82],[-.18,.32],[-1,.32],[-1,-.32],[-.18,-.32],[-.4,-.82]]) {
                arrow.push(u*dx-v*dy,u*dy+v*dx);
            }
            polygon(this.overlays,(x+tx)/2,(y+ty)/2,this.side*.25,arrow,'#623C25');
            polygon(this.overlays,(x+tx)/2,(y+ty)/2,this.side*.18,arrow,IVORY);
        }
        if (preview) for (const hit of preview.infections) {
            const [x, y] = this.position(hit.at);
            sandBadge(this.overlays, x + this.side * .25, y + this.side * .25, this.side * .44, hit.color);
        }
    }

    showField(grid: Grid, field: Field): void {
        const g = this.fieldLayer, s = this.side;
        g.clear();
        grid.forEach((tile,at)=>{
            const [x,y] = this.position(at);
            if (field.light === Math.floor(at/this.columns)) {
                rect(g,x-s/2,y-s*.48,s,s*.96,'#FFEFB94C',5);
                this.outline(x,y,'#FFEF99',1,g);
                polygon(g,x-s*.29,y+s*.29,s*.125,rays(4,.4),IVORY);
            }
            if (tile.color === field.guard) {
                this.outline(x,y,'#C9FFFA',.5,g);
                polygon(g,x-s*.26,y+s*.26,s*.16,[-1,1,1,1,.86,-.24,0,-1,-.86,-.24],IVORY);
            }
            if (field.vines?.includes(at)) {
                for (const dy of [-1,1]) {
                    polygon(g,x,y,s,[-.45,.12*dy,-.45,.21*dy,.45,-.12*dy,.45,-.21*dy],'#305736');
                    polygon(g,x+dy*s*.26,y+s*.11,s*.16,STAMPS[3],'#BDEA77');
                }
            }
        });
    }

    draw(cue: Cue, t: number, move?: Move, recolored?: number, newTile?: Tile): void {
        this.overlays.clear();
        const round = cue.round;
        let used = 0;
        const surface = () => {
            const pool = this.art.surfaces;
            if (used === pool.length) pool.push(new SandSurface());
            return pool[used++];
        };
        const slide = (cue.kind === 'swap' || cue.kind === 'return') && move;
        cue.grid.forEach((tile, at) => {
            let [x, y] = this.position(at);
            let scale = 1;
            let animated: SpriteFrame | undefined;
            if (slide && (at === slide.a || at === slide.b)) {
                const [tx, ty] = this.position(at === slide.a ? slide.b : slide.a);
                const dx = tx - x, dy = ty - y;
                const arc = Math.sin(Math.PI * t) * (cue.kind === 'return' ? .055 : .085);
                x += dx * ease(t) - dy * arc;
                y += dy * ease(t) + dx * arc;
            }
            if (cue.kind === 'paint' && at === recolored && newTile) {
                tile = t > .35 ? newTile : tile;
                scale = 1 + .10 * Math.sin(t * Math.PI);
            }
            if (round && cue.kind === 'tint') {
                const hit = round.resolution.infections.find(hit => hit.at === at);
                if (hit) {
                    const [sx, sy] = this.position(hit.from);
                    animated = surface().draw(tile.color,t,Math.sign(sx-x),Math.sign(y-sy),
                        round.before[hit.from].color,hit.color);
                }
            }
            if (round && (cue.kind === 'crumble' || cue.kind === 'sand') && round.resolution.removed.includes(at)) {
                if (cue.kind === 'sand' && tile.innerColor !== undefined) tile = {color: tile.innerColor};
                else if (cue.kind === 'sand') scale = 0;
                else if (tile.special) scale = 1-t*t;
                else {
                    const burst = tile.charge === 3;
                    scale = 1 + (burst ? .095 : -.08) * Math.sin(Math.PI * Math.min(1,t*2));
                    animated = surface().draw(tile.color, Math.max(0,(t-.15)/.85));
                }
            }
            if (round && cue.kind === 'fall') {
                const fall = round.falls.find(f => f.to === at);
                if (fall) {
                    y += fall.distance * this.side * (1 - t * t);
                    if (y > this.rows * this.side / 2 + this.side * .18) scale = 0;
                }
            }
            if (round && cue.kind === 'refill' && round.falls.some(f => f.to === at)) scale = 1 + .045 * Math.sin(t * Math.PI);
            if (cue.kind === 'crumble' && round?.resolution.creations.some(c=>c.at===at)) {
                scale = .68 + .32*t + .24*Math.sin(t*Math.PI);
                for (let n=0;n<12;n++) {
                    const a = n*Math.PI/6 + t*.42;
                    const radius = this.side*(.78-.53*t);
                    dot(this.overlays,x+Math.cos(a)*radius,y+Math.sin(a)*radius,3*(1-t),n%2?IVORY:HEX[tile.color]);
                }
            }
            if (cue.kind === 'shuffle') scale = .65 + .35 * ease(t);
            this.piece(at, tile, x, y, scale, animated);
        });
        if (round && cue.kind === 'crumble') for (const at of round.resolution.removed) {
            const tile = round.before[at];
            if (tile.special === 'burst' || tile.special === 'rainbow') {
                const [x,y] = this.position(at);
                for (let i=0;i<24;i++) {
                    const a = i*Math.PI/12, radius = this.side*(.3+1.1*ease(t));
                    dot(this.overlays,x+radius*Math.cos(a),y+radius*Math.sin(a),
                        5*(1-t),tile.special==='rainbow' ? HEX[i%6] : i%2 ? IVORY : HEX[tile.color]);
                }
            }
            if (tile.special === 'row' || tile.special === 'cross') this.sweep(at, 'row', tile.color, t);
            if (tile.special === 'column' || tile.special === 'cross') this.sweep(at, 'column', tile.color, t);
        }
    }

    private piece(at: number, tile: Tile, x: number, y: number, scale: number, animated?: SpriteFrame): void {
        const piece = this.pieces[at];
        piece.node.active = scale > 0;
        if (!scale) return;
        piece.node.setPosition(x, y);
        piece.node.setScale(scale, scale, 1);
        if (tile.innerColor !== undefined) {
            sandBadge(this.overlays, x - this.side * .26 * scale, y + this.side * .26 * scale,
                this.side * .34 * scale, tile.innerColor);
        }
        if (tile.charge && !tile.special && !animated) {
            const s = this.side*scale;
            const g = this.overlays;
            rect(g,x-s*.27,y-s*.37,s*.54,s*.09,INSET[tile.color],s*.045);
            rect(g,x-s*.25,y-s*.35,s*.5*tile.charge/3,s*.05,'#FFF0AE',s*.025);
            if (tile.charge===3) {
                polygon(g,x,y,s,[.12,.43,.04,.25,.15,.27,.07,.05,.23,.32,.11,.30,.2,.43], '#FFF0AE');
                polygon(g,x-2,y+1,s,[.12,.43,.04,.25,.15,.27,.07,.05,.23,.32,.11,.30,.2,.43],INSET[tile.color]);
            }
        }
        const frame = animated ?? (tile.special ? this.art.specials[tile.special]?.[tile.color] : this.art.frames[tile.color]);
        piece.sprite.node.active = !!frame;
        piece.fallback.node.active = !frame;
        if (frame) {
            if (piece.sprite.spriteFrame !== frame) piece.sprite.spriteFrame = frame;
        } else if (piece.color !== tile.color || piece.special !== tile.special) {
            const g = piece.fallback;
            g.clear();
            if (tile.special) this.special(g, tile.color, tile.special);
            else {
                const size = this.side * .86;
                rect(g, -size / 2, -size / 2, size, size, HEX[tile.color], size * .23);
                polygon(g, 0, 0, size * .2, STAMPS[tile.color], IVORY);
            }
            piece.color = tile.color;
            piece.special = tile.special;
        }
    }

    private outline(x: number, y: number, color: string, pulse: number, g = this.overlays): void {
        const w = this.side * (.84 + .10 * pulse);
        g.strokeColor = tint(color);
        g.lineWidth = 3 + pulse * 2;
        g.roundRect(x - w / 2, y - w / 2, w, w, 14);
        g.stroke();
    }

    private sweep(at: number, kind: 'row' | 'column', c: Sand, t: number): void {
        const [x, y] = this.position(at);
        const row = kind === 'row', s = this.side;
        const start = row ? x : y;
        const edge = (row ? this.columns : this.rows) * s / 2;
        const head = ease(Math.min(1, t * 1.45));
        const tail = ease(Math.max(0, t * 2 - 1));
        const lo = start - (edge + start) * head;
        const hi = start + (edge - start) * head;
        if (hi - lo < 1 || tail === 1) return;
        const band = (width: number, color: string) => {
            const w = s * width * (1 - tail);
            if (row) rect(this.overlays, lo, y - w / 2, hi - lo, w, color, w / 2);
            else rect(this.overlays, x - w / 2, lo, w, hi - lo, color, w / 2);
        };
        band(.48, HEX[c] + '87');
        band(.23, '#FFDA83CE');
        band(.10, IVORY);
        for (const end of [lo, hi]) polygon(this.overlays, row ? end : x, row ? y : end,
            s * .22 * (1 - tail), rays(4,.33), IVORY);
    }

    private special(g: Graphics, c: Sand, kind: Special): void {
        const s = this.side;
        const rocket = (vertical: boolean) => {
            const shape = [-.46,0,-.24,.2,.24,.2,.46,0,.24,-.2,-.24,-.2];
            if (vertical) for (let i = 0; i < shape.length; i += 2) {
                [shape[i],shape[i+1]] = [shape[i+1],shape[i]];
            }
            polygon(g, 0, -s*.04, s, shape, INSET[c]);
            polygon(g, 0, 0, s, shape, HEX[c]);
            for (const offset of [-.25,.19]) {
                if (vertical) rect(g,-s*.21,s*offset,s*.42,s*.06,IVORY,2);
                else rect(g,s*offset,-s*.21,s*.06,s*.42,IVORY,2);
            }
        };
        if (kind === 'row' || kind === 'cross') rocket(false);
        if (kind === 'column' || kind === 'cross') rocket(true);
        if (kind === 'burst') {
            rect(g,-s*.06,s*.19,s*.12,s*.2,IVORY,3);
            polygon(g,s*.06,s*.37,s*.1,rays(6,.42),'#FFD96D');
            dot(g,0,-s*.09,s*.34,HEX[c]);
        } else if (kind === 'rainbow') {
            dot(g,0,0,s*.42,HEX[c]);
            HEX.forEach((color,i) => dot(g,(i-2.5)*s*.094,(i-2.5)*s*.065,s*.115,color));
        }
    }
}
