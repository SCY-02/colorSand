import { BlockInputEvents, EventTouch, Graphics, Label, Node, UITransform, Vec3 } from 'cc';
import { AudioManager } from '../audio/AudioManager';
import { ART_HEIGHT, ART_WIDTH } from '../core/Artwork';
import { Move, Resolution } from '../core/Board';
import { Game, Phase, Round, Turn } from '../core/Game';
import { cellAt, GAME_LAYOUT as L, swipeNeighbor } from '../core/Layout';
import { LedgerState } from '../core/Ledger';
import { Level, Tools } from '../core/Levels';
import { COLORS, HEX, NAMES, Sand } from '../core/Palette';
import { Quality } from '../core/Save';
import { Cue, Timeline, turnCues } from '../core/Timeline';
import { BoardView, TileArt } from './BoardView';
import { JarView } from './JarView';
import { PaintingView } from './PaintingView';
import { jarArrival, Particles } from './Particles';
import { button, card, Control, dot, graphics, GREEN, item, label, PAPER, rect, tint } from './Ui';

const TOOL_NAMES: ReadonlyArray<[keyof Tools, string]> = [
    ['undo', '撤销'], ['hint', '提示'], ['paint', '调色瓶'], ['shuffle', '洗牌'],
];
const palettePos = (c: Sand) => (c - 2.5) * L.jarPitch;
const circle = (t: number) => .5 + Math.sin(t * 6) * .5;

export interface GameActions {
    home(): void;
    restart(): void;
    next(): void;
    settings(onBack: () => void): void;
    won(): void;
    jump(delta: number): void;
    quality(): Quality;
    setQuality(q: Quality): void;
    debug(): boolean;
    vibrate(): void;
}

interface DepositCue { delay: number; region: number; count: number }
interface SandSoundCue { delay: number; sound: 'land' | 'release' }
interface Drag { id: number; at: number; x: number; y: number }

export class GameScreen {
    readonly game: Game;
    private readonly board: BoardView;
    private readonly jars: JarView[];
    private readonly jarGroup: Node;
    private readonly painting: PaintingView;
    private readonly particles: Particles;
    private readonly info: Label;
    private readonly progress: Label;
    private readonly progressBar: Graphics;
    private readonly notes: Label;
    private readonly goals: Label;
    private readonly controls: Control[];
    private timeline?: Timeline<Cue>;
    private pointer?: Drag;
    private selected = -1;
    private move?: Move;
    private prediction?: Resolution;
    private suggested = false;
    private paint?: Sand;
    private palette?: Node;
    private modal?: Node;
    private debug?: Node;
    private debugText?: Label;
    private debugClock = 0;
    private mask = false;
    private ranges = true;
    private time = 0;
    private lastPulse = 0;
    private displayed: LedgerState;
    private readonly pending: DepositCue[] = [];
    private readonly sandSounds: SandSoundCue[] = [];
    private readonly visualFilled: number[];
    private reveal = -1;
    private revealButton?: Control;
    private sweep?: Graphics;
    private background = false;
    private destroyed = false;

    constructor(private readonly page: Node, level: Level, art: TileArt, private readonly audio: AudioManager,
        private readonly actions: GameActions) {
        this.game = new Game(level);
        this.displayed = this.game.ledger.snapshot();
        this.visualFilled = level.regions.map(() => 0);
        const heading = graphics(page, '工坊信息栏', 0, 700, 690, 123);
        card(heading, 690, 126, true);
        label(page, '第 ' + level.id + ' 关 · ' + level.name, -142, 726, 35, 360).color = tint(PAPER);
        this.info = label(page, '', -142, 680, 26, 360);
        this.info.color = tint('#DCE8CE');
        this.progress = label(page, '', 114, 718, 38, 116);
        this.progress.color = tint(PAPER);
        this.progressBar = graphics(page, '完成进度', 114, 681);
        this.control(page, '设置', 264, 711, 118, () => this.pause(), false, 66);
        this.board = new BoardView(page, level.columns, level.rows, art);
        this.jarGroup = item(page, '暂存罐组', 0, 0);
        const rack = graphics(this.jarGroup, '储砂木托', 0, L.jarY - 48);
        card(rack, 672, 37);
        this.jars = COLORS.map(c => new JarView(this.jarGroup, c));
        this.painting = new PaintingView(page, level.regions, 0, L.paintingY, L.paintingWidth, L.paintingHeight);
        this.goals = label(page, '', 0, -619, 22, 675, 29);
        this.goals.color = tint(GREEN);
        this.notes = label(page, level.tip, 0, -661, 21, 675, 53);
        this.particles = new Particles(page);
        const tools = graphics(page, '工具托盘', 0, -744);
        card(tools, 698, 103, true);
        this.controls = TOOL_NAMES.map(([key, name], i) => this.control(page, name, (i - 1.5) * 165, -742, 151,
            () => this.tool(key), true, 82, key));
        this.connectInput();
        this.renderLedger(this.displayed);
        if (level.id === 1) {
            this.move = this.game.hint(false);
            this.suggested = !!this.move;
            if (this.move) this.prediction = this.game.preview(this.move);
        }
        this.renderBoard();
        if (actions.debug()) this.buildDebug();
    }

