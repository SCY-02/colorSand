import { _decorator, BlockInputEvents, Component, game, Node, UITransform } from 'cc';
import { DEBUG, PREVIEW } from 'cc/env';
import { AudioManager } from './audio/AudioManager';
import { DESIGN, fit } from './core/Layout';
import { CHAPTERS, chapterIndex, dailyLevel, Level, LEVELS, TRIALS } from './core/Levels';
import { Preferences, Quality, Save } from './core/Save';
import { createPlatform, Platform } from './platform/Platform';
import { TileArt } from './ui/BoardView';
import { GameScreen } from './ui/GameScreen';
import { PaintingView } from './ui/PaintingView';
import { button, card, dunes, graphics, GREEN, item, label, rect, tint, surface } from './ui/Ui';

const { ccclass } = _decorator;
const QUALITY: Record<Quality, string> = { low: '低', medium: '中', high: '高' };

@ccclass('Workshop')
export class Workshop extends Component {
    private page?: Node;
    private backdrop?: Node;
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
    private safeHeight: number = DESIGN.height;
    private level = 0;
    private started = false;

    start(): void {
        game.frameRate = 60;
        this.platform = createPlatform();
        this.save = new Save(this.platform.storage, LEVELS.length);
        this.audio = new AudioManager(this.node, this.save.data.preferences);
        this.tiles = new TileArt(() => this.screen?.refreshArt());
        this.desk = graphics(this.node, '晴空沙丘');
        this.backdrop = surface(this.desk.node, 'backgrounds/soft-desk', 480, 912);
        const veil = graphics(this.backdrop, '柔光');
        rect(veil, -240, -456, 480, 912, '#FFF5E396');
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
        dunes(this.desk, width, height);
        const cover = Math.max(width / 480, height / 912);
        this.backdrop?.setScale(cover, cover, 1);
    }

