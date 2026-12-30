import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { cc, store, loaded } = require('./cocos-double.cjs');
const { Workshop } = require('../.test-output/runtime/Workshop.js');
const { Game } = require('../.test-output/runtime/core/Game.js');
const { LEVELS } = require('../.test-output/runtime/core/Levels.js');
const { GameScreen } = require('../.test-output/runtime/ui/GameScreen.js');
const { TileArt, BoardView } = require('../.test-output/runtime/ui/BoardView.js');
const { AudioManager } = require('../.test-output/runtime/audio/AudioManager.js');
const { createPlatform } = require('../.test-output/runtime/platform/Platform.js');
const { Node, UITransform, Label } = cc;
const event = Node.EventType;

function boot() {
    store.clear();
    const root = new Node('Canvas');
    root.addComponent(UITransform).setContentSize(750, 1624);
    const workshop = root.addComponent(Workshop);
    workshop.start();
    return { root, workshop };
}
function find(node, name) {
    if (!node.active) return;
    if (node.name === name || (node.listenerCount(event.TOUCH_END) &&
        node.children.some(child => child.getComponent(Label)?.string === name))) return node;
    for (const child of node.children) {
        const result = find(child, name);
        if (result) return result;
    }
}
function text(node, value) {
    return !!node.active && (node.getComponent(Label)?.string === value || node.children.some(child => text(child, value)));
}
function click(root, name) {
    const control = find(root, name);
    assert.ok(control, 'Missing control: ' + name);
    control.emit(event.TOUCH_START);
    control.emit(event.TOUCH_END);
}
function tick(workshop, seconds) {
    for (let i = 0; i < seconds * 60; i++) workshop.update(1 / 60);
}
function touch(board, kind, index, id = 1, offset = [0, 0]) {
    const side = (board.getComponent(UITransform).width - 59) / 7;
    const x = (index % 7 - 3) * side + offset[0], y = (3 - Math.floor(index / 7)) * side + offset[1];
    board.emit(kind, { getID: () => id, getUILocation: () => board.point(x, y) });
}

test('home start and continue labels keep the large single-line style between the decorations', () => {
    const {root, workshop} = boot();
    for (const level of [1, 2, 18, LEVELS.length]) {
        workshop.save.data.unlocked = level - 1;
        workshop.menu();
        assert.equal(workshop.preview.regions, LEVELS[level - 1].regions);
        const control = find(root, level === 1 ? '开始游戏' : '继续第 ' + level + ' 关');
        const title = control.children[0].getComponent(Label);
        assert.equal(title.enableWrapText, false);
        assert.ok(title.fontSize >= control.getComponent(UITransform).height * .55);
        assert.ok(title.lineHeight <= title.node.getComponent(UITransform).height);
        assert.equal(title.node.getComponent(UITransform).width, 386);
    }
    workshop.onDestroy();
});

test('all trials are available without campaign progress and do not write gallery records', () => {
    const {root,workshop}=boot();
    click(root,'玩法试玩');
    for(const level of require('../.test-output/runtime/core/Levels.js').TRIALS){
        click(root,level.name);
        assert.equal(workshop.screen.game.level.trial,level.trial);
        workshop.screen.actions.won(0);
        assert.equal(store.has('colorsand-save'),false);
        click(root,'设置');
        click(root,'换玩法');
    }
    workshop.onDestroy();
});

test('nap trial pours straight into the relief, undoes and finishes through board input', () => {
    const {root,workshop}=boot();
    click(root,'玩法试玩');
    click(root,'午睡的小猫');
    const screen=workshop.screen, game=screen.game, board=find(root,'三消棋盘');
    assert.equal(screen.jarGroup.active,false);
    assert.equal(screen.goals.cards.length,3);
    function swipeHint(){
        const {a,b}=game.hint(false);
        touch(board,event.TOUCH_START,a);
        touch(board,event.TOUCH_END,b);
        tick(workshop,12);
        game.ledger.assert();
    }
    swipeHint();
    assert.deepEqual(game.ledger.state.filled,[0,0,3]);
    click(root,'撤销');
    tick(workshop,1);
    assert.equal(game.steps,9);
    assert.ok(!screen.painting.artwork.sand.some(Boolean));
    for(let i=0;i<9 && !game.ledger.complete;i++)swipeHint();
    assert.deepEqual(game.ledger.state.filled,[9,9,12]);
    assert.ok(text(root,'午睡的小猫 · 试玩完成'));
    assert.equal(store.has('colorsand-save'),false);
    workshop.onDestroy();
});