    step(dt: number): void {
        if (this.destroyed || this.background || this.game.phase === Phase.Paused) return;
        dt = Math.min(.1, Math.max(dt, 0));
        this.time += dt;
        this.timeline?.tick(dt);
        for (let i = this.sandSounds.length - 1; i >= 0; i--) {
            const cue = this.sandSounds[i];
            cue.delay -= dt;
            if (cue.delay > 0) continue;
            this.audio.play(cue.sound);
            this.sandSounds.splice(i, 1);
        }
        let deposit = false;
        let completedRegion = false;
        for (let i = this.pending.length - 1; i >= 0; i--) {
            const entry = this.pending[i];
            entry.delay -= dt;
            if (entry.delay <= 0) {
                this.visualFilled[entry.region] += entry.count;
                completedRegion ||= this.visualFilled[entry.region] === this.game.level.regions[entry.region].units;
                this.pending.splice(i, 1);
                deposit = true;
            }
        }
        if (deposit) this.painting.target(this.visualFilled);
        if (completedRegion && this.reveal < 0) this.audio.play('region');
        this.painting.step(dt);
        this.particles.quality = this.actions.quality();
        this.particles.step(dt);
        for (const jar of this.jars) jar.step(dt);
        if (this.suggested && this.time - this.lastPulse > .06) {
            this.lastPulse = this.time;
            this.renderBoard();
        }
        if (this.reveal >= 0) this.animateReveal(dt);
        if (this.debugText && (this.debugClock += dt) > .32) {
            const fps = dt ? Math.round(1 / dt) : 0;
            this.debugClock = 0;
            this.updateDebug(fps);
        }
    }

    refreshArt(): void {
        if (!this.timeline && this.reveal < 0) this.renderBoard();
    }

    setBackground(background: boolean): void {
        this.background = background;
        if (background) {
            this.pointer = undefined;
            this.clearPreview();
        } else if (!this.timeline && this.game.phase === Phase.Ready) {
            this.renderBoard();
        }
    }

    destroy(): void {
        this.destroyed = true;
        this.timeline?.cancel();
        this.pending.length = 0;
        this.sandSounds.length = 0;
        this.particles.clear();
        this.painting.destroy();
    }

    private connectInput(): void {
        const node = this.board.root;
        node.on(Node.EventType.TOUCH_START, (event: EventTouch) => {
            const id = event.getID();
            if (id === null || this.game.phase !== Phase.Ready || this.pointer || this.background) return;
            const { x, y } = this.point(event);
            const at = cellAt(x, y, this.board.side, this.game.level.columns, this.game.level.rows);
            if (at < 0) return;
            this.audio.unlock();
            this.audio.play('select');
            this.pointer = { id, at, x, y };
            this.closePalette();
            if (this.suggested) this.clearPreview();
            this.renderBoard(at);
        });
        node.on(Node.EventType.TOUCH_MOVE, (event: EventTouch) => {
            if (this.pointer?.id !== event.getID() || this.game.phase !== Phase.Ready) return;
            const to = this.swipe(event);
            if (this.move?.b === to) return;
            this.move = to < 0 ? undefined : { a: this.pointer.at, b: to };
            this.prediction = this.move ? this.game.preview(this.move) : undefined;
            this.renderBoard(this.pointer.at);
        });
        node.on(Node.EventType.TOUCH_CANCEL, (event: EventTouch) => {
            if (this.pointer?.id !== event.getID()) return;
            this.pointer = undefined;
            this.clearPreview();
            this.renderBoard();
        });
        node.on(Node.EventType.TOUCH_END, (event: EventTouch) => {
            const pointer = this.pointer;
            if (!pointer || pointer.id !== event.getID() || this.game.phase !== Phase.Ready) return;
            const to = this.swipe(event);
            const { x, y } = this.point(event);
            this.pointer = undefined;
            this.clearPreview();
            const isDrag = Math.max(Math.abs(x - pointer.x), Math.abs(y - pointer.y)) >= this.board.side * .28;
            if (isDrag) {
                if (to >= 0 && this.paint === undefined) this.exchange({ a: pointer.at, b: to });
                else this.renderBoard();
            } else this.tap(pointer.at);
        });
    }

