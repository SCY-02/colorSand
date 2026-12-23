import { Color, Graphics, Node, Rect, resources, Sprite, SpriteFrame, Texture2D } from 'cc';
import { Grid, Move, Resolution, Special, Tile } from '../core/Board';
import { GAME_LAYOUT } from '../core/Layout';
import { HEX, Sand } from '../core/Palette';
import { Cue } from '../core/Timeline';
import { dot, graphics, item, rect, tint, wood } from './Ui';

const FILE = ['red', 'yellow', 'blue', 'green', 'orange', 'purple'];
const ease = (t: number) => 1 - (1 - t) ** 3;

export class TileArt {
    readonly frames: (SpriteFrame | undefined)[] = [];
    private destroyed = false;

    constructor(changed: () => void) {
        FILE.forEach((name, color) => resources.load('art/blocks/sand-' + name + '/texture', Texture2D, (err, texture) => {
            if (err || this.destroyed) return;
            const frame = new SpriteFrame();
            frame.texture = texture;
            frame.rect = new Rect(0, 0, texture.width, texture.height);
            this.frames[color] = frame;
            changed();
        }));
    }

    destroy(): void {
        this.destroyed = true;
        for (const frame of this.frames) {
            if (!frame) continue;
            frame.destroy();
        }
    }
}

interface Piece {
    node: Node;
    sprite: Sprite;
    fallback: Graphics;
    mark: Graphics;
    color?: Sand;
    special?: Special;
}

export class BoardView {
    readonly root: Node;
    readonly side: number;
    private readonly pieces: Piece[];
    private readonly overlays: Graphics;

    constructor(parent: Node, readonly columns: number, readonly rows: number, private readonly art: TileArt) {
        const w = GAME_LAYOUT.width;
        this.root = item(parent, '三消棋盘', 0, GAME_LAYOUT.boardY, w, w);
        this.side = (w - 59) / Math.max(columns, rows);
        const g = graphics(this.root, '橡木托盘');
        wood(g, w, w, true);
        for (let at = 0; at < rows * columns; at++) {
            const [x, y] = this.position(at);
            rect(g, x - this.side / 2 + 2, y - this.side / 2 + 2, this.side - 4, this.side - 4, '#533B2A', 15);
        }
        this.pieces = Array.from({ length: columns * rows }, (_, at) => {
            const node = item(this.root, '砂块 ' + at, 0, 0, this.side, this.side);
            const fallback = graphics(node, '砂块材质');
            const sprite = item(node, '砂块贴图', 0, 0, this.side, this.side).addComponent(Sprite);
            sprite.sizeMode = Sprite.SizeMode.CUSTOM;
            return { node, sprite, fallback, mark: graphics(node, '特殊砂块标记') };
        });
        this.overlays = graphics(this.root, '消除与侵染提示');
    }

    position(at: number): [number, number] {
        return [(at % this.columns - this.columns / 2 + .5) * this.side,
            (this.rows / 2 - Math.floor(at / this.columns) - .5) * this.side];
    }

    show(grid: Grid, selected = -1, move?: Move, preview?: Resolution, pulse = 1): void {
        this.overlays.clear();
        grid.forEach((tile, at) => {
            const [x, y] = this.position(at);
            this.piece(at, tile, x, y, at === selected ? .91 : 1);
            if (at === selected || move?.a === at || move?.b === at || preview?.removed.includes(at)) {
                this.outline(x, y, (at === selected || move?.a === at || move?.b === at) ? '#FFFBDA' : '#FFFFFFBB', pulse);
            }
        });
        if (preview) for (const hit of preview.infections) {
            const [x, y] = this.position(hit.at);
            dot(this.overlays, x + this.side * .28, y + this.side * .28, this.side * .15, '#FFFCED');
            dot(this.overlays, x + this.side * .28, y + this.side * .28, this.side * .115, HEX[hit.color]);
        }
    }