test('campaign waits for grain contact, pauses in flight and restores the exact sand surface on undo', () => {
    const {root,workshop}=boot();
    assert.ok(workshop.preview.artwork.sand.some(Boolean));
    click(root,'开始游戏');
    const screen=workshop.screen, g=screen.game, art=screen.painting.artwork;
    const board=find(root,'三消棋盘');
    const move=()=>{
        const {a,b}=g.hint(false);
        touch(board,event.TOUCH_START,a);
        touch(board,event.TOUCH_END,b);
    };
    move();
    tick(workshop,.28);
    assert.ok(screen.painting.pour.active);
    assert.ok(find(root,'重力落砂').getComponent(cc.Graphics).paths>0);
    assert.ok(!art.sand.some(Boolean));
    click(root,'设置');
    const falling=structuredClone(screen.painting.pour.grains);
    tick(workshop,1);
    assert.deepEqual(screen.painting.pour.grains,falling);
    click(root,'继续游戏');
    tick(workshop,8);
    assert.deepEqual(screen.visualFilled,g.ledger.state.filled);
    const surface=art.sand.slice();
    assert.ok(surface.some(Boolean));
    move();
    tick(workshop,8);
    click(root,'撤销');
    assert.deepEqual(art.sand,surface);
    assert.deepEqual(screen.visualFilled,g.ledger.state.filled);
    workshop.onDestroy();
});

test('both Cocos pipe levels feed the selected outlet before the blue mold fills', () => {
    const {root,workshop}=boot();
    const {TRIALS}=require('../.test-output/runtime/core/Levels.js');
    for(const level of [LEVELS[8],TRIALS.find(l=>l.trial==='pipe')]){
        workshop.play(8,level);
        const screen=workshop.screen, g=screen.game, board=find(root,'三消棋盘');
        assert.ok(g.switchTrial());
        const move=g.board.legal(g.grid).find(m=>g.preview(m).units[2]>0);
        touch(board,event.TOUCH_START,move.a);
        touch(board,event.TOUCH_END,move.b);
        const pour=screen.painting.pour;
        for(let i=0;i<80&&!pour.active;i++) tick(workshop,1/60);
        const stream=pour.grains.filter(grain=>grain.region===1);
        assert.ok(stream.length);
        assert.ok(stream.every(grain=>grain.x>120 && grain.delay>0));
        assert.deepEqual(screen.visualFilled,[0,0,0,0]);
        tick(workshop,10);
        assert.deepEqual(screen.visualFilled,g.ledger.state.filled);
        assert.ok(!pour.active);
    }
    workshop.onDestroy();
});

test('bottle selection is free and undo restores the visible mix after a pour', () => {
    const {root,workshop}=boot();
    click(root,'玩法试玩');
    click(root,'春日调色坊');
    const screen=workshop.screen, g=screen.game;
    assert.deepEqual(screen.pigments.slice(0,2),[6,7]);
    click(root,'嫩绿调色瓶');
    assert.equal(g.choice,1);
    click(root,'青调色瓶');
    assert.equal(g.steps,g.level.steps);
    const move=g.hint(false), board=find(root,'三消棋盘');
    touch(board,event.TOUCH_START,move.a);
    touch(board,event.TOUCH_END,move.b);
    click(root,'嫩绿调色瓶');
    assert.equal(g.choice,0);
    tick(workshop,18);
    assert.ok(g.ledger.state.filled[0]>0);
    assert.deepEqual(screen.visualFilled,g.ledger.state.filled);
    click(root,'撤销');
    assert.deepEqual(screen.visualFilled,[0,0,0]);
    assert.equal(g.steps,g.level.steps);
    workshop.onDestroy();
});

