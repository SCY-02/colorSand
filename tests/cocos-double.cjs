const { EventEmitter } = require('node:events');
const Module = require('node:module');

const store = new Map();
const loaded = [];
class Vec3 {
    constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); }
}
class Node extends EventEmitter {
    static EventType = { TOUCH_START: 'touch-start', TOUCH_MOVE: 'touch-move', TOUCH_END: 'touch-end', TOUCH_CANCEL: 'touch-cancel' };
    constructor(name) {
        super();
        Object.assign(this, { name, layer: 1, x: 0, y: 0, sx: 1, sy: 1, active: true, children: [], components: [] });
    }
    addChild(child) { this.children.push(child); child.parent = this; }
    addComponent(Type) { const component = new Type(); component.node = this; this.components.push(component); return component; }
    getComponent(Type) { return this.components.find(component => component instanceof Type); }
    setPosition(x, y) { this.x = x; this.y = y; }
    setScale(sx, sy) { this.sx = sx; this.sy = sy; }
    setSiblingIndex(index) {
        const siblings = this.parent.children;
        siblings.splice(siblings.indexOf(this), 1);
        siblings.splice(index, 0, this);
    }
    destroy() {
        if (this.destroyed) return;
        this.active = false;
        this.destroyed = true;
        if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
        for (const child of [...this.children]) child.destroy();
        this.removeAllListeners();
    }
    point(x, y) { return this.parent ? this.parent.point(x * this.sx + this.x, y * this.sy + this.y) : { x, y }; }
}
class Component {}
class UITransform {
    setContentSize(width, height) { this.width = width; this.height = height; }
    convertToNodeSpaceAR(p) {
        const origin = this.node.point(0, 0);
        const pixel = this.node.point(1, 1);
        return new Vec3((p.x - origin.x) / (pixel.x - origin.x), (p.y - origin.y) / (pixel.y - origin.y));
    }
}
class Color {
    constructor(r = 255, g = 255, b = 255, a = 255) { Object.assign(this, { r, g, b, a }); }
    fromHEX(hex) {
        const values = hex.replace('#', '').match(/.{2}/g).map(value => Number.parseInt(value, 16));
        [this.r, this.g, this.b, this.a = 255] = values;
        return this;
    }
}
class Graphics {
    paths = 0;
    clear() { this.paths = 0; }
    roundRect() { this.paths++; }
    rect() { this.paths++; }
    circle() { this.paths++; }
    moveTo() { this.paths++; }
    lineTo() {}
    close() {}
    fill() {}
    stroke() {}
}
class Label {
    isValid = true;
    static HorizontalAlign = { CENTER: 1 };
    static VerticalAlign = { CENTER: 1 };
    static Overflow = { SHRINK: 2 };
}
class Sprite { static SizeMode = { CUSTOM: 0 }; }
class SpriteFrame { destroy() { this.destroyed = true; } }
class Texture2D {
    reset(options) { this.options = options; }
    uploadData(pixels) {
        if (this.destroyed || pixels.length !== this.options.width * this.options.height * 4) throw Error('bad upload');
        this.last = pixels.slice();
    }
    destroy() { this.destroyed = true; }
}
class AudioSource {
    play() { this.playing = true; }
    pause() { this.playing = false; }
    stop() { this.playing = false; }
    playOneShot(clip) { if (clip.name) loaded.push(clip.name); }
}
const game = new EventEmitter();
const cc = {
    _decorator: { ccclass: () => Class => Class },
    Node, Component, UITransform, Color, Graphics, Label, Sprite, SpriteFrame, Texture2D, AudioSource, Vec3,
    AudioClip: class {}, ImageAsset: class {}, Rect: class {}, BlockInputEvents: class {},
    game, Game: { EVENT_HIDE: 'hide', EVENT_SHOW: 'show' },
    TTFFont: class {},
    resources: { load: (name, Type, cb) => cb(null, Object.assign(new Type(), { name })) },
    sys: { localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
        getSafeAreaRect: () => ({ x: 0, y: 0, width: 750, height: 1624 }) },
    view: { getVisibleOrigin: () => ({ x: 0, y: 0 }) },
};
const actualLoad = Module._load;
Module._load = function (request, ...args) {
    if (request === 'cc') return cc;
    if (request === 'cc/env') return { DEBUG: false, PREVIEW: true };
    return actualLoad.call(this, request, ...args);
};

module.exports = { cc, store, loaded };