    private menu(): void {
        const page = this.newPage('首页');
        const title = surface(page, 'buttons/sand-title', 530, 191);
        title.setPosition(0, 526);
        const current = LEVELS[this.save.data.unlocked];
        this.preview = new PaintingView(page, current.regions, 0, 174, 648, 432);
        this.preview.complete();
        surface(page, 'icons/sugar', 142, 142).setPosition(277,-40);
        this.control(page, '设置', 285, 660, 116, () => this.settings(page, () => undefined), false, 68);
        this.control(page, '玩法试玩', -248, 660, 184, () => this.trials(), false, 68);
        const start = this.save.data.unlocked === 0 ? '开始游戏' : '继续第 ' + (this.save.data.unlocked + 1) + ' 关';
        const season = CHAPTERS[chapterIndex(current.id)];
        const subtitle = label(page, season.title + '　' + current.name, 0, -112, 34, 630);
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

    private trials(): void {
        const page = this.newPage('玩法试玩');
        label(page,'彩砂试验室',0,642,53,660).color = tint(GREEN);
        label(page,'任选一幅体验',0,566,26,680);
        const themes = ['三消与方向侵染','混色与防染膜','蓝砂管道与分流','藤蔓与二次传播','光带与彩虹砂','分层绘画与解锁'];
        TRIALS.forEach((trial,i)=>{
            if (trial.trial === 'blend' || trial.trial === 'nap') {
                this.control(page, trial.name, trial.trial === 'nap' ? 224 : -24, -634, 236, () => this.play(trial.id-1,trial),true,82);
                return;
            }
            const tile = graphics(page,trial.name,(i%2-.5)*348,336-Math.floor(i/2)*360,326,334);
            card(tile,326,334);
            surface(tile.node,'paintings/study-'+trial.id,292,194).setPosition(0,51);
            label(tile.node,trial.name,0,-78,34,300).isBold = true;
            label(tile.node,themes[i],0,-126,25,300).color = tint(GREEN);
            tile.node.on(Node.EventType.TOUCH_END,()=>{ this.audio.unlock(); this.play(trial.id-1,trial); });
        });
        this.control(page,'返回首页',-248,-634,188,()=>this.menu(),false,82);
    }

    private play(index: number, challenge?: Level): void {
        this.level = Math.min(LEVELS.length - 1, Math.max(0, index));
        const level = this.level;
        const page = this.newPage('工坊');
        this.screen = new GameScreen(page, challenge ?? LEVELS[level], this.tiles, this.audio, {
            home: () => challenge?.trial ? this.trials() : this.menu(),
            restart: () => this.play(level, challenge),
            next: () => challenge?.trial ? this.trials() : challenge ? this.play(level, dailyLevel(new Date())) :
                level + 1 < LEVELS.length ? this.play(level + 1) : this.catalog(true),
            settings: done => this.settings(page, done),
            won: score => {
                if (challenge?.trial) return;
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
        const heading = label(page, gallery ? '我的画册' : '关卡选择', 0, 654, 52, 678);
        heading.isBold = true;
        heading.color = tint(GREEN);
        const done = gallery ? this.save.data.gallery : this.save.data.completed;
        const focus = gallery ? done[done.length - 1] ?? 0 : this.save.data.unlocked;
        const currentChapter = chapterIndex(focus + 1);
        const chapter = selected ?? currentChapter;
        const season = CHAPTERS[chapter];
        const levels = LEVELS.filter(level => chapterIndex(level.id) === chapter);
        const count = levels.filter(level => done.includes(level.id - 1)).length;
        heading.color = tint(season.color);
        const offset = chapter < 4 ? 0 : 4;
        ['四季画卷', '节气花园'].forEach((title, index) => {
            const first = index * 4;
            const target = currentChapter >= first && currentChapter < first + 4 ? currentChapter : first;
            this.control(page, title, index ? 173 : -173, 553, 326,
                () => this.catalog(gallery, target), offset === first, 80);
        });
        CHAPTERS.slice(offset,offset+4).forEach((entry, slot) => {
            const index = slot + offset;
            const tab = this.control(page, entry.title, (slot - 1.5) * 175, 455, 164,
                () => this.catalog(gallery, index), index === chapter, 72);
            if (index !== chapter) tab.title.color = tint(entry.color);
        });
        const range = '第 ' + (chapter + 1) + ' 章　' + season.start + ' 至 ' + levels[levels.length - 1].id + ' 关';
        label(page, range + (gallery ? '　已收藏 ' : '　已完成 ') + count + ' / ' + levels.length,
            0, 370, 29, 660).color = tint(season.color);
        levels.forEach((level, row) => {
            const i = level.id - 1;
            const available = gallery ? this.save.data.gallery.includes(i) : i <= this.save.data.unlocked;
            const y = -91 + ((levels.length - 1) / 2 - row) * (levels.length === 2 ? 330 : 286);
            const tile = graphics(page, level.name, 0, y, 674, 260);
            if (!gallery && i === focus) rect(tile, -342, -136, 684, 272, season.color, 40);
            card(tile, 674, 260);
            rect(tile, -309, -110, 338, 226, '#BD8F62', 12);
            surface(tile.node, 'paintings/study-' + level.id, 324, 216).setPosition(-140, 3);
            label(tile.node, '第 ' + level.id + ' 关', 185, 76, 25, 245).color = tint(season.color);
            const name = label(tile.node, level.name, 185, 15, 39, 256);
            name.color = tint(season.color);
            name.isBold = true;
            const status = gallery ? (available ? '查看作品' : '通关后收藏') :
                done.includes(i) ? '已完成 · 重玩' : available ? '开始创作' : '未解锁';
            rect(tile, 82, -97, 206, 60, available ? season.color : '#EFDFCA', 30);
            label(tile.node, status, 185, -67, 29, 201).color = tint(available ? '#FFFFFF' : '#745D49');
            if (available) tile.node.on(Node.EventType.TOUCH_END, () => {
                this.audio.unlock();
                this.audio.play('click');
                if (gallery) this.exhibit(i);
                else this.play(i);
            });
        });
        this.control(page, '上一章', -246, -619, 186, () => this.catalog(gallery, chapter - 1)).enabled(chapter > 0);
        this.control(page, '返回首页', 0, -619, 260, () => this.menu(), true, 90);
        this.control(page, '下一章', 246, -619, 186, () => this.catalog(gallery, chapter + 1)).enabled(chapter < CHAPTERS.length - 1);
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