test('ivy persists between waves and the toolbar stays visually stable while input is locked', () => {
    const {root,workshop}=boot();
    click(root,'玩法试玩');
    click(root,'破藤传色');
    const screen=workshop.screen;
    const board=find(root,'三消棋盘');
    const hint=screen.controls[1];
    const badge=find(hint.node,'次数').getComponent(cc.Graphics);
    const normal=badge.fillColor;
    const remaining=screen.game.tools.hint;
    const vines=()=>find(board,'棋盘机关').getComponent(cc.Graphics).paths;
    const before=vines();
    for(const at of [2,9]){
        touch(board,event.TOUCH_START,at);
        touch(board,event.TOUCH_END,at);
    }
    tick(workshop,.05);
    assert.deepEqual(badge.fillColor,normal);
    assert.equal(vines(),before);
    click(root,'提示');
    assert.equal(screen.game.tools.hint,remaining);
    const counts=[];
    for(let n=0;n<400&&screen.timeline;n++){
        tick(workshop,1/60);
        if(screen.game.phase==='砂粒结算') counts.push(vines());
        assert.deepEqual(badge.fillColor,normal);
    }
    assert.equal(screen.game.vines.length,3);
    assert.ok(counts.length>=3);
    assert.ok(counts[0]>counts.at(-1));
    assert.equal(counts.at(-1),vines());
    click(root,'撤销');
    assert.equal(vines(),before);
    workshop.onDestroy();
});

test('chapter navigation crosses collections, follows progress and stops at both ends', () => {
    const {root, workshop} = boot();
    workshop.save.win(16);
    workshop.menu();
    assert.equal(workshop.preview.regions, LEVELS[17].regions);
    click(root, '关卡选择');
    assert.ok(find(root,'立夏·庭猫').y > find(root,'小满·麦浪').y);
    assert.ok(find(root,'小满·麦浪').y > find(root,'芒种·白鹭').y);
    click(root, '下一章');
    click(root, '下一章');
    assert.ok(text(root,'大暑·向阳'));
    click(root, '四季画卷');
    click(root, '上一章');
    assert.ok(text(root,'花田初晓'));
    click(root, '冬 · 暖雪');
    click(root, '下一章');
    assert.ok(text(root,'立春·梅兔'));
    click(root, '上一章');
    assert.ok(text(root,'冬窗小猫'));
    click(root, '节气花园');
    click(root, '小满·麦浪');
    assert.equal(workshop.screen.game.level.id,18);
    workshop.onDestroy();
});

test('season tabs switch the level list and respect the campaign lock', () => {
    const { root, workshop } = boot();
    click(root,'关卡选择');
    assert.ok(text(root,'花田初晓'));
    for (const [tab, name] of [['夏 · 听风','荷塘金鱼'],['秋 · 拾光','枫林小鹿'],['冬 · 暖雪','冬窗小猫']]) {
        click(root, tab);
        assert.ok(text(root,name));
        assert.equal(find(root,name).listenerCount(event.TOUCH_END),0);
        assert.equal(text(root,'花田初晓'),false);
    }
    click(root,'节气花园');
    assert.ok(text(root,'立春·梅兔'));
    click(root,'盛夏');
    assert.ok(text(root,'夏至·荷鲤'));
    click(root,'四季画卷');
    click(root,'春 · 花开');
    click(root,'花田初晓');
    assert.equal(workshop.screen.game.level.id,1);
    workshop.onDestroy();
});

test('daily challenge opens from home and survives pause and restart', () => {
    const { root, workshop } = boot();
    click(root, '每日追色');
    assert.ok(text(root,'每日追色 · 冬窗小猫'));
    const model = workshop.screen.game;
    const initial = model.snapshot();
    const move = model.hint(false);
    const board = find(root,'三消棋盘');
    touch(board,event.TOUCH_START,move.a);
    touch(board,event.TOUCH_END,move.b);
    tick(workshop,10);
    assert.equal(model.chase.points,100);
    assert.equal(workshop.screen.info.string,'31');
    click(root,'设置');
    click(root,'重开');
    assert.deepEqual(workshop.screen.game.snapshot(),initial);
    click(root,'设置');
    click(root,'首页');
    click(root,'开始游戏');
    assert.equal(workshop.screen.game.chase,undefined);
    workshop.onDestroy();
});