    private point(event: EventTouch): Vec3 {
        const { x, y } = event.getUILocation();
        return this.board.root.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(x, y));
    }

    private swipe(event: EventTouch): number {
        const { at, x, y } = this.pointer!;
        const point = this.point(event);
        return swipeNeighbor(at, point.x - x, point.y - y, this.board.side, this.game.level.columns, this.game.level.rows);
    }

    private tap(at: number): void {
        if (this.paint !== undefined) {
            const turn = this.game.recolor(at, this.paint);
            if (!turn) { this.notes.string = '请选择不同颜色的普通砂块'; this.renderBoard(); return; }
            this.paint = undefined;
            this.selected = -1;
            this.begin(turn, undefined, at);
        } else if (this.selected >= 0 && this.game.board.neighbors(this.selected).includes(at)) {
            this.exchange({ a: this.selected, b: at });
        } else {
            this.selected = this.selected === at ? -1 : at;
            this.renderBoard();
        }
    }

    private exchange(move: Move): void {
        const turn = this.game.swap(move);
        if (!turn) return;
        this.selected = -1;
        this.clearPreview();
        this.begin(turn, move);
    }

    private begin(turn: Turn, move?: Move, recolor?: number): void {
        this.updateControls();
        const cues = turnCues(turn, this.game.grid, !!move);
        this.timeline = new Timeline(cues, cue => this.enter(cue), (cue, t) => {
            this.board.draw(cue, t, move, recolor, recolor === undefined ? undefined : turn.moved[recolor]);
        }, () => {
            this.timeline = undefined;
            this.game.finish();
            this.renderBoard();
            this.renderLedger(this.game.ledger.state);
            if (!turn.valid) this.notes.string = '没有形成三消，已还原';
            else if (turn.shuffled) this.notes.string = '砂盘已自动洗牌';
            if (this.game.phase === Phase.Won) this.win();
            if (this.game.phase === Phase.Lost) this.failure();
        });
    }

    private enter(cue: Cue): void {
        this.game.phase = cue.phase;
        if (cue.kind === 'swap') this.audio.play('swap');
        if (cue.kind === 'return') this.audio.play('invalid');
        if (cue.kind === 'tint' || cue.kind === 'paint') this.audio.play('infection');
        if (cue.kind === 'crumble') {
            this.audio.play(cue.wave ? 'chain' : 'crumble');
            if (cue.wave) this.notes.string = '连锁 ' + (cue.wave + 1) + ' 波';
        }
        if (cue.kind === 'sand' && cue.round) {
            this.emit(cue.round);
            this.audio.play('sand');
            if (this.actions.debug()) console.info('[彩砂物语] 消除结算', { round: (cue.wave ?? 0) + 1,
                removed: cue.round.resolution.removed, produced: cue.round.resolution.units, ledger: cue.round.ledger });
        }
        if (cue.kind === 'settle' && cue.round) {
            const after = cue.round.ledger;
            if (after.stage > this.displayed.stage && after.stage < this.game.ledger.stageCount) {
                this.notes.string = '新区域解锁，暂存的彩砂自动落下';
            }
            this.renderLedger(after);
        }
    }

    private emit(round: Round): void {
        const direct = round.deposits.filter(d => !d.release).map(d => ({ ...d }));
        let firstArrival = Infinity;
        for (const at of round.resolution.removed) {
            const color = round.before[at].color;
            const [x, y] = this.board.position(at);
            const deposit = direct.find(d => d.color === color && d.count > 0);
            if (deposit) deposit.count--;
            const arrival = this.particles.pour(x, y + L.boardY, color, this.destination(color, deposit?.region));
            firstArrival = Math.min(firstArrival, arrival || .55);
            if (deposit) this.pending.push({ delay: arrival || .55, region: deposit.region, count: 1 });
        }
        if (Number.isFinite(firstArrival)) this.sandSounds.push({ delay: firstArrival, sound: 'land' });
        let releaseArrival = Infinity;
        for (const d of round.deposits) if (d.release) {
            const arrival = this.particles.pour(palettePos(d.color), L.jarY - 10, d.color, this.destination(d.color, d.region), jarArrival, d.count);
            this.pending.push({ delay: arrival || .95, region: d.region, count: d.count });
            releaseArrival = Math.min(releaseArrival, arrival || .95);
        }
        if (Number.isFinite(releaseArrival)) {
            this.sandSounds.push({ delay: jarArrival, sound: 'release' }, { delay: releaseArrival, sound: 'land' });
        }
    }

    private destination(c: Sand, region?: number): () => readonly [number, number] {
        const entries = region === undefined ? undefined : this.painting.artwork.entries[region];
        if (!entries?.length) return () => [palettePos(c) + (Math.random() - .5) * 39, L.jarY - 23];
        return () => {
            const at = entries[Math.floor(Math.random() * entries.length)];
            return [(at % ART_WIDTH / ART_WIDTH - .5) * L.paintingWidth,
                L.paintingY + (.5 - Math.floor(at / ART_WIDTH) / ART_HEIGHT) * L.paintingHeight];
        };
    }

    private tool(key: keyof Tools): void {
        const model = this.game;
        if (key === 'undo') {
            if (!model.undo()) return;
            this.dismissModal();
            this.pending.length = 0;
            this.sandSounds.length = 0;
            this.particles.clear();
            model.ledger.state.filled.forEach((n, i) => { this.visualFilled[i] = n; });
            this.painting.sync(model.ledger.state.filled);
            this.selected = -1;
            this.paint = undefined;
            this.clearPreview();
            this.renderBoard();
            this.renderLedger(model.ledger.state);
            this.notes.string = '已撤销，可以试试另一种交换';
            return;
        }
        if (model.phase !== Phase.Ready) return;
        this.clearPreview();
        this.selected = -1;
        if (key === 'hint') {
            this.move = model.hint();
            this.suggested = !!this.move;
            if (this.move) this.prediction = model.preview(this.move);
            this.notes.string = '试试交换发光的两块彩砂';
        }
        if (key === 'paint' && model.available('paint')) this.showPalette();
        if (key === 'shuffle' && model.shuffle()) {
            model.phase = Phase.Refill;
            this.timeline = new Timeline<Cue>([{ kind: 'shuffle', phase: Phase.Refill, seconds: .25, grid: model.grid }],
                cue => this.enter(cue), (cue, t) => this.board.draw(cue, t), () => {
                    this.timeline = undefined;
                    model.finish();
                    this.notes.string = '砂盘已洗牌';
                    this.renderBoard();
                    this.updateControls();
                });
        }
        this.renderBoard();
        this.updateControls();
    }

    private showPalette(): void {
        this.closePalette();
        this.paint = undefined;
        const group = this.palette = item(this.page, '调色选择', 0, 0);
        const backing = graphics(group, '调色瓶托盘', 0, -650);
        rect(backing, -331, -35, 662, 70, '#F4DFBF', 17);
        COLORS.forEach(c => {
            const control = this.control(group, NAMES[c], (c - 2.5) * 100 - 16, -650, 85, () => {
                if (this.game.phase !== Phase.Ready) return;
                this.paint = c;
                this.closePalette();
                this.notes.string = '点击一块普通砂块，将它调成' + NAMES[c] + '色';
            }, false, 49);
            control.title.node.setPosition(7, 1);
            dot(graphics(control.node, '彩砂色样'), -22, 1, 6, HEX[c]);
        });
        this.control(group, '×', 302, -650, 49, () => this.closePalette(), false, 49);
    }

    private pause(): void {
        if (this.game.phase === Phase.Won || this.game.phase === Phase.Lost || this.game.phase === Phase.Paused) return;
        this.game.pause();
        this.pointer = undefined;
        this.closePalette();
        this.clearPreview();
        this.pauseMenu();
    }

    private pauseMenu(): void {
        const modal = this.dialog('游戏暂停', '彩砂和棋盘已暂停');
        this.control(modal, '继续游戏', 0, 19, 420, () => {
            this.dismissModal();
            this.game.resume();
            if (!this.timeline) this.renderBoard();
            this.updateControls();
        }, true);
        this.control(modal, '设置', 0, -76, 420, () => {
            this.dismissModal();
            this.actions.settings(() => {
                if (this.actions.debug() && !this.debug) this.buildDebug();
                if (!this.actions.debug() && this.debug) {
                    this.debug.destroy();
                    this.debug = undefined;
                    this.debugText = undefined;
                    this.painting.drawMask(false);
                    this.game.infinite = false;
                }
                this.pauseMenu();
            });
        });
        this.control(modal, '重开', -111, -171, 198, this.actions.restart);
        this.control(modal, '首页', 111, -171, 198, this.actions.home);
    }

    private failure(): void {
        const modal = this.dialog('步数用完了', '已完成 ' + Math.floor(this.game.ledger.progress * 100) + '%');
        this.control(modal, '再试一次', 0, 0, 420, this.actions.restart, true);
        if (this.game.canUndo) this.control(modal, '撤销最后一步', 0, -99, 420, () => this.tool('undo'));
        this.control(modal, '返回首页', 0, -190, 420, this.actions.home);
    }

    private win(): void {
        this.actions.won();
        this.actions.vibrate();
        this.reveal = 0;
        this.controls.forEach(control => { control.node.active = false; });
        this.sweep = graphics(this.painting.node, '扫去浮砂');
        this.revealButton = this.control(this.page, '跳过', 262, -726, 123, () => this.showWin());
    }

    private animateReveal(dt: number): void {
        if (this.pending.length) return;
        const previous = this.reveal;
        this.reveal += dt;
        if (previous < .25 && this.reveal >= .25) this.audio.play('win');
        if (this.reveal < .52) return;
        const t = Math.min(1, (this.reveal - .52) / .71);
        const eased = 1 - (1 - t) ** 3;
        this.board.root.setPosition(0, L.boardY + eased * 1050);
        this.jarGroup.setPosition(0, eased * 1050);
        this.painting.node.setPosition(0, L.paintingY + eased * (190 - L.paintingY));
        const scale = 1 + .065 * eased;
        this.painting.node.setScale(scale, scale, 1);
        if (this.sweep && t > .62) {
            const sweep = this.sweep;
            sweep.clear();
            const p = (t - .62) / .38;
            for (let i = 0; i < 75; i++) {
                const x = -L.paintingWidth / 2 + L.paintingWidth * p + (i * 31 % 101) - 56;
                const y = (i * 43 % 277) - 137 + p * 38;
                if (Math.abs(x) < L.paintingWidth / 2) dot(sweep, x, y, .7 + i % 4 * .6, i % 2 ? '#FFF4C8AA' : '#FFF9E8D0');
            }
        }
        if (t === 1) this.showWin();
    }

    private showWin(): void {
        if (this.reveal < 0) return;
        if (this.reveal < .25) this.audio.play('win');
        this.reveal = -1;
        this.pending.length = 0;
        this.sandSounds.length = 0;
        this.revealButton?.node.destroy();
        this.sweep?.node.destroy();
        this.particles.clear();
        this.painting.drawMask(false);
        this.painting.complete();
        this.painting.node.setPosition(0, 191);
        this.painting.node.setScale(1.065, 1.065, 1);
        this.board.root.active = this.jarGroup.active = false;
        this.notes.node.active = false;
        this.goals.node.active = false;
        this.controls.forEach(control => { control.node.active = false; });
        label(this.page, this.game.level.name + ' · 已收入画册', 0, -105, 38, 690);
        this.control(this.page, this.game.level.id === 10 ? '完成' : '下一关', 0, -247, 430, this.actions.next, true);
        this.control(this.page, '返回首页', 0, -352, 430, this.actions.home);
    }

    private dialog(title: string, body: string): Node {
        this.dismissModal();
        const group = this.modal = item(this.page, title, 0, 0, 1000, 1900);
        group.addComponent(BlockInputEvents);
        const g = graphics(group, '弹窗');
        rect(g, -550, -1050, 1100, 2100, '#3C291F89');
        card(graphics(group, '对话卡片', 0, 9), 558, 516);
        label(group, title, 0, 185, 45, 500);
        label(group, body, 0, 115, 27, 500);
        return group;
    }

    private dismissModal(): void {
        if (this.modal) { this.modal.active = false; this.modal.destroy(); this.modal = undefined; }
    }

    private renderBoard(selected = this.selected): void {
        this.board.show(this.game.grid, selected, this.move, this.ranges ? this.prediction : undefined, circle(this.time));
    }

    private renderLedger(state: LedgerState): void {
        this.displayed = state;
        const percent = Math.floor(100 * state.filled.reduce((sum, n) => sum + n, 0) / this.game.ledger.total);
        this.info.string = '剩余 ' + this.game.steps + ' 步';
        this.progress.string = percent + '%';
        this.progressBar.clear();
        rect(this.progressBar, -49, -4, 98, 8, '#233D32', 4);
        if (percent > 0) rect(this.progressBar, -49, -4, .98 * percent, 8, '#E7BA70', 4);
        this.goals.string = percent === 100 ? '所有区域已填满' : this.game.level.regions
            .flatMap((region, i) => region.stage === state.stage && state.filled[i] < region.units
                ? [region.title + ' · ' + NAMES[region.color] + '砂还差 ' + (region.units - state.filled[i])] : []).join('　');
        this.jars.forEach((jar, c) => {
            const regions = this.game.level.regions.map((region, i) => ({ region, full: state.filled[i] === region.units }))
                .filter(entry => entry.region.color === c);
            jar.update(state.stored[c], regions.some(entry => !entry.full && entry.region.stage <= state.stage) ? '需' :
                regions.some(entry => !entry.full) ? '锁' : regions.length ? '满' : '存');
        });
        this.updateControls();
    }

    private updateControls(): void {
        this.controls?.forEach((control, i) => {
            const [key, name] = TOOL_NAMES[i];
            control.enabled(key === 'undo' ? this.game.canUndo : this.game.phase === Phase.Ready && this.game.available(key));
            control.title.string = name + (this.game.infinite ? ' ∞' : ' ' + this.game.tools[key]);
        });
    }

    private clearPreview(): void { this.move = undefined; this.prediction = undefined; this.suggested = false; }

    private closePalette(): void {
        if (!this.palette) return;
        this.palette.active = false;
        this.palette.destroy();
        this.palette = undefined;
    }

    private control(parent: Node, text: string, x: number, y: number, w: number, action: () => void, primary = false, h = 76, icon?: string): Control {
        return button(parent, text, x, y, w, () => { this.audio.unlock(); this.audio.play('click'); action(); }, primary, h, icon);
    }

    private buildDebug(): void {
        const root = this.debug = item(this.page, '开发者面板', 0, 0);
        const close = this.control(root, '调试', -276, 596, 112, () => { tray.active = !tray.active; }, false, 49);
        const tray = item(root, '指标', 0, 0, 685, 390);
        // Create above the board and allow the toggle to remain interactive.
        close.node.setSiblingIndex(root.children.length - 1);
        tray.addComponent(BlockInputEvents);
        const bg = graphics(tray, '指标底板');
        rect(bg, -343, -196, 686, 392, '#FFF6E6', 23);
        this.debugText = label(tray, '', 0, 119, 18, 675, 131);
        const items: [string, () => void][] = [
            ['重开', this.actions.restart], ['前一关', () => this.actions.jump(-1)], ['后一关', () => this.actions.jump(1)],
            ['步数 +5', () => { if (this.game.phase === Phase.Ready) { this.game.steps += 5; this.renderLedger(this.displayed); } }],
            ['自动走一步', () => { const move = this.game.hint(false); if (move) this.exchange(move); }],
            ['切换画质', () => this.actions.setQuality(this.actions.quality() === 'high' ? 'low' : this.actions.quality() === 'low' ? 'medium' : 'high')],
            ['无限道具', () => { this.game.infinite = !this.game.infinite; this.updateControls(); }],
            ['画布遮罩', () => { this.mask = !this.mask; this.painting.drawMask(this.mask); }],
            ['侵染范围', () => { this.ranges = !this.ranges; this.clearPreview(); }],
        ];
        items.forEach(([name, action], i) => this.control(tray, name, (i % 3 - 1) * 214, 24 - Math.floor(i / 3) * 70, 198, action, false, 55));
        tray.active = false;
    }

    private updateDebug(fps: number): void {
        const model = this.game;
        const state = model.ledger.state;
        const sum = model.ledger.consumed();
        this.debugText!.string = [
            `FPS ${fps} · 第 ${model.level.id} 关 · ${model.phase} · 种子 ${model.level.seed} / ${model.random.state}`,
            `粒子 ${this.particles.count} · ${this.actions.quality()} · 连锁 ${model.chain} · 合法交换 ${model.phase === Phase.Ready ? model.board.legal(model.grid).length : '—'}`,
            '产砂 ' + state.produced.join(' / ') + '　暂存 ' + state.stored.join(' / '),
            '填充 ' + sum.join(' / ') + ' （红黄蓝绿橙紫）',
        ].join('\n');
    }
}