    draw(cue: Cue, t: number, move?: Move, recolored?: number, newTile?: Tile): void {
        this.overlays.clear();
        const round = cue.round;
        const slide = (cue.kind === 'swap' || cue.kind === 'return') && move;
        cue.grid.forEach((tile, at) => {
            let [x, y] = this.position(at);
            let scale = 1;
            if (slide && (at === slide.a || at === slide.b)) {
                const [tx, ty] = this.position(at === slide.a ? slide.b : slide.a);
                x += (tx - x) * ease(t);
                y += (ty - y) * ease(t);
            }
            if (cue.kind === 'paint' && at === recolored && newTile) {
                tile = t > .35 ? newTile : tile;
                scale = 1 + .10 * Math.sin(t * Math.PI);
            }
            if (round && cue.kind === 'tint') {
                const hit = round.resolution.infections.find(hit => hit.at === at);
                if (hit) {
                    const [sx, sy] = this.position(hit.from);
                    if (t > .64) tile = round.tinted[at];
                    const r = this.side * (.03 + t * .28);
                    dot(this.overlays, x + (sx - x) * (.33 - .32 * t), y + (sy - y) * (.33 - .32 * t), r, HEX[hit.color] + 'AF');
                }
            }
            if (round && (cue.kind === 'crumble' || cue.kind === 'sand') && round.resolution.removed.includes(at)) {
                scale = cue.kind === 'sand' ? 0 : t < .34 ? 1 + .21 * t : Math.max(0, 1.07 * (1 - (t - .34) / .66));
            }
            if (round && cue.kind === 'fall') {
                const fall = round.falls.find(f => f.to === at);
                if (fall) {
                    y += fall.distance * this.side * (1 - t * t);
                    if (y > this.rows * this.side / 2 + this.side * .18) scale = 0;
                }
            }
            if (round && cue.kind === 'refill' && round.falls.some(f => f.to === at)) scale = 1 + .065 * Math.sin(t * Math.PI);
            if (cue.kind === 'shuffle') scale = .65 + .35 * ease(t);
            this.piece(at, tile, x, y, scale);
        });
    }

    private piece(at: number, tile: Tile, x: number, y: number, scale: number): void {
        const piece = this.pieces[at];
        piece.node.active = scale > 0;
        if (!scale) return;
        piece.node.setPosition(x, y);
        piece.node.setScale(scale, scale, 1);
        const frame = this.art.frames[tile.color];
        if (frame) {
            if (piece.sprite.spriteFrame !== frame) piece.sprite.spriteFrame = frame;
            piece.fallback.node.active = false;
            piece.sprite.node.active = true;
        } else {
            piece.sprite.node.active = false;
            piece.fallback.node.active = true;
            if (piece.color !== tile.color) {
                piece.fallback.clear();
                const size = this.side * .86;
                rect(piece.fallback, -size / 2, -size / 2, size, size, HEX[tile.color], size * .23);
                dot(piece.fallback, 0, 0, size * (.14 + tile.color * .014), '#FFF6CEB0');
            }
        }
        piece.color = tile.color;
        if (piece.special !== tile.special) {
            piece.special = tile.special;
            this.special(piece.mark, tile.special);
        }
    }

    private outline(x: number, y: number, color: string, pulse: number): void {
        const w = this.side * (.84 + .10 * pulse);
        this.overlays.strokeColor = tint(color);
        this.overlays.lineWidth = 3 + pulse * 2;
        this.overlays.roundRect(x - w / 2, y - w / 2, w, w, 14);
        this.overlays.stroke();
    }

    private special(g: Graphics, kind?: Special): void {
        g.clear();
        if (!kind) return;
        const r = this.side * .22;
        dot(g, 0, 0, r + 4, '#4C352A');
        dot(g, 0, 0, r, '#FFF7DC');
        if (kind === 'rainbow') {
            HEX.forEach((color, i) => dot(g, Math.cos(i * Math.PI / 3) * r * .62, Math.sin(i * Math.PI / 3) * r * .62, r * .27, color));
            return;
        }
        const horizontal = kind !== 'column';
        const vertical = kind !== 'row';
        g.fillColor = new Color(130, 81, 48);
        if (horizontal) g.roundRect(-r * .65, -2, r * 1.3, 4, 2);
        if (vertical) g.roundRect(-2, -r * .65, 4, r * 1.3, 2);
        g.fill();
    }
}