test('daily victory awards remaining steps and saves the score without unlocking story levels', () => {
    const { root, workshop } = boot();
    const { dailyLevel } = require('../.test-output/runtime/core/Levels.js');
    workshop.play(9, dailyLevel(new Date(2026,11,27)));
    const model = workshop.screen.game;
    const board = find(root, '三消棋盘');
    for (let i = 0; i < 32 && !model.ledger.complete; i++) {
        const move = model.hint(false);
        touch(board,event.TOUCH_START,move.a);
        touch(board,event.TOUCH_END,move.b);
        tick(workshop,12);
    }
    assert.ok(model.ledger.complete);
    const score = model.chase.points + model.steps * 50;
    assert.ok(text(root,'每日追色 · ' + score + ' 分'));
    const saved = JSON.parse(store.get('colorsand-save'));
    assert.equal(saved.daily.best,score);
    assert.equal(saved.unlocked,0);
    click(root,'再战一次');
    assert.equal(workshop.screen.game.chase.points,0);
    workshop.onDestroy();
});

test('startup scene references the Cocos Canvas, camera and real Workshop meta UUID', () => {
    const scene = JSON.parse(readFileSync('assets/scenes/Main.scene'));
    const canvas = scene.find(o => o.__type__ === 'cc.Node' && o._name === 'Canvas');
    const uuid = JSON.parse(readFileSync('assets/scripts/Workshop.ts.meta')).uuid.replaceAll('-', '');
    const base = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const short = uuid.slice(0, 5) + uuid.slice(5).match(/.{3}/g).map(hex => {
        const n = parseInt(hex, 16);
        return base[n >> 6] + base[n & 63];
    }).join('');
    assert.equal(scene[canvas._components.at(-1).__id__].__type__, short);
    assert.ok(canvas._components.some(ref => scene[ref.__id__].__type__ === 'cc.Canvas'));
    assert.ok(scene.some(entry => entry.__type__ === 'cc.Camera'));
});

test('local audio and tile textures have valid file headers and Cocos resource metadata', () => {
    const bins = JSON.parse(readFileSync('assets/resources.meta'));
    assert.equal(bins.userData.bundleName,'resources');
    for (const name of ['red','yellow','blue','green','orange','purple']) {
        const path = 'assets/resources/textures/tile-' + name + '.png';
        const image = readFileSync(path);
        const meta = JSON.parse(readFileSync(path+'.meta'));
        assert.equal(image.readUInt32BE(16),160);
        assert.equal(image.readUInt32BE(20),160);
        assert.equal(meta.subMetas['6c48a'].name,'texture');
        assert.equal(meta.subMetas['6c48a'].userData.imageUuidOrDatabaseUri,meta.uuid);
    }
    for (const kind of ['row','column','cross','burst','rainbow']) {
        const path = 'assets/resources/art/blocks/special-' + kind + '.png';
        const image = readFileSync(path);
        assert.equal(image.readUInt32BE(16),3*256);
        assert.equal(image.readUInt32BE(20),2*256);
        assert.equal(image[25],3);
        assert.ok(image.includes(Buffer.from('tRNS')));
        assert.equal(JSON.parse(readFileSync(path+'.meta')).userData.type,'texture');
    }
    for (const name of ['click','select','swap','invalid','crumble','sand','infection','chain','chain2','chain3','special',
        'clear-row','clear-column','clear-cross','clear-burst','clear-rainbow','release','land','region','win','music']) {
        const path = 'assets/resources/audio/' + name + '.wav';
        const wave = readFileSync(path);
        assert.equal(wave.toString('ascii',0,4),'RIFF');
        assert.equal(wave.toString('ascii',8,12),'WAVE');
        assert.equal(JSON.parse(readFileSync(path+'.meta')).importer,'audio-clip');
    }
});

