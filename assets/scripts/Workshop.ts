import { _decorator, BlockInputEvents, Component, game, Node, UITransform } from 'cc';
import { DEBUG, PREVIEW } from 'cc/env';
import { AudioManager } from './audio/AudioManager';
import { DESIGN, fit } from './core/Layout';
import { CHAPTERS, chapterIndex, dailyLevel, Level, LEVELS } from './core/Levels';
import { HEX } from './core/Palette';
import { Preferences, Quality, Save } from './core/Save';
import { createPlatform, Platform } from './platform/Platform';
import { TileArt } from './ui/BoardView';
import { GameScreen } from './ui/GameScreen';
import { PaintingView } from './ui/PaintingView';
import { button, card, dot, graphics, GREEN, item, label, rect, tint, surface, wood } from './ui/Ui';

const { ccclass } = _decorator;
const QUALITY: Record<Quality, string> = { low: '低', medium: '中', high: '高' };

@ccclass('Workshop')
export class Workshop extends Component {
    private page?: Node;
    private desk?: ReturnType<typeof graphics>;
    private deskArt?: Node;
    private screen?: GameScreen;
    private preview?: PaintingView;
    private platform!: Platform;
    private save!: Save;
    private audio!: AudioManager;
    private tiles!: TileArt;
    private cleanup?: () => void;
    private dev = false;
    private layout = '';
    private safeHeight: number = DESIGN.height;
    private level = 0;
    private started = false;

    start(): void {
        game.frameRate = 60;
        this.platform = createPlatform();
        this.save = new Save(this.platform.storage, LEVELS.length);
        this.audio = new AudioManager(this.node, this.save.data.preferences);
        this.tiles = new TileArt(() => this.screen?.refreshArt());
        this.desk = graphics(this.node, '浅橡木桌面');
        this.deskArt = surface(this.desk.node, 'backgrounds/atelier', DESIGN.width, DESIGN.height);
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
        const insets = this.platform.safeInsets(width, height);
        const geometry = fit(width, height, insets);
        this.safeHeight = (height - insets.top - insets.bottom) / geometry.scale;
        this.screen?.resize(this.safeHeight);
        this.page?.setScale(geometry.scale, geometry.scale, 1);
        this.page?.setPosition(geometry.x, geometry.y);
        if (!this.desk) return;
        const cover = Math.max(width / 1080, height / 2400);
        this.deskArt?.getComponent(UITransform)?.setContentSize(1080 * cover, 2400 * cover);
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
        const heading = graphics(page, '题签', 0, 545);
        HEX.forEach((pigment, i) => dot(heading, (i - 2.5) * 29, 92, 9, pigment));
        const title = label(page, '彩砂物语', 0, 543, 103, 600);
        title.isBold = true;
        title.color = tint(GREEN);
        const frame = graphics(page, '工坊封面', 0, 183);
        wood(frame, 682, 520);
        surface(frame.node, 'paintings/atelier-cover', 632, 474);
        this.control(page, '设置', 285, 653, 116, () => this.settings(page, () => undefined));
        const start = this.save.data.unlocked === 0 ? '开始游戏' : '继续第 ' + (this.save.data.unlocked + 1) + ' 关';
        const current = LEVELS[this.save.data.unlocked];
        const season = CHAPTERS[chapterIndex(current.id)];
        const subtitle = label(page, season.title + '　' + current.name, 0, -132, 30, 560);
        subtitle.isBold = true;
        subtitle.color = tint(season.color);
        this.control(page, start, 0, -237, 522, () => this.play(this.save.data.unlocked), true, 116);
        this.control(page, '关卡选择', -174, -605, 316, () => this.catalog(false), false, 92);
        this.control(page, '我的画册', 174, -605, 316, () => this.catalog(true), false, 92);
        const challenge = graphics(page, '每日画笺', 0, -425);
        card(challenge, 664, 146);
        const day = dailyLevel(new Date()).daily;
        const record = this.save.data.daily;
        surface(challenge.node, 'blocks/sand-purple', 94, 94).setPosition(-257, 0);
        label(challenge.node, record && record.day === day ? '今日最高 ' + record.best + ' 分' : '冬窗小猫 · 32 步', -55, 23, 30, 300).isBold = true;
        label(challenge.node, '连中三次送调色瓶', -55, -22, 25, 300).color = tint(GREEN);
        this.control(challenge.node, '每日追色', 205, 0, 208, () => this.play(9, dailyLevel(new Date())), true, 86);
    }

