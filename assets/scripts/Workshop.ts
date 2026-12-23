import { _decorator, BlockInputEvents, Component, game, Node, UITransform } from 'cc';
import { DEBUG, PREVIEW } from 'cc/env';
import { AudioManager } from './audio/AudioManager';
import { DESIGN, fit } from './core/Layout';
import { LEVELS } from './core/Levels';
import { HEX } from './core/Palette';
import { Preferences, Quality, Save } from './core/Save';
import { createPlatform, Platform } from './platform/Platform';
import { TileArt } from './ui/BoardView';
import { GameScreen } from './ui/GameScreen';
import { PaintingView } from './ui/PaintingView';
import { button, dot, graphics, GREEN, item, label, rect, tint } from './ui/Ui';

const { ccclass } = _decorator;
const QUALITY: Record<Quality, string> = { low: '低', medium: '中', high: '高' };

@ccclass('Workshop')
export class Workshop extends Component {
    private page?: Node;
    private desk?: ReturnType<typeof graphics>;
    private screen?: GameScreen;
    private preview?: PaintingView;
    private platform!: Platform;
    private save!: Save;
    private audio!: AudioManager;
    private tiles!: TileArt;
    private cleanup?: () => void;
    private dev = false;
    private layout = '';
    private level = 0;
    private started = false;

    start(): void {
        game.frameRate = 60;
        this.platform = createPlatform();
        this.save = new Save(this.platform.storage, LEVELS.length);
        this.audio = new AudioManager(this.node, this.save.data.preferences);
        this.tiles = new TileArt(() => this.screen?.refreshArt());
        this.desk = graphics(this.node, '浅橡木桌面');
        this.started = true;
        this.cleanup = this.platform.lifecycle(
            () => { this.audio.suspend(true); this.screen?.setBackground(true); },
            () => { this.audio.suspend(false); this.screen?.setBackground(false); this.resize(true); },
        );
        this.menu();
    }

    onDestroy(): void {
        this.cleanup?.();
        this.screen?.destroy();
        this.preview?.destroy();
        this.tiles?.destroy();
        this.audio?.destroy();
    }

    update(dt: number): void {
        if (!this.started) return;
        this.resize();
        this.screen?.step(dt);
    }

    private newPage(name: string): Node {
        this.screen?.destroy();
        this.preview?.destroy();
        this.screen = undefined;
        this.preview = undefined;
        if (this.page) {
            this.page.active = false;
            this.page.destroy();
        }
        this.page = item(this.node, name, 0, 0, DESIGN.width, DESIGN.height);
        this.resize(true);
        return this.page;
    }

    private resize(force = false): void {
        const { width, height } = this.node.getComponent(UITransform)!;
        const size = width + 'x' + height;
        if ((!force && this.layout === size) || width <= 0 || height <= 0) return;
        this.layout = size;
        const geometry = fit(width, height, this.platform.safeInsets(width, height));
        this.page?.setScale(geometry.scale, geometry.scale, 1);
        this.page?.setPosition(geometry.x, geometry.y);
        if (!this.desk) return;
        this.desk.clear();
        rect(this.desk, -width / 2, -height / 2, width, height, '#F5EFE3');
        for (let i = 1; i < 61; i++) {
            const y = -height / 2 + i / 62 * height;
            rect(this.desk, -width / 2, y, width, i % 5 ? .8 : 1.3, i % 5 ? '#EBDAC640' : '#D3AF8935');
        }
        for (let i = 0; i < 156; i++) {
            const x = (i * 37 % 157 / 157 - .5) * width;
            const y = (i * 67 % 157 / 157 - .5) * height;
            dot(this.desk, x, y, i % 3 * .4 + .5, '#AA794A27');
        }
    }

    private menu(): void {
        const page = this.newPage('首页');
        const heading = graphics(page, '题签', 0, 552);
        rect(heading, -69, 121, 138, 37, '#E8D1B0', 18);
        HEX.forEach((pigment, i) => dot(heading, (i - 2.5) * 18, 139, 5.4, pigment));
        label(page, '彩砂物语', 0, 555, 76, 680);
        label(page, '把一粒粒彩砂，铺成一幅画', 0, 468, 27, 635);
        this.preview = new PaintingView(page, LEVELS[9].regions, 0, 167, 594, 396);
        this.preview.complete();
        const start = this.save.data.unlocked === 0 ? '开始游戏' : '继续第 ' + (this.save.data.unlocked + 1) + ' 关';
        this.control(page, start, 0, -189, 490, () => this.play(this.save.data.unlocked), true);
        this.control(page, '关卡选择', -128, -301, 235, () => this.catalog(false));
        this.control(page, '我的画册', 128, -301, 235, () => this.catalog(true));
        this.control(page, '设置', 0, -409, 490, () => this.settings(page, () => undefined));
    }