test('workshop uses six relief textures, the mascot and the new tool icons', () => {
    for (const [folder,names,size] of [
        ['blocks',['red','yellow','blue','green','orange','purple'].map(c=>'sand-'+c),256],
        ['icons',['undo','hint','paint','shuffle'],128],
        ['icons',['sugar'],256],
    ]) for (const name of names) {
        const path='assets/resources/art/'+folder+'/'+name+'.png';
        const png=readFileSync(path);
        assert.equal(png.readUInt32BE(16),size);
        assert.equal(png.readUInt32BE(20),size);
        assert.equal(png[25],6);
        assert.equal(JSON.parse(readFileSync(path+'.meta')).userData.type,'texture');
    }
});

test('pressed sand wets from the contact edge and erodes outside-in', () => {
    const { SandSurface } = require('../.test-output/runtime/ui/SandSurface.js');
    const layer = new SandSurface();
    const pixel = (frame,x,y) => frame.texture.last.slice((y*48+x)*4,(y*48+x+1)*4);
    const right = layer.draw(1,.5,1,0,0,4);
    assert.ok(pixel(right,37,24)[1] < pixel(right,10,24)[1]);
    const down = layer.draw(1,.5,0,1,0,4);
    assert.ok(pixel(down,24,37)[1] < pixel(down,24,10)[1]);
    const center = pixel(layer.draw(1,0),24,24);
    assert.ok(center[3] > 240);
    const eroded = layer.draw(1,.5);
    assert.equal(pixel(eroded,5,24)[3],0);
    assert.deepEqual(pixel(eroded,24,24),center);
    assert.equal(pixel(layer.draw(1,1),24,24)[3],0);
    layer.destroy();
});

test('artwork inspection shares the current texture and leaves the game untouched', () => {
    const { root, workshop }=boot();
    click(root,'开始游戏');
    const screen=workshop.screen, model=screen.game;
    const before=model.snapshot(), picture=find(root,'沙画作品');
    picture.emit(event.TOUCH_END,{target:picture});
    const overlay=find(root,'查看沙画');
    assert.ok(overlay);
    assert.equal(model.hint(false),undefined);
    assert.equal(find(root,'作品预览').getComponent(cc.Sprite).spriteFrame,
        find(root,'画布动态纹理').getComponent(cc.Sprite).spriteFrame);
    overlay.emit(event.TOUCH_END);
    assert.ok(model.hint(false));
    assert.deepEqual(model.snapshot(),before);
    workshop.onDestroy();
});

test('goal cards show collected amounts, complete, flip and rewind', () => {
    const { root, workshop }=boot();
    workshop.play(4);
    const screen=workshop.screen, goals=screen.goals;
    const before=screen.game.ledger.snapshot();
    const next={...before,filled:[9,2],stage:1};
    assert.equal(goals.cards[0].count.string,'0 / 9');
    goals.update(next);
    assert.equal(goals.cards[0].check.node.active,true);
    goals.step(.1);
    assert.ok(goals.cards[0].count.node.sx>1);
    goals.step(.26);
    assert.equal(goals.cards[0].count.string,'2 / 9');
    goals.update(before,true);
    assert.equal(goals.cards[0].check.node.active,false);
    assert.equal(goals.cards[0].count.string,'0 / 9');
    assert.equal(goals.root.sx,1);
    workshop.onDestroy();
});

test('sugar reacts to cascades, low moves and applause, and releases the atlas', () => {
    const { SugarView } = require('../.test-output/runtime/ui/SugarView.js');
    const cat = new SugarView(new Node());
    const sprite = find(cat.node,'砂糖表情').getComponent(cc.Sprite);
    const check = (dt, steps, pose) => {
        cat.step(dt,'等待操作',steps);
        assert.equal(sprite.spriteFrame,cat.poses[pose]);
    };
    check(.1,10,0);
    cat.react(1); check(.3,4,1);
    cat.react(2); check(.3,4,2);
    check(.7,4,3);
    cat.celebrate(); check(.05,0,4); check(.18,0,5); check(2,0,1);
    cat.destroy();
    assert.ok(cat.poses.every(frame=>frame.destroyed));
});

