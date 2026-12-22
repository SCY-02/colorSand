import { _decorator, Color, Component, EventTouch, Graphics, Label, Node, Sprite, SpriteFrame, Texture2D, UITransform, Vec3, game, sys } from 'cc';
import { Artwork, ART_HEIGHT, ART_WIDTH } from './core/Artwork';
import { Game, Phase, Turn } from './core/Game';
import { LEVELS } from './core/Levels';
import { HEX, NAMES, Sand } from './core/Palette';
import { Move } from './core/Board';

const { ccclass } = _decorator;
const color = (hex: string) => new Color().fromHEX(hex);

@ccclass('Workshop')
export class Workshop extends Component {
    private page?: Node;
    private model?: Game;
    private board?: Graphics;
    private jars?: Label[];
    private header?: Label;
    private hint?: Label;
    private art?: Artwork;
    private texture?: Texture2D;
    private selection = -1;
    private startTile = -1;
    private preview?: Move;
    private paint?: Sand;
    private first = 0;
    private unlocked = 0;
    private scale = 1;
    private artClock = 0;
    private boardWidth = 660;
    private boardY = 305;
    private stream?: Graphics;
    private readonly grains = new Float32Array(2000 * 7);
    private grainCount = 0;

    start(): void {
        game.frameRate = 60;
        this.unlocked = Math.max(0, Math.min(9, Number(sys.localStorage.getItem('colorsand-unlocked-v1')) || 0));
        this.menu();
    }

    private layer(): Node {
        this.page?.destroy();
        this.texture?.destroy();
        this.texture = undefined;
        this.art = undefined;
        this.stream = undefined;
        this.grainCount = 0;
        const view = this.node.getComponent(UITransform)!;
        this.scale = Math.min(view.width / 750, view.height / 1624);
        this.page = new Node('彩砂物语');
        this.page.layer = this.node.layer;
        this.node.addChild(this.page);
        this.page.setScale(this.scale, this.scale, 1);
        const bg = this.graphics(this.page, '木桌', 0, 0, 760, 1630);
        this.rect(bg, -380, -815, 760, 1630, '#F5EFE3', 1);
        for (let i = 0; i < 44; i++) this.rect(bg, -380, i * 38 - 814, 760, 1, i % 4 === 0 ? '#EADBCA' : '#F0E7D9', 0);
        return this.page;
    }

    private menu(): void {
        this.model = undefined;
        const page = this.layer();
        this.label(page, '彩砂物语', 0, 480, 70, 700);
        this.label(page, '把一粒粒彩砂，铺成一幅画', 0, 390, 29, 700);
        const art = this.painting(page, 9, 72, 560, 374);
        art.reset([1, 1, 1, 1, 1, 1]);
        this.texture!.uploadData(art.pixels);
        this.button(page, '开始游戏', 0, -255, 470, () => this.play(this.unlocked), '#629978');
        this.button(page, '关卡选择', 0, -360, 470, () => this.catalog(false));
        this.button(page, '我的画册', 0, -465, 470, () => this.catalog(true));
    }

    private catalog(gallery: boolean): void {
        const page = this.layer();
        this.label(page, gallery ? '我的画册' : '关卡选择', 0, 625, 54, 700);
        for (let i = 0; i < LEVELS.length; i++) {
            const available = gallery ? sys.localStorage.getItem('colorsand-art-v1-' + i) === '1' : i <= this.unlocked;
            this.button(page, available ? LEVELS[i].name : '未解锁', i % 2 ? 174 : -174, 440 - Math.floor(i / 2) * 155, 318, () => {
                if (!available) return;
                if (!gallery) this.play(i);
                else {
                    const item = this.layer();
                    this.label(item, LEVELS[i].name, 0, 435, 48, 700);
                    const art = this.painting(item, i, 50, 650, 433);
                    art.reset(LEVELS[i].regions.map(() => 1));
                    this.texture!.uploadData(art.pixels);
                    this.button(item, '返回画册', 0, -350, 330, () => this.catalog(true));
                }
            });
        }
        this.button(page, '返回首页', 0, -480, 360, () => this.menu());
    }