    private play(index: number): void {
        this.level = Math.min(LEVELS.length - 1, Math.max(0, index));
        const level = this.level;
        const page = this.newPage('工坊');
        this.screen = new GameScreen(page, LEVELS[level], this.tiles, this.audio, {
            home: () => this.menu(),
            restart: () => this.play(level),
            next: () => level + 1 < LEVELS.length ? this.play(level + 1) : this.catalog(true),
            settings: done => this.settings(page, done),
            won: () => this.save.win(level),
            jump: delta => this.play(level + delta),
            quality: () => this.save.data.preferences.quality,
            setQuality: quality => this.set({ quality }),
            debug: () => this.dev,
            vibrate: () => this.platform.vibrate(),
        });
    }

    private catalog(gallery: boolean): void {
        const page = this.newPage(gallery ? '画册' : '关卡选择');
        label(page, gallery ? '我的画册' : '关卡选择', 0, 668, 57, 678);
        if (gallery && !this.save.data.gallery.length) {
            label(page, '完成一幅沙画后，作品会收入这里。', 0, 244, 30, 680);
            this.control(page, '开始游戏', 0, 126, 420, () => this.play(this.save.data.unlocked), true);
        } else LEVELS.forEach((level, i) => {
            const available = gallery ? this.save.data.gallery.includes(i) : i <= this.save.data.unlocked;
            const x = i % 2 ? 176 : -176, y = 510 - Math.floor(i / 2) * 199;
            const tile = graphics(page, level.name, x, y, 321, 162);
            rect(tile, -161, -82, 322, 162, '#AE8D6D66', 21);
            rect(tile, -160, -77, 320, 160, available ? '#FFF8E8' : '#E8DCC9', 21);
            const stamp = label(tile.node, String(i + 1).padStart(2, '0'), 0, 44, 22, 132);
            stamp.color = tint(available ? GREEN : '#816D58');
            label(tile.node, available ? level.name : '未解锁', 0, 5, 29, 304);
            level.regions.slice(0, 6).forEach((region, r, list) => {
                dot(tile, (r - (list.length - 1) / 2) * 23, -42, 6.5, available ? HEX[region.color] : '#C6B7A5');
            });
            if (available) tile.node.on(Node.EventType.TOUCH_END, () => {
                this.audio.unlock();
                this.audio.play('click');
                if (gallery) this.exhibit(i);
                else this.play(i);
            });
        });
        this.control(page, '返回首页', 0, -601, 420, () => this.menu());
    }

    private exhibit(i: number): void {
        const page = this.newPage('作品展台');
        label(page, LEVELS[i].name, 0, 490, 52, 677);
        this.preview = new PaintingView(page, LEVELS[i].regions, 0, 136, 627, 418);
        this.preview.complete();
        this.control(page, '返回画册', 0, -266, 420, () => this.catalog(true));
    }

    private settings(parent: Node, done: () => void): void {
        const root = item(parent, '设置弹窗', 0, 0, 1100, 2100);
        root.addComponent(BlockInputEvents);
        const panel = graphics(root, '设置面板');
        rect(panel, -580, -1100, 1160, 2200, '#3D2A237E');
        rect(panel, -305, -329, 610, 665, '#B38860', 31);
        rect(panel, -303, -317, 606, 653, '#FFF7E7', 31);
        label(root, '设置', 0, 273, 50, 520);
        const sound = this.control(root, '', -138, 140, 247, () => {
            this.set({ sound: !this.save.data.preferences.sound });
            refresh();
        });
        const music = this.control(root, '', 138, 140, 247, () => {
            this.set({ music: !this.save.data.preferences.music });
            refresh();
        });
        const volume = label(root, '', 0, 42, 29, 275);
        this.control(root, '−', -190, 42, 86, () => { this.volume(-1); refresh(); });
        this.control(root, '+', 190, 42, 86, () => { this.volume(1); refresh(); });
        const quality = this.control(root, '', 0, -63, 515, () => {
            const order: Quality[] = ['low', 'medium', 'high'];
            this.set({ quality: order[(order.indexOf(this.save.data.preferences.quality) + 1) % order.length] });
            refresh();
        });
        const debug = DEBUG || PREVIEW ? this.control(root, '', 0, -155, 515, () => { this.dev = !this.dev; refresh(); }) : undefined;
        this.control(root, '返回', 0, -252, 515, () => {
            root.active = false;
            root.destroy();
            done();
        }, true);
        const refresh = () => {
            const pref = this.save.data.preferences;
            sound.title.string = '音效 · ' + (pref.sound ? '开' : '关');
            music.title.string = '音乐 · ' + (pref.music ? '开' : '关');
            volume.string = '音量 ' + Math.round(pref.volume * 100) + '%';
            quality.title.string = '画质 · ' + QUALITY[pref.quality];
            if (debug) debug.title.string = '开发者面板 · ' + (this.dev ? '开' : '关');
        };
        refresh();
    }

    private set(preferences: Partial<Preferences>): void {
        this.save.update(preferences);
        this.audio.settings(this.save.data.preferences);
    }

    private volume(delta: number): void {
        this.set({ volume: Math.round(this.save.data.preferences.volume * 100 + 10 * delta) / 100 });
    }

    private control(parent: Node, text: string, x: number, y: number, w: number, run: () => void, primary = false) {
        return button(parent, text, x, y, w, () => {
            this.audio.unlock();
            this.audio.play('click');
            run();
        }, primary);
    }
}