test('jar release is cosmetic and restore clears motion immediately', () => {
    const { JarView } = require('../.test-output/runtime/ui/JarView.js');
    const jar = new JarView(new Node(),0);
    jar.update(5,'锁'); jar.step(.15);
    assert.ok(jar.shown>0);
    jar.update(1,'需'); jar.step(.04);
    assert.ok(jar.release>0);
    jar.update(0,'存',true);
    assert.equal(jar.shown,0);
    assert.equal(jar.release,0);
    assert.equal(jar.amount.string,'0');
});

test('a merged tile replaces the ordinary sprite and returns to it after removal', () => {
    const art = new TileArt(() => {});
    const board = new BoardView(new Node(),7,7,art);
    const grid = [...new Game(LEVELS[0]).grid];
    const cell = find(board.root,'砂块 0');
    const sprite = find(cell,'砂块贴图').getComponent(cc.Sprite);
    for (const special of [undefined,'row','column','cross','burst','rainbow',undefined]) {
        for (let color = 0; color < 6; color++) {
            grid[0] = {special,color};
            board.show(grid);
            assert.equal(cell.children.filter(n => n.active).length,1);
            assert.ok(sprite.node.active);
            assert.equal(sprite.spriteFrame,special ? art.specials[special][color] : art.frames[color]);
            if (special) assert.notEqual(sprite.spriteFrame.texture,art.frames[color].texture);
        }
    }
    art.destroy();
    assert.ok(Object.values(art.specials).flat().every(f => f.destroyed));
});

test('special creation and activation have distinct cues, with one accent per wave', () => {
    for (const [kinds,expected] of [
        [[], 'special'], [['row'],'clear-row'], [['column'],'clear-column'],
        [['cross'],'clear-cross'], [['burst'],'clear-burst'], [['rainbow'],'clear-rainbow'],
        [['row','column','row'],'clear-cross'], [['cross','rainbow'],'clear-rainbow'],
    ]) {
        const audio = new AudioManager(new Node(),{sound:true,music:false,volume:1});
        audio.unlock();
        const start = loaded.length;
        audio.match(2,{before:kinds.map(special=>({special})),
            resolution:{removed:kinds.map((_,i)=>i),creations:[{at:kinds.length,kind:'burst'}]}});
        assert.deepEqual(loaded.slice(start),['audio/'+expected]);
        audio.destroy();
    }
});

test('menu, click and swipe, input lock, pause, win, next level, and persisted gallery through UI events', () => {
    const { root, workshop } = boot();
    const reference = new Game(LEVELS[0]);
    click(root, '开始游戏');
    const board = find(root, '三消棋盘');
    const invalid = Array.from(reference.grid.keys()).flatMap(a => reference.board.neighbors(a).map(b => ({ a,b })))
        .find(move => reference.preview(move).removed.length === 0);
    touch(board,event.TOUCH_START,invalid.a);
    touch(board,event.TOUCH_END,invalid.a);
    touch(board,event.TOUCH_START,invalid.b);
    touch(board,event.TOUCH_END,invalid.b);
    tick(workshop, .5);
    assert.ok(text(root,'未连成三格或田字，已还原'));
    assert.equal(workshop.screen.info.string,String(LEVELS[0].steps));
    const move = reference.hint(false);
    const side = (board.getComponent(UITransform).width - 59) / 7;
    const offset = [(move.b % 7 - move.a % 7) * side * 2, (Math.floor(move.a/7) - Math.floor(move.b/7)) * side * 2];
    touch(board,event.TOUCH_START,move.a);
    touch(board,event.TOUCH_MOVE,move.a,1,offset);
    touch(board,event.TOUCH_END,move.a,1,offset);
    touch(board,event.TOUCH_START,move.a,2);
    touch(board,event.TOUCH_END,move.b,2);
    click(root,'设置');
    tick(workshop, 3);
    assert.ok(text(root,'游戏暂停'));
    assert.equal(store.has('colorsand-save'),false);
    click(root,'继续游戏');
    reference.swap(move); reference.finish();
    tick(workshop, 10);
    assert.equal(workshop.screen.info.string,String(LEVELS[0].steps-1));
    assert.equal(reference.ledger.complete,false);
    while (reference.steps && !reference.ledger.complete) {
        const next = reference.hint(false);
        touch(board,event.TOUCH_START,next.a);
        touch(board,event.TOUCH_END,next.b);
        reference.swap(next);
        reference.finish();
        tick(workshop,15);
    }
    assert.equal(reference.ledger.complete,true);
    assert.ok(text(root,'花田初晓 · 已收入画册'));
    assert.deepEqual(JSON.parse(store.get('colorsand-save')).gallery,[0]);
    click(root,'下一关');
    assert.ok(text(root,'第 2 关 · 春燕过桥'));
    click(root,'设置');
    click(root,'首页');
    click(root,'我的画册');
    click(root,'花田初晓');
    assert.ok(find(root,'画布动态纹理'));
    assert.ok(loaded.includes('audio/win'));
    workshop.onDestroy();
});