    private play(index: number): void {
        this.first = index;
        const model = this.model = new Game(LEVELS[index]);
        this.selection = this.startTile = -1;
        this.paint = undefined;
        this.preview = undefined;
        const page = this.layer();
        this.button(page, '返回', -282, 690, 120, () => this.menu());
        this.header = this.label(page, '', 55, 690, 31, 530);
        const board = this.board = this.graphics(page, '砂盘', 0, this.boardY, this.boardWidth, this.boardWidth);
        board.node.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            if (model.phase !== Phase.Ready) return;
            this.startTile = this.tileAt(e);
        });
        board.node.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            const to = this.tileAt(e);
            this.preview = this.startTile >= 0 && model.board.neighbors(this.startTile).includes(to) ? { a: this.startTile, b: to } : undefined;
            this.redraw();
        });
        board.node.on(Node.EventType.TOUCH_CANCEL, () => { this.startTile = -1; this.preview = undefined; this.redraw(); });
        board.node.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
            if (this.startTile < 0 || model.phase !== Phase.Ready) return;
            const from = this.startTile;
            const to = this.tileAt(e);
            this.startTile = -1;
            this.preview = undefined;
            if (model.board.neighbors(from).includes(to)) this.exchange({ a: from, b: to });
            else if (from === to && this.paint !== undefined) {
                const turn = model.recolor(to, this.paint);
                this.paint = undefined;
                this.finish(turn);
            } else if (from === to && this.selection >= 0 && model.board.neighbors(this.selection).includes(to)) {
                this.exchange({ a: this.selection, b: to });
            } else this.selection = from === to && this.selection !== to ? to : -1;
            this.redraw();
        });
        this.jars = HEX.map((hex, i) => {
            const x = (i - 2.5) * 109;
            const g = this.graphics(page, '砂罐', x, -88, 94, 110);
            this.rect(g, -42, -42, 84, 82, '#D6C9B4', 20);
            this.rect(g, -38, -36, 76, 77, '#FFFDF3', 17);
            this.rect(g, -35, -33, 70, 31, hex, 11);
            this.rect(g, -33, 29, 66, 14, '#D8B78C', 6);
            return this.label(page, '', x, -78, 23, 97);
        });
        this.painting(page, index, -378, 616, 411);
        this.stream = this.graphics(page, '落砂', 0, 0, 0, 0);
        this.hint = this.label(page, model.level.tip, 0, -614, 23, 690);
        const labels = ['撤销', '提示', '调色', '洗牌'];
        labels.forEach((label, i) => this.button(page, label, (i - 1.5) * 169, -718, 152, () => {
            if (i === 0 && model.undo()) {
                this.grainCount = 0;
                this.stream?.clear();
                this.art?.reset(model.ledger.state.filled.map((n, at) => n / model.level.regions[at].units));
                if (this.art) this.texture?.uploadData(this.art.pixels);
            }
            if (i === 1) this.preview = model.hint();
            if (i === 2 && model.available('paint')) this.palette(page);
            if (i === 3) model.shuffle();
            this.redraw();
        }));
        this.redraw();
    }

    private palette(parent: Node): void {
        const group = new Node('选颜色');
        group.layer = parent.layer;
        parent.addChild(group);
        HEX.forEach((hex, i) => this.button(group, NAMES[i], (i - 2.5) * 101, -612, 90, () => {
            this.paint = i;
            group.destroy();
            if (this.hint) this.hint.string = '点击一块普通砂块，将它调成' + NAMES[i] + '色';
        }, hex));
    }

    private tileAt(e: EventTouch): number {
        const loc = e.getUILocation();
        const pos = this.board!.node.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(loc.x, loc.y));
        const { columns, rows } = this.model!.level;
        const extent = this.boardWidth - 38;
        const x = Math.floor((pos.x + extent / 2) / (extent / columns));
        const y = Math.floor((extent / 2 - pos.y) / (extent / rows));
        return x < 0 || y < 0 || x >= columns || y >= rows ? -1 : y * columns + x;
    }

    private exchange(move: Move): void {
        this.selection = -1;
        this.finish(this.model?.swap(move));
    }

    private finish(turn?: Turn): void {
        const model = this.model!;
        model.finish();
        const valid = turn?.valid;
        if (valid) this.emit(turn);
        if (this.hint) this.hint.string = valid ? model.level.tip : '没有形成三消，已还原';
        if (valid) model.ledger.state.filled.forEach((count, i) => this.art?.target(i, count / model.level.regions[i].units));
        this.redraw();
        if (model.phase === Phase.Won) {
            this.unlocked = Math.min(9, Math.max(this.unlocked, this.first + 1));
            sys.localStorage.setItem('colorsand-unlocked-v1', String(this.unlocked));
            sys.localStorage.setItem('colorsand-art-v1-' + this.first, '1');
        }
        if (model.phase === Phase.Won || model.phase === Phase.Lost) {
            this.scheduleOnce(() => {
                if (this.model !== model || !this.page || (model.phase !== Phase.Won && model.phase !== Phase.Lost)) return;
                const won = model.phase === Phase.Won;
                this.label(this.page, won ? '作品完成 · 已收入画册' : '步数用完了', 0, 100, 34, 650);
                this.button(this.page, won ? (this.first < 9 ? '下一关' : '回到首页') : '再试一次', 0, 0, 310,
                    () => won ? (this.first < 9 ? this.play(this.first + 1) : this.menu()) : this.play(this.first));
            }, .65);
        }
    }

    private emit(turn: Turn): void {
        const { rows, columns, regions } = this.model!.level;
        const side = (this.boardWidth - 38) / Math.max(rows, columns);
        turn.rounds.forEach((round, wave) => {
            const direct = round.deposits.filter(d => !d.release).map(d => ({ ...d }));
            for (const index of round.resolution.removed) {
                const c = round.before[index].color;
                const deposit = direct.find(d => d.color === c && d.count > 0);
                const x = (index % columns - columns / 2 + .5) * side;
                const y = this.boardY + (rows / 2 - .5 - Math.floor(index / columns)) * side;
                if (deposit) deposit.count--;
                this.pour(x, y, c, wave * .11, deposit?.region);
            }
            for (const deposit of round.deposits) {
                if (deposit.release && regions[deposit.region]) this.pour((deposit.color - 2.5) * 109, -89,
                    deposit.color, wave * .11 + .22, deposit.region);
            }
        });
    }

    private pour(x: number, y: number, c: Sand, delay: number, region?: number): void {
        const entries = region === undefined ? undefined : this.art?.entries[region];
        for (let k = 0; k < 21 && this.grainCount < this.grains.length / 7; k++) {
            const offset = this.grainCount++ * 7;
            const grain = entries?.[Math.floor(Math.random() * entries.length)];
            this.grains[offset] = x + (Math.random() - .5) * 49;
            this.grains[offset + 1] = y + (Math.random() - .5) * 43;
            this.grains[offset + 2] = grain === undefined ? (c - 2.5) * 109 : (grain % ART_WIDTH / ART_WIDTH - .5) * 616;
            this.grains[offset + 3] = grain === undefined ? -105 : -378 + (.5 - Math.floor(grain / ART_WIDTH) / ART_HEIGHT) * 411;
            this.grains[offset + 4] = -delay - Math.random() * .2;
            this.grains[offset + 5] = c;
            this.grains[offset + 6] = 1 + Math.random() * 2.5;
        }
    }

    private redraw(): void {
        const model = this.model;
        const g = this.board;
        if (!model || !g) return;
        const size = this.boardWidth;
        const cells = size - 38;
        const { rows, columns } = model.level;
        const side = Math.min(cells / rows, cells / columns);
        const result = this.preview && model.preview(this.preview);
        g.clear();
        this.rect(g, -size / 2, -size / 2 - 5, size, size, '#B68E62', 32);
        this.rect(g, -size / 2, -size / 2 + 3, size, size, '#D8B78C', 32);
        this.rect(g, -cells / 2 - 6, -cells / 2 - 6, cells + 12, cells + 12, '#B99470', 24);
        const glyphs = ['♥', '☼', '◆', '◒', '✿', '★'];
        model.grid.forEach((tile, i) => {
            const x = (i % columns - columns / 2) * side + 3;
            const y = (rows / 2 - 1 - Math.floor(i / columns)) * side + 3;
            const w = side - 6;
            const active = i === this.selection || i === this.preview?.a || i === this.preview?.b || result?.removed.includes(i);
            if (active) this.rect(g, x - 2, y - 3, w + 4, w + 6, '#FFFCDF', 14);
            this.rect(g, x, y, w, w, result?.infections.find(t => t.at === i) ? HEX[result.infections.find(t => t.at === i)!.color] : HEX[tile.color], 12);
            g.fillColor = color('#FFFFFF44');
            for (let k = 0; k < 25; k++) {
                g.circle(x + 7 + (k * 29 % 67) / 67 * (w - 14), y + 7 + (k * k * 17 % 71) / 71 * (w - 14), 1 + k % 3 * .35);
            }
            g.fill();
            g.fillColor = color('#FFFAE7BB');
            const cx = x + w / 2, cy = y + w / 2;
            const rays = glyphs[tile.color] === '★' || tile.special ? 5 : tile.color + 3;
            for (let j = 0; j < rays * 2; j++) {
                const a = Math.PI / 2 + j * Math.PI / rays;
                const r = w * (j % 2 ? .13 : .23);
                if (!j) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
                else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
            }
            g.close();
            g.fill();
        });
        if (this.header) this.header.string = `${model.level.name}    ${model.steps} 步    ${Math.floor(model.ledger.progress * 100)}%`;
        this.jars?.forEach((jar, i) => {
            const locked = model.level.regions.some(r => r.color === i && r.stage > model.ledger.state.stage);
            jar.string = `${NAMES[i]}${locked ? '·存' : ''} ${model.ledger.state.stored[i]}`;
        });
    }

    private painting(parent: Node, index: number, y: number, w: number, h: number): Artwork {
        const g = this.graphics(parent, '画框', 0, y, w + 30, h + 30);
        this.rect(g, -w / 2 - 17, -h / 2 - 18, w + 34, h + 36, '#AE845A', 23);
        this.rect(g, -w / 2 - 14, -h / 2 - 12, w + 28, h + 26, '#D8B78C', 20);
        const art = this.art = new Artwork(LEVELS[index].regions);
        const texture = this.texture = new Texture2D();
        texture.reset({ width: ART_WIDTH, height: ART_HEIGHT });
        texture.uploadData(art.pixels);
        const item = this.item(parent, '沙画', 0, y, w, h);
        const sprite = item.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        const frame = new SpriteFrame();
        frame.texture = texture;
        sprite.spriteFrame = frame;
        return art;
    }

    update(dt: number): void {
        const stream = this.stream;
        if (stream && this.grainCount) {
            stream.clear();
            for (let i = this.grainCount - 1; i >= 0; i--) {
                const p = i * 7, g = this.grains;
                const t = (g[p + 4] += dt) / .64;
                if (t >= 1) {
                    const last = --this.grainCount * 7;
                    g.copyWithin(p, last, last + 7);
                } else if (t >= 0) {
                    const x = g[p] + (g[p + 2] - g[p]) * t * t + Math.sin(t * 10 + i) * (1 - t) * 16;
                    const y = g[p + 1] + (g[p + 3] - g[p + 1]) * t * t + Math.sin(t * Math.PI) * 15;
                    stream.fillColor = color(HEX[g[p + 5]]);
                    stream.circle(x, y, g[p + 6]);
                    stream.fill();
                }
            }
        }
        this.artClock += dt;
        if (this.artClock < 1 / 30) return;
        this.artClock %= 1 / 30;
        if (this.art?.step()) this.texture?.uploadData(this.art.pixels);
    }

    private item(parent: Node, name: string, x: number, y: number, w: number, h: number): Node {
        const node = new Node(name);
        node.layer = parent.layer;
        parent.addChild(node);
        node.setPosition(x, y);
        node.addComponent(UITransform).setContentSize(w, h);
        return node;
    }

    private graphics(parent: Node, name: string, x: number, y: number, w: number, h: number): Graphics {
        return this.item(parent, name, x, y, w, h).addComponent(Graphics);
    }

    private rect(g: Graphics, x: number, y: number, w: number, h: number, hex: string, radius: number): void {
        g.fillColor = color(hex);
        g.roundRect(x, y, w, h, radius);
        g.fill();
    }

    private label(parent: Node, text: string, x: number, y: number, size: number, width: number): Label {
        const item = this.item(parent, text, x, y, width, size * 2.5);
        const label = item.addComponent(Label);
        label.fontSize = size;
        label.lineHeight = size * 1.25;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.SHRINK;
        label.color = color('#624B3B');
        label.string = text;
        return label;
    }

    private button(parent: Node, text: string, x: number, y: number, w: number, action: () => void, hex = '#FFF9EA'): void {
        const g = this.graphics(parent, text, x, y, w, 74);
        this.rect(g, -w / 2, -39, w, 74, '#CAA783', 24);
        this.rect(g, -w / 2, -35, w, 74, hex, 24);
        const title = this.label(g.node, text, 0, 1, 31, w - 8);
        if (hex === '#629978') title.color = color('#FFFBEB');
        g.node.on(Node.EventType.TOUCH_END, action);
    }
}
