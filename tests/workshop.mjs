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
const { TileArt } = require('../.test-output/runtime/ui/BoardView.js');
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
    const side = (660 - 43) / 7;
    const x = (index % 7 - 3) * side + offset[0], y = (3 - Math.floor(index / 7)) * side + offset[1];
    board.emit(kind, { getID: () => id, getUILocation: () => board.point(x, y) });
}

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
    for (const name of ['click','select','swap','invalid','crumble','sand','infection','chain','release','land','region','win','music']) {
        const path = 'assets/resources/audio/' + name + '.wav';
        const wave = readFileSync(path);
        assert.equal(wave.toString('ascii',0,4),'RIFF');
        assert.equal(wave.toString('ascii',8,12),'WAVE');
        assert.equal(JSON.parse(readFileSync(path+'.meta')).importer,'audio-clip');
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
    assert.ok(text(root,'没有形成三消，已还原'));
    assert.ok(text(root,'剩余 18 步'));
    const move = reference.hint(false);
    const side = (660 - 43) / 7;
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
    assert.ok(text(root,'剩余 17 步'));
    assert.equal(reference.ledger.complete,true);
    assert.ok(text(root,'小太阳 · 已收入画册'));
    assert.deepEqual(JSON.parse(store.get('colorsand-save')).gallery,[0]);
    click(root,'下一关');
    assert.ok(text(root,'第 2 关 · 蓝天与云朵'));
    click(root,'设置');
    click(root,'首页');
    click(root,'我的画册');
    click(root,'小太阳');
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
    assert.ok(text(root,'剩余 18 步'));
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
    assert.ok(text(page,'剩余 1 步'));
    touch(board,event.TOUCH_START,a);
    touch(board,event.TOUCH_END,b);
    for (let i=0;i<600;i++) screen.step(1/60);
    assert.ok(text(page,'步数用完了'));
    screen.destroy();
    audio.destroy();
    tiles.destroy();
});