test('settings persist, foreground resumes a paused visual timeline, and restart clears the old page', () => {
    const { root, workshop } = boot();
    click(root,'设置');
    click(root,'音效 · 开');
    click(root,'返回');
    assert.equal(JSON.parse(store.get('colorsand-save')).preferences.sound,false);
    click(root,'开始游戏');
    const board = find(root,'三消棋盘');
    const { a,b } = new Game(LEVELS[0]).hint(false);
    touch(board,event.TOUCH_START,a);
    touch(board,event.TOUCH_MOVE,b);
    touch(board,event.TOUCH_END,b);
    cc.game.emit('hide');
    tick(workshop, 10);
    assert.equal(JSON.parse(store.get('colorsand-save')).completed.length,0);
    cc.game.emit('show');
    click(root,'设置');
    click(root,'重开');
    assert.equal(board.destroyed,true);
    tick(workshop, 10);
    assert.equal(workshop.screen.info.string,String(LEVELS[0].steps));
    assert.equal(JSON.parse(store.get('colorsand-save')).completed.length,0);
    workshop.onDestroy();
});

test('WeChat capsule and safe area reserve space; unconfigured services report unavailable', async () => {
    globalThis.wx = {
        getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, safeArea: { left: 10, right: 360, top: 26, bottom: 790 } }),
        getMenuButtonBoundingClientRect: () => ({ top: 28, right: 368, left: 287, bottom: 61 }),
    };
    try {
        const platform = createPlatform();
        assert.deepEqual(platform.safeInsets(750,1624), { left:20,right:30,top:122,bottom:44 });
        assert.deepEqual(await platform.rewardedAd(), { status: 'unavailable' });
        assert.deepEqual(await platform.login(), { status: 'unavailable' });
        assert.deepEqual(await platform.loadCloud(), { status: 'unavailable' });
    } finally { delete globalThis.wx; }
});

test('failure dialog can undo the final move and dismisses its input blocker', () => {
    const page = new Node('工坊');
    const config = { ...LEVELS[0], steps: 1, regions: LEVELS[0].regions.map(region => ({ ...region, units: 1000 })) };
    const audio = new AudioManager(page, { sound:false, music:false, volume:.6, quality:'low' });
    const tiles = new TileArt(() => {});
    const callbacks = { home() {}, restart() {}, next() {}, settings() {}, won() { assert.fail('Unexpected win'); },
        jump() {}, quality: () => 'low', setQuality() {}, debug: () => false, vibrate() {} };
    const screen = new GameScreen(page,config,tiles,audio,callbacks);
    const board = find(page,'三消棋盘');
    const { a,b } = new Game(config).hint(false);
    touch(board,event.TOUCH_START,a);
    touch(board,event.TOUCH_END,b);
    for (let i=0;i<600;i++) screen.step(1/60);
    assert.ok(text(page,'步数用完了'));
    click(page,'撤销最后一步');
    assert.equal(text(page,'步数用完了'),false);
    assert.equal(screen.info.string,'1');
    touch(board,event.TOUCH_START,a);
    touch(board,event.TOUCH_END,b);
    for (let i=0;i<600;i++) screen.step(1/60);
    assert.ok(text(page,'步数用完了'));
    screen.destroy();
    audio.destroy();
    tiles.destroy();
});