    private play(index: number, challenge?: Level): void {
        this.level = Math.min(LEVELS.length - 1, Math.max(0, index));
        const level = this.level;
        const page = this.newPage('工坊');
        this.screen = new GameScreen(page, challenge ?? LEVELS[level], this.tiles, this.audio, {
            home: () => this.menu(),
            restart: () => this.play(level, challenge),
            next: () => challenge ? this.play(level, dailyLevel(new Date())) :
                level + 1 < LEVELS.length ? this.play(level + 1) : this.catalog(true),
            settings: done => this.settings(page, done),
            won: score => {
                if (challenge?.daily) this.save.recordDaily(challenge.daily, score);
                else this.save.win(level);
            },
            jump: delta => this.play(level + delta),
            quality: () => this.save.data.preferences.quality,
            setQuality: quality => this.set({ quality }),
            debug: () => !challenge && this.dev,
            vibrate: () => this.platform.vibrate(),
        });
        this.screen.resize(this.safeHeight);
    }

    private catalog(gallery: boolean, selected?: number): void {
        const page = this.newPage(gallery ? '画册' : '关卡选择');
        const heading = label(page, gallery ? '我的画册' : '关卡选择', 0, 644, 56, 678);
        heading.isBold = true;
        heading.color = tint(GREEN);
        const done = gallery ? this.save.data.gallery : this.save.data.completed;
        const focus = gallery ? done[done.length - 1] ?? 0 : this.save.data.unlocked;
        const chapter = selected ?? chapterIndex(focus + 1);
        const season = CHAPTERS[chapter];
        const levels = LEVELS.filter(level => chapterIndex(level.id) === chapter);
        const count = levels.filter(level => done.includes(level.id - 1)).length;
        heading.color = tint(season.color);
        label(page, (gallery ? '本章已收藏 ' : '本章已完成 ') + count + ' / ' + levels.length, 0, 567, 27, 480);
        CHAPTERS.forEach((entry, index) => {
            const tab = this.control(page, entry.title, (index - 1.5) * 175, 463, 164,
                () => this.catalog(gallery, index), index === chapter, 82);
            if (index !== chapter) tab.title.color = tint(entry.color);
        });
        levels.forEach((level, row) => {
            const i = level.id - 1;
            const available = gallery ? this.save.data.gallery.includes(i) : i <= this.save.data.unlocked;
            const y = -68 + ((levels.length - 1) / 2 - row) * 318;
            const tile = graphics(page, level.name, 0, y, 674, 284);
            card(tile, 674, 284);
            rect(tile, -319, -119, 362, 242, '#BD8F62', 12);
            surface(tile.node, 'paintings/study-' + level.id, 348, 232).setPosition(-138, 2);
            label(tile.node, '第 ' + level.id + ' 关', 185, 76, 25, 245).color = tint(season.color);
            const name = label(tile.node, level.name, 185, 15, 39, 256);
            name.color = tint(season.color);
            name.isBold = true;
            const status = gallery ? (available ? '查看作品' : '通关后收藏') :
                done.includes(i) ? '已完成 · 重玩' : available ? '开始创作' : '未解锁';
            rect(tile, 82, -97, 206, 60, available ? season.color : '#EFDFCA', 30);
            label(tile.node, status, 185, -67, 25, 201).color = tint(available ? '#FFFFFF' : '#745D49');
            if (available) tile.node.on(Node.EventType.TOUCH_END, () => {
                this.audio.unlock();
                this.audio.play('click');
                if (gallery) this.exhibit(i);
                else this.play(i);
            });
        });
        this.control(page, '返回首页', 0, -623, 400, () => this.menu(), true, 96);
    }

    private exhibit(i: number): void {
        const page = this.newPage('作品展台');
        label(page, LEVELS[i].name, 0, 490, 52, 677);
        this.preview = new PaintingView(page, LEVELS[i].regions, 0, 136, 627, 418);
        this.preview.complete();
        this.control(page, '返回画册', 0, -266, 420, () => this.catalog(true, chapterIndex(i + 1)));
    }

    private settings(parent: Node, done: () => void): void {
        const root = item(parent, '设置弹窗', 0, 0, 1100, 2100);
        root.addComponent(BlockInputEvents);
        const panel = graphics(root, '设置面板');
        rect(panel, -580, -1100, 1160, 2200, '#3D2A237E');
        card(graphics(root, '设置卡片', 0, 7), 610, 665);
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

    private control(parent: Node, text: string, x: number, y: number, w: number, run: () => void, primary = false, height = 80) {
        return button(parent, text, x, y, w, () => {
            this.audio.unlock();
            this.audio.play('click');
            run();
        }, primary, height);
    }
}
