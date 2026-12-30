import { BlockInputEvents, EventTouch, Graphics, Label, Node, UITransform, Vec3 } from 'cc';
import { AudioManager } from '../audio/AudioManager';
import { ART_HEIGHT, ART_WIDTH } from '../core/Artwork';
import { Move, Resolution } from '../core/Board';
import { Game, Phase, Round, Turn } from '../core/Game';
import { cellAt, DESIGN, GAME_LAYOUT as L, swipeNeighbor, workshopLayout } from '../core/Layout';
import { LedgerState } from '../core/Ledger';
import { Level, LEVELS, Tools } from '../core/Levels';
import { COLORS, NAMES, RECIPES, Sand } from '../core/Palette';
import { Quality } from '../core/Save';
import { Cue, Timeline, turnCues } from '../core/Timeline';
import { BoardView, sandBadge, TileArt } from './BoardView';
import { GoalCards } from './GoalCards';
import { SugarView } from './SugarView';
import { JarView } from './JarView';
import { PaintingView } from './PaintingView';
import { Particles } from './Particles';
import { button, card, Control, dot, graphics, GREEN, item, label, rect, tint } from './Ui';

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
    won(score: number): void;
    jump(delta: number): void;
    quality(): Quality;
    setQuality(q: Quality): void;
    debug(): boolean;
    vibrate(): void;
}

interface SandSoundCue { delay: number; sound: 'land' | 'release' }
interface Drag { id: number; at: number; x: number; y: number }

export class GameScreen {
    private layout = workshopLayout(DESIGN.height);
    private readonly header: Node;
    private readonly footer: Node;
    readonly game: Game;
    private readonly board: BoardView;
    private readonly jars: JarView[];
    private readonly jarGroup: Node;
    private readonly sugar: SugarView;
    private readonly painting: PaintingView;
    private readonly particles: Particles;
    private readonly info: Label;
    private readonly progress: Label;
    private readonly progressBar: Graphics;
    private readonly notes: Label;
    private readonly chaseLabel?: Label;
    private readonly chaseBadge?: Graphics;
    private readonly goals: GoalCards;
    private readonly bubble: Node;
    private readonly persistentTip: boolean;
    private lastTip = '';
    private tipUntil = 0;
    private readonly controls: Control[];
    private timeline?: Timeline<Cue>;
    private afterPour?: () => void;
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
    private readonly sandSounds: SandSoundCue[] = [];
    private readonly pigments: number[];
    private get visualFilled(): number[] { return this.painting.pour.landed; }
    private reveal = -1;
    private revealButton?: Control;
    private sweep?: Graphics;
    private pipe?: Graphics;
    private mixers: Graphics[] = [];
    private background = false;
    private destroyed = false;

    constructor(private readonly page: Node, level: Level, art: TileArt, private readonly audio: AudioManager,
        private readonly actions: GameActions) {
        this.game = new Game(level);
        this.displayed = this.game.ledger.snapshot();
        this.pigments = level.regions.map(r=>r.recipe ? RECIPES[r.recipe].particle : r.color);
        const heading = graphics(page, '工坊信息栏', 0, 651, 690, 120);
        this.header = heading.node;
        card(graphics(this.header, '关卡与目标', -141, 0), 406, 122);
        card(graphics(this.header, '步数与进度', 148, 0), 148, 116);
        const title = level.trial ? '试玩 · '+level.name : level.daily ? '每日追色 · 冬窗小猫' : '第 ' + level.id + ' 关 · ' + level.name;
        label(this.header, title, -141, 36, 27, 370, 35).isBold = true;
        this.info = label(this.header, '', 130, 14, 55, 90, 70,true);
        label(this.header, '步', 191, 12, 25, 45, 40);
        this.info.isBold = true;
        this.progress = label(this.header, '', 188, -32, 18, 52);
        this.progress.color = tint(GREEN);
        this.progressBar = graphics(this.header, '完成进度', 123, -32);
        const pause = this.control(this.header, '设置', 284, 0, 106, () => this.pause(), true, 84);
        pause.title.string = '暂停';
        this.board = new BoardView(page, level.columns, level.rows, art);
        this.jarGroup = item(page, '暂存罐组', 0, 0);
        this.jarGroup.active = level.trial !== 'nap';
        const rack = graphics(this.jarGroup, '储砂木托', 0, L.jarY - 51);
        rect(rack, -336, -8, 672, 16, '#A77D5850', 8);
        rect(rack, -336, -3, 672, 13, '#FFE8C4', 6);
        this.jars = this.jarGroup.active ? COLORS.map(c => new JarView(this.jarGroup, c)) : [];
        this.painting = new PaintingView(page, level.regions, 0, L.paintingY, L.paintingWidth, L.paintingHeight);
        this.painting.node.on(Node.EventType.TOUCH_END, (event: EventTouch) => {
            if (event.target === this.painting.node) this.inspectPainting();
        });
        this.sugar = new SugarView(page);
        if (level.mechanics?.pipe) this.pipe = graphics(this.painting.node,'蓝砂分流阀',0,128);
        if (level.trial === 'blend') {
            this.mixers = [RECIPES.cyan,RECIPES.lime].map((recipe,i)=>{
                const pot = graphics(this.painting.node, recipe.name+'调色瓶', i ? 77 : -77, 132, 140, 54);
                label(pot.node, NAMES[recipe.first]+'＋绿', 10, 1, 21, 96, 30);
                pot.node.on(Node.EventType.TOUCH_END,()=>{
                    if (this.game.choice !== i && this.game.switchTrial()) {
                        this.audio.play('select');
                        this.clearPreview();
                        this.drawMixers();
                        this.renderBoard();
                    }
                });
                return pot;
            });
        }
        this.goals = new GoalCards(this.header,level);
        this.persistentTip = !!(level.daily || level.garden || level.mechanics?.pipe ||
            level.trial === 'blend' || level.trial === 'guard' || level.trial === 'ivy');
        this.footer = item(page, '工具区', 0, 0);
        const tip = level.garden ? '用' + NAMES[level.garden.dye] + '砂侵染芽格两次，开花送调色瓶' :
            level.id === 1 ? '滑动交换，让三个同色砂块连成一线' : level.tip;
        this.bubble = item(this.footer,'提示气泡',0,0);
        const strip = graphics(this.bubble, '操作提示', 0, -599);
        rect(strip, -342, -20, 684, level.daily ? 73 : 40, '#FFFAEBEB', 20);
        this.notes = label(this.bubble, level.daily ? '完成画作后，每剩一步加 50 分' : tip, 0, -599, 25, 670, 36);
        this.notes.enableWrapText = false;
        if (level.trial === 'guard' || level.mechanics?.pipe || level.trial === 'blend') {
            this.notes.color = tint(GREEN);
            this.notes.node.on(Node.EventType.TOUCH_END,()=>{
                if (!this.game.switchTrial()) return;
                this.audio.play('select');
                this.clearPreview();
                this.drawMixers();
                this.renderBoard();
            });
        }
        if (level.daily) {
            this.chaseBadge = graphics(this.footer, '追色目标', -284, -599);
            this.chaseLabel = label(this.footer, '', 20, -599, 26, 568, 34);
            this.chaseLabel.color = tint(GREEN);
            this.notes.node.setPosition(0, -567);
            this.notes.fontSize = 22;
            this.renderChase();
        }
        this.particles = new Particles(page);
        this.controls = TOOL_NAMES.map(([key, name], i) => this.control(this.footer, name, (i - 1.5) * 172, -673, 94,
            () => this.tool(key), true, 92, key));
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

    resize(height: number): void {
        this.layout = workshopLayout(height, !!this.game.chase, this.persistentTip, this.game.level.trial === 'nap');
        const { offset, boardY, paintingWidth, paintingHeight, paintingY } = this.layout;
        this.header.setPosition(0, 651 + offset);
        this.footer.setPosition(0, -offset);
        if (this.reveal >= 0 || this.game.phase === Phase.Won) return;
        this.board.root.setPosition(0, boardY);
        this.jarGroup.setPosition(0, offset);
        this.painting.node.setPosition(0, paintingY);
        const room = Math.min(134, 370 - paintingWidth/2);
        this.sugar.node.setPosition(370-room/2, paintingY-paintingHeight/2+room/2);
        this.sugar.node.setScale(room/132, room/132, 1);
        const scale = paintingWidth / L.paintingWidth;
        this.painting.node.setScale(scale, scale, 1);
    }

    step(dt: number): void {
        if (this.destroyed || this.background || this.game.phase === Phase.Paused) return;
        dt = Math.min(.1, Math.max(dt, 0));
        this.time += dt;
        this.goals.step(dt);
        if (!this.persistentTip) {
            if (this.lastTip !== this.notes.string) {
                this.lastTip = this.notes.string;
                this.tipUntil = this.time + 3.2;
            }
            this.bubble.active = this.time < this.tipUntil || this.paint !== undefined;
        }
        const pulse = this.game.steps < 5 ? 1 + .045 * Math.sin(this.time * 4) : 1;
        this.info.node.setScale(pulse,pulse,1);
        if (!this.afterPour) this.timeline?.tick(dt);
        for (let i = this.sandSounds.length - 1; i >= 0; i--) {
            const cue = this.sandSounds[i];
            cue.delay -= dt;
            if (cue.delay > 0) continue;
            this.audio.play(cue.sound);
            this.sandSounds.splice(i, 1);
        }
        this.particles.quality = this.actions.quality();
        this.particles.step(dt);
        const pour = this.painting.pour;
        if (pour.active) {
            const amounts = this.painting.artwork.amounts;
            const before = amounts.slice();
            this.painting.step(dt);
            this.particles.drawPour(pour,this.pigments,this.layout.paintingWidth/ART_WIDTH,
                this.layout.paintingY+this.layout.paintingHeight/2);
            if (amounts.some((n,i)=>n>before[i])) {
                const filled = this.visualFilled;
                if (filled.some((n,i)=>n!==this.displayed.filled[i])) {
                    if (pour.stage>this.displayed.stage && pour.stage<this.game.ledger.stageCount) {
                        this.notes.string = !this.game.level.trial && this.game.level.regions[0].artwork ?
                            '花园绽放，获得调色瓶 × 1' : '新区域解锁，暂存的彩砂自动落下';
                    }
                    this.renderLedger({...this.displayed,filled,stage:pour.stage});
                }
                if (!this.landed) this.audio.play('land');
                this.landed = true;
                if (amounts.some((n,i)=>n>before[i] && n===this.painting.artwork.order[i].length)) this.audio.play('region');
            }
            if (!pour.active && this.afterPour) {
                const finish = this.afterPour;
                this.afterPour = undefined;
                finish();
            }
        }
        this.sugar.step(dt,this.game.phase,this.game.steps);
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
        this.afterPour = undefined;
        this.sandSounds.length = 0;
        this.particles.clear();
        this.sugar.destroy();
        this.painting.destroy();
    }

    private renderChase(): void {
        const chase = this.game.chase;
        if (!chase || !this.chaseLabel || !this.chaseBadge) return;
        this.chaseBadge.clear();
        sandBadge(this.chaseBadge, 0, 0, 38, chase.target);
        this.chaseLabel.string = '首波消' + NAMES[chase.target] + '砂　连中 ' + chase.streak + ' 次　' + chase.points + ' 分';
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
            if (this.game.chase && this.chaseLabel) {
                const chase = this.game.chase;
                if (this.prediction?.units[chase.target]) {
                    const reward = (chase.streak + 1) % 3 === 0 ? '　调色瓶 +1' : '';
                    this.chaseLabel.string = '命中' + NAMES[chase.target] + '砂　+' + Math.min(3, chase.streak + 1) * 100 + ' 分' + reward;
                } else this.renderChase();
            }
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
        if (turn.valid) this.painting.pour.checkpoint();
        this.updateControls();
        const cues = turnCues(turn, this.game.grid, !!move);
        const finish = () => {
            this.timeline = undefined;
            this.game.finish();
            this.renderBoard();
            this.renderLedger(this.game.ledger.state);
            this.renderChase();
            const chase = this.game.chase;
            if (turn.grew && this.game.growth === 2) this.notes.string = '花圃已盛开 · 调色瓶 +1';
            if (this.pipe && turn.rounds.some(round => round.abilities.length)) {
                this.notes.string = turn.rounds.flatMap(round => round.abilities.map(a =>
                    a.special === 'row' ? '天空送横消' : '湖面送竖消')).join(' · ');
            }
            if (chase && turn.valid && move) {
                this.notes.string = chase.streak ? '+' + Math.min(3, chase.streak) * 100 + ' 分' +
                    (chase.streak % 3 === 0 ? '　调色瓶 +1' : '　连中三次送调色瓶') : '未命中，下一步重新连击';
            }
            if (!turn.valid) this.notes.string = '未连成三格或田字，已还原';
            else if (turn.shuffled) this.notes.string = '砂盘已自动洗牌';
            if (this.game.phase === Phase.Won) this.win();
            if (this.game.phase === Phase.Lost) this.failure();
        };
        this.timeline = new Timeline(cues, cue => this.enter(cue), (cue, t) => {
            this.board.draw(cue, t, move, recolor, recolor === undefined ? undefined : turn.moved[recolor]);
        }, () => {
            if (this.painting.pour.active) this.afterPour = finish;
            else finish();
        });
    }

    private enter(cue: Cue): void {
        this.game.phase = cue.phase;
        if (cue.kind === 'swap') this.audio.play('swap');
        if (cue.kind === 'return') this.audio.play('invalid');
        if (cue.kind === 'tint' || cue.kind === 'paint') this.audio.play('infection');
        if (cue.kind === 'crumble') {
            this.audio.match(cue.wave ?? 0, cue.round);
            if (cue.wave) this.notes.string = '连锁 ' + (cue.wave + 1) + ' 波';
        }
        if (cue.kind === 'crumble' && cue.round) {
            if (this.game.level.mechanics?.vines) {
                this.board.showField(cue.grid,{vines:cue.round.vinesAfter});
            }
            if (cue.round.resolution.removed.some(i => cue.round!.before[i].charge === 3)) this.sugar.react(2);
            else if (cue.wave || cue.round.resolution.creations.length) this.sugar.react(1);
            this.emit(cue.round);
            this.audio.play('sand');
            if (this.actions.debug()) console.info('[彩砂物语] 消除结算', { round: (cue.wave ?? 0) + 1,
                removed: cue.round.resolution.removed, produced: cue.round.resolution.units, ledger: cue.round.ledger });
        }
        if (cue.kind === 'settle' && cue.round) {
            // The solver already knows every wave. Only expose the latest jar
            // contents here. Goals, layers and progress follow physical contact.
            this.renderLedger({...cue.round.ledger,filled:this.visualFilled,stage:this.painting.pour.stage});
        }
    }

    private landed = false;
    private emit(round: Round): void {
        const {paintingWidth, paintingHeight, paintingY, boardY, jarY} = this.layout;
        const scale = paintingWidth / L.paintingWidth;
        const source = (x:number, y:number, delay=0) =>
            [(x/paintingWidth+.5)*ART_WIDTH, (.5-(y-paintingY)/paintingHeight)*ART_HEIGHT, delay] as const;
        const jarTime = COLORS.map(()=>0);
        this.landed = false;
        this.painting.pour.emit(round, (at,region)=>{
            const [x,y] = this.board.position(at);
            if (!this.pipe || region>1) return source(x,boardY+y);
            const outlet = (region ? 78 : -78)*scale;
            const valveY = paintingY+128*scale;
            const arrival = this.particles.transfer(x,boardY+y,Sand.Blue,outlet,valveY,0,1,true);
            return source(outlet,valveY,arrival);
        }, d=>{
            if (d.recipe) {
                const recipe = RECIPES[d.recipe];
                const x = (d.region ? 77 : -77)*scale, y = paintingY+132*scale;
                const delay = Math.max(jarTime[recipe.first],jarTime[recipe.second]);
                let mixedAt = 0;
                for (const color of [recipe.first,recipe.second]) {
                    const arrival = this.particles.transfer(palettePos(color),jarY-10,color,x,y,delay,d.count/2);
                    mixedAt = Math.max(mixedAt,arrival);
                }
                this.sandSounds.push({delay,sound:'release'});
                return source(x,y,mixedAt);
            }
            const delay = jarTime[d.color];
            this.sandSounds.push({delay,sound:'release'});
            return source(palettePos(d.color),jarY-32,delay);
        }, at=>{
            if (!this.jarGroup.active) return;
            const color = round.before[at].color;
            const [x,y] = this.board.position(at);
            const arrival = this.particles.transfer(x,boardY+y,color,palettePos(color),jarY+26);
            jarTime[color] = Math.max(jarTime[color],arrival);
        });
    }

    private tool(key: keyof Tools): void {
        const model = this.game;
        if (key === 'undo') {
            if (!model.undo()) return;
            this.dismissModal();
            this.sandSounds.length = 0;
            this.particles.clear();
            this.painting.undo();
            this.selected = -1;
            this.paint = undefined;
            this.clearPreview();
            this.renderBoard();
            this.sugar.react(0);
            this.renderLedger(model.ledger.state,true);
            this.renderChase();
            if (!this.pipe && !model.level.garden) this.notes.string = '已撤销，可以试试另一种交换';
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
            this.painting.pour.checkpoint();
            model.phase = Phase.Refill;
            this.timeline = new Timeline<Cue>([{ kind: 'shuffle', phase: Phase.Refill, seconds: .25, grid: model.grid }],
                cue => this.enter(cue), (cue, t) => this.board.draw(cue, t), () => {
                    this.timeline = undefined;
                    model.finish();
                    this.notes.string = '砂盘已洗牌';
                    this.renderChase();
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
        const group = this.palette = item(this.footer, '调色选择', 0, 78);
        const backing = graphics(group, '调色瓶托盘', 0, -650);
        card(backing, 694, 98);
        const colors = COLORS.filter(c => !this.game.level.mechanics?.mixOnly?.includes(c));
        colors.forEach((c, index) => {
            const control = this.control(group, NAMES[c], (index - (colors.length - 1) / 2) * 100 - 16, -650, 85, () => {
                if (this.game.phase !== Phase.Ready) return;
                this.paint = c;
                this.closePalette();
                this.notes.string = '点击一块普通砂块，将它调成' + NAMES[c] + '色';
            }, false, 76);
            control.title.node.setPosition(17, 1);
            sandBadge(graphics(control.node, '彩砂色样'), -17, 1, 32, c);
        });
        this.control(group, '×', 302, -650, 72, () => this.closePalette(), false, 76);
    }

    private inspectPainting(): void {
        if (this.modal || this.pointer || this.timeline || this.game.phase!==Phase.Ready) return;
        this.closePalette();
        this.clearPreview();
        this.game.pause();
        const overlay = this.modal = item(this.page,'查看沙画',0,0,2400,3200);
        overlay.addComponent(BlockInputEvents);
        rect(graphics(overlay,'柔光幕'),-1200,-1600,2400,3200,'#362517DA');
        this.painting.preview(overlay);
        label(overlay,this.game.level.name,0,314,39,670).color=tint('#FFFAEF');
        label(overlay,'点击返回',0,-308,28,600,44,true).color=tint('#FFFAEF');
        overlay.on(Node.EventType.TOUCH_END,()=>{
            this.dismissModal();
            this.game.resume();
            this.renderBoard();
        });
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
        const modal = this.dialog('游戏暂停', this.game.level.name + '　剩余 ' + this.game.steps + ' 步');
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
        this.control(modal, this.game.level.trial ? '换玩法' : '首页', 111, -171, 198, this.actions.home);
    }

    private failure(): void {
        const result = this.game.chase ? '　追色 ' + this.game.chase.points + ' 分，通关后记录' : '';
        const modal = this.dialog('步数用完了', '已完成 ' + Math.floor(this.game.ledger.progress * 100) + '%' + result);
        this.control(modal, '再试一次', 0, 0, 420, this.actions.restart, true);
        if (this.game.canUndo) this.control(modal, '撤销最后一步', 0, -99, 420, () => this.tool('undo'));
        this.control(modal, this.game.level.trial ? '换玩法' : '返回首页', 0, -190, 420, this.actions.home);
    }

    private win(): void {
        this.actions.won(this.game.dailyScore);
        this.actions.vibrate();
        this.sugar.node.active = false;
        this.reveal = 0;
        if (this.pipe) this.pipe.node.active = false;
        this.controls.forEach(control => { control.node.active = false; });
        this.sweep = graphics(this.painting.node, '扫去浮砂');
        this.footer.active = false;
        this.revealButton = this.control(this.page, '跳过', 262, -660, 123, () => this.showWin());
    }

    private animateReveal(dt: number): void {
        const previous = this.reveal;
        this.reveal += dt;
        if (previous < 1.36 && this.reveal >= 1.36) {
            this.sugar.node.active = true;
            this.sugar.celebrate();
        }
        if (previous < .25 && this.reveal >= .25) this.audio.play('win');
        if (this.reveal < .52) return;
        this.header.active = false;
        const t = Math.min(1, (this.reveal - .52) / .88);
        const eased = t*t*(3-2*t);
        this.board.root.setPosition(0, this.layout.boardY + eased * 1050);
        this.jarGroup.setPosition(0, this.layout.offset + eased * 1050);
        this.painting.node.setPosition(0, this.layout.paintingY + eased * (156 - this.layout.paintingY));
        const initialScale = this.layout.paintingWidth / L.paintingWidth;
        const scale = initialScale + (1.56 - initialScale) * eased;
        this.painting.node.setScale(scale, scale, 1);
        if (this.sweep && t > .55) {
            const sweep = this.sweep;
            sweep.clear();
            const p = Math.max(0, Math.min(1,(this.reveal-1.16)/.94));
            const front = (p*p*(3-2*p)-.5)*550;
            // A narrow moving glint clipped to the image. The visual grains never enter the ledger.
            for (let row = -138; row < 140; row += 4) {
                const x = front - row*.21;
                if (x > -203 && x < 203) rect(sweep,x-7,row,14,4,'#FFFCE861');
                if (x > -186 && x < 186) rect(sweep,x-24,row,48,4,'#FFEDAB23');
            }
            for (let i = 0; i < 196; i++) {
                const u = i*179 % 411 - 205, v = i*107 % 269 - 134;
                const travel = Math.max(0, front-v*.21-u);
                const x = u + travel*(.76+(i%9)*.06);
                const y = v + Math.sin(travel*.04)*5 - travel*travel*.0018;
                const radius = (.55+i%5*.27)*Math.max(0,1-travel/145);
                if (radius>.15 && Math.abs(x)<210 && Math.abs(y)<140) {
                    dot(sweep,x+1,y-1,radius,'#71461B70');
                    dot(sweep,x,y,radius,i%3 ? '#FFE7A9DD' : '#FFFBEC');
                }
            }
        }
        if (this.sweep && this.reveal > 1.34) {
            const progress = (this.reveal - 1.34)/1.08;
            for (let i=0; i<22; i++) {
                const glow = Math.max(0,Math.sin((progress*1.65 - (i*7%22)/32)*Math.PI));
                if (glow <= 0) continue;
                const x = (i*127%390)-195, y = (i*71%248)-124;
                rect(this.sweep,x-glow*5,y-.65,10*glow,1.3,'#FFFAE5',.6);
                rect(this.sweep,x-.65,y-glow*6,1.3,12*glow,'#FFFFFF',.6);
            }
        }
        if (this.reveal >= 2.42) this.showWin();
    }

    private showWin(): void {
        if (this.reveal < 0) return;
        if (this.reveal < .25) this.audio.play('win');
        if (this.reveal < 1.36) {
            this.sugar.node.active = true;
            this.sugar.celebrate();
        }
        this.header.active = false;
        this.reveal = -1;
        this.sandSounds.length = 0;
        this.revealButton?.node.destroy();
        this.sweep?.node.destroy();
        this.particles.clear();
        this.painting.drawMask(false);
        this.painting.complete();
        this.painting.node.setPosition(0, 156);
        this.painting.node.setScale(1.56, 1.56, 1);
        this.board.root.active = this.jarGroup.active = false;
        this.notes.node.active = false;

        this.controls.forEach(control => { control.node.active = false; });
        const chase = this.game.chase;
        if (chase) {
            this.chaseLabel!.node.active = this.chaseBadge!.node.active = false;
            label(this.page, '每日追色 · ' + this.game.dailyScore + ' 分', 0, -173, 40, 690);
            label(this.page, '追色 ' + chase.points + ' 分　余步奖励 ' + this.game.steps * 50 + ' 分', 0, -228, 24, 650);
        } else label(this.page, this.game.level.name + (this.game.level.trial ? ' · 试玩完成' : ' · 已收入画册'), 0, -173, 38, 690);
        if (this.game.level.trial) {
            this.control(this.page,'换玩法',0, -335, 462,this.actions.home,true);
            this.control(this.page,'再玩一次',0, -446, 462,this.actions.restart);
            return;
        }
        this.control(this.page, chase ? '再战一次' : this.game.level.id === LEVELS.length ? '完成' : '下一关', 0, -335, 462, this.actions.next, true);
        this.control(this.page, '返回首页', 0, -446, 462, this.actions.home);
    }

    private dialog(title: string, body: string): Node {
        this.dismissModal();
        const group = this.modal = item(this.page, title, 0, 0, 1000, 1900);
        group.addComponent(BlockInputEvents);
        const g = graphics(group, '弹窗');
        rect(g, -550, -1050, 1100, 2100, '#3C291F89');
        card(graphics(group, '对话卡片', 0, 9), 558, 516);
        label(group, title, 0, 185, 45, 500).isBold = true;
        label(group, body, 0, 115, 27, 500);
        return group;
    }

    private dismissModal(): void {
        if (this.modal) { this.modal.active = false; this.modal.destroy(); this.modal = undefined; }
    }

    private renderBoard(selected = this.selected): void {
        if (this.paint === undefined && (this.game.level.trial || this.pipe)) this.notes.string = this.game.trialTip;
        if (this.pipe) {
            const g = this.pipe;
            g.clear();
            g.node.active = [0,1].some(i => this.game.ledger.state.filled[i] < this.game.level.regions[i].units);
            rect(g,-87,-8,174,16,'#60422B',8);
            rect(g,this.game.choice ? 0 : -81,-4,81,8,'#75D7FF',4);
            for (const x of [-78,78]) dot(g,x,0,7,'#FFF3C1');
            dot(g,0,0,12,'#D99A4C');
            dot(g,this.game.choice ? 5 : -5,0,5,'#FFFAE1');
        }
        const garden = this.game.level.garden;
        if (garden) {
            this.board.beds(garden.beds,garden.dye,this.game.growth);
            if (this.paint === undefined) {
                const required = this.game.level.objectives?.includes('bloom');
                this.notes.string = this.game.growth === 2 ? '花圃已盛开 · 调色瓶 +1' :
                    (required ? '必须开花' : '开花送调色瓶') + ' · 用' + NAMES[garden.dye] +
                    '砂侵染芽格 ' + this.game.growth + '/2';
            }
        }
        if (this.move && this.prediction && (garden || this.game.level.mechanics)) {
            const effects = this.game.previewMechanics(this.move, this.prediction);
            if (effects.grow) this.notes.string = '侵染芽格 · ' + (this.game.growth + 1) + '/2';
            if (effects.broken.length) this.notes.string = '破藤 × ' + effects.broken.length;
            if (effects.abilities.length) this.notes.string = effects.abilities.map(a =>
                a.special === 'row' ? '天空送横消' : '湖面送竖消').join(' · ');
        }
        this.board.show(this.game.grid, selected, this.move, this.ranges ? this.prediction : undefined, circle(this.time));
        if (this.game.level.trial || this.game.level.mechanics?.vines) this.board.showField(this.game.grid,this.game.field);
    }

    private drawMixers(): void {
        this.mixers.forEach((pot,i)=>{
            pot.node.active = this.displayed.stage === 0;
            const recipe = i ? RECIPES.lime : RECIPES.cyan;
            pot.clear();
            rect(pot,-70,-21,140,42,i===this.game.choice ? GREEN : '#B69C78',20);
            rect(pot,-66,-17,132,34,'#FFFAEB',17);
            dot(pot,-46,0,11,recipe.hex);
        });
    }

    private renderLedger(state: LedgerState, restore = false): void {
        if (this.game.level.trial==='layers') this.painting.showLayers((state.stage+1)*2);
        this.displayed = state;
        this.drawMixers();
        const percent = Math.floor(100 * state.filled.reduce((sum, n) => sum + n, 0) / this.game.ledger.total);
        this.info.string = String(this.game.steps);
        this.info.color = tint(this.game.steps < 5 ? '#DF662F' : '#744529');
        this.progress.string = percent + '%';
        this.progressBar.clear();
        rect(this.progressBar, -37, -7, 74, 14, '#E8D9BC', 7);
        if (percent > 0) rect(this.progressBar, -37, -7, .74 * percent, 14, '#39A77A', 7);
        this.goals.update(state,restore);
        this.jars.forEach((jar, c) => {
            const regions = this.game.level.regions.map((region, i) => ({ region, full: state.filled[i] === region.units }))
                .filter(({region:r}) => r.color === c || (r.recipe && RECIPES[r.recipe].second === c));
            jar.update(state.stored[c], regions.some(entry => !entry.full && entry.region.stage <= state.stage) ? '需' :
                regions.some(entry => !entry.full) ? '锁' : regions.length ? '满' : '存',restore);
        });
        this.updateControls();
    }

    private updateControls(): void {
        const locked = this.game.phase !== Phase.Ready;
        this.controls?.forEach((control, i) => {
            control.lockInput(locked);
            if (locked) return;
            const [key, name] = TOOL_NAMES[i];
            control.enabled(key === 'undo' ? this.game.canUndo : this.game.available(key));
            if (control.count) control.count.string = this.game.infinite ? '∞' : String(this.game.tools[key]);
        });
    }

    private clearPreview(): void {
        this.move = undefined;
        this.prediction = undefined;
        this.suggested = false;
        this.renderChase();
    }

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
