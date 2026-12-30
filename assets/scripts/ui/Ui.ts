import { Color, Graphics, Label, Node, UITransform, resources, Sprite, SpriteFrame, Texture2D, Rect, TTFFont } from 'cc';

/** Each node owns its frame; cached textures remain owned by resources. */
export function surface(parent: Node, path: string, w: number, h: number): Node {
    const node = item(parent, '材质 ' + path, 0, 0, w, h);
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    let disposed = false;
    let frame: SpriteFrame | undefined;
    node.on(Node.EventType.NODE_DESTROYED, () => { disposed = true; frame?.destroy(); });
    resources.load('art/' + path + '/texture', Texture2D, (err, texture) => {
        if (err || disposed) return;
        frame = new SpriteFrame();
        frame.texture = texture;
        frame.rect = new Rect(0, 0, texture.width, texture.height);
        sprite.spriteFrame = frame;
    });
    return node;
}

export const INK = '#573C2B';
export const PAPER = '#FFFAEB';
export const GREEN = '#206952';
export const tint = (hex: string) => new Color().fromHEX(hex);

export function item(parent: Node, name: string, x: number, y: number, w = 0, h = 0): Node {
    const node = new Node(name);
    node.layer = parent.layer;
    parent.addChild(node);
    node.setPosition(x, y);
    node.addComponent(UITransform).setContentSize(w, h);
    return node;
}

export function graphics(parent: Node, name: string, x = 0, y = 0, w = 0, h = 0): Graphics {
    return item(parent, name, x, y, w, h).addComponent(Graphics);
}

export function rect(g: Graphics, x: number, y: number, w: number, h: number, hex: string, radius = 0): void {
    g.fillColor = tint(hex);
    if (radius) g.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
    else g.rect(x, y, w, h);
    g.fill();
}

export function dot(g: Graphics, x: number, y: number, radius: number, hex: string): void {
    g.fillColor = tint(hex);
    g.circle(x, y, radius);
    g.fill();
}

let typeface: TTFFont | undefined;
const pendingLabels = new Set<Label>();

function applyTypeface(text: Label): void {
    if (typeface) {
        text.font = typeface;
        return;
    }
    pendingLabels.add(text);
    if (pendingLabels.size > 1) return;
    resources.load('KuaiLe', TTFFont, (error, font) => {
        if (!error) {
            typeface = font;
            for (const entry of pendingLabels) if (entry.isValid) entry.font = font;
        }
        pendingLabels.clear();
    });
}

export function label(parent: Node, name: string, x: number, y: number, size: number, width: number, height = size * 1.6, system = false): Label {
    const node = item(parent, name, x, y, width, height);
    const text = node.addComponent(Label);
    // A cached TTF can otherwise auto-size the node to the default label on creation.
    text.overflow = Label.Overflow.SHRINK;
    node.getComponent(UITransform)!.setContentSize(width, height);
    text.enableWrapText = height >= size * 2;
    text.fontFamily = 'Yuanti SC, YouYuan, PingFang SC, Microsoft YaHei, sans-serif';
    // The bundled subset predates the nap trial. Keep its title in the system font.
    if (!system && !name.includes('午睡')) applyTypeface(text);
    text.isBold = size >= 32;
    text.fontSize = size;
    text.lineHeight = Math.round(size * 1.25);
    text.horizontalAlign = Label.HorizontalAlign.CENTER;
    text.verticalAlign = Label.VerticalAlign.CENTER;
    text.color = tint(INK);
    text.string = name;
    return text;
}

export interface Control {
    node: Node;
    title: Label;
    count?: Label;
    enabled(value: boolean): void;
    lockInput(locked: boolean): void;
}

export function card(g: Graphics, w: number, h: number, dark = false): void {
    rect(g, -w / 2, -h / 2 - 8, w, h, '#70391129', 34);
    rect(g, -w / 2, -h / 2, w, h, dark ? '#18533F' : '#DAB890', 34);
    rect(g, -w / 2 + 2, -h / 2 + 5, w - 4, h - 5, dark ? '#2A7964' : PAPER, 32);
}

export function button(parent: Node, text: string, x: number, y: number, w: number, action: () => void,
    primary = false, h = 76, icon?: string): Control {
    const g = graphics(parent, text, x, y, w, h);
    const glyph = icon ? surface(g.node, 'icons/' + icon, 84, 84) : undefined;
    const decorated = primary && !icon && h >= 100 && w >= 4 * h;
    // Keep the title between the two clusters of sand grains, even at three digits.
    const titleWidth = w - (decorated ? 136 : 16);
    const size = icon ? 27 : Math.round(h * (decorated ? .56 : primary ? .5 : .47));
    const title = label(g.node, text, 0, 2, size, titleWidth, icon ? 36 : h - 8);
    title.isBold = true;
    title.node.active = !icon;
    const badge = icon ? graphics(g.node, '次数', 44, 30) : undefined;
    const count = badge ? label(badge.node, '', 0, 1, 21, 42, 28, true) : undefined;
    if (count) count.isBold = true;
    let active = true;
    let locked = false;
    const draw = (pressed = false) => {
        g.clear();
        const lift = pressed ? -3 : 2;
        const radius = icon ? h / 2 : h * .46;
        const face = !active ? '#E6DDCE' : icon ? '#FFF5DE' : primary ? '#248367' : '#FFF2D6';
        const rim = !active ? '#AE9981' : icon ? '#C28F64' : primary ? '#175942' : '#B47B47';
        const edge = !active ? '#CDBCA7' : icon ? '#EDD0AA' : primary ? '#65C49B' : '#F5C983';
        const left = -w / 2, base = -h / 2 + lift;
        rect(g, left, -h / 2 - 8, w, h, '#743B1D28', radius);
        rect(g, left, -h / 2 - 4, w, h, rim, radius);
        rect(g, left + 2, base, w - 4, h - 1, edge, radius - 2);
        rect(g, left + 5, base + 4, w - 10, h - 6, '#FFF8DB', radius - 5);
        rect(g, left + 6, base + 5, w - 12, h - 10, face, radius - 6);
        if (decorated && active) {
            for (const side of [-1, 1]) {
                const cx = side * (w / 2 - 52);
                dot(g, cx, lift, 6, '#FFDF89');
                dot(g, cx + side * 13, lift + 9, 3, '#FFF5CE');
                dot(g, cx + side * 10, lift - 11, 2, '#FFF5CE');
            }
        }
        title.color = tint(!active ? '#746453' : primary ? '#FFFCED' : INK);
        title.node.setPosition(0, lift + (icon ? -24 : 1));
        if (glyph && badge && count) {
            glyph.setPosition(0, lift + 1);
            glyph.getComponent(Sprite)!.grayscale = !active;
            badge.clear();
            rect(badge, -21, -15, 42, 30, active ? '#FFDC86' : '#ECE2D3', 15);
            count.color = tint(INK);
        }
    };
    draw();
    g.node.on(Node.EventType.TOUCH_START, () => { if (active && !locked) draw(true); });
    g.node.on(Node.EventType.TOUCH_CANCEL, () => draw());
    g.node.on(Node.EventType.TOUCH_END, () => { draw(); if (active && !locked) action(); });
    return { node: g.node, title, count, lockInput(value) { locked = value; },
        enabled(value) { if (active !== value) { active = value; draw(); } } };
}

/** Paper cut-outs, drawn only when the viewport changes. */
export function dunes(g: Graphics, w: number, h: number): void {
    g.clear();
    const left = -w / 2, bottom = -h / 2, unit = Math.min(w, h / 1.8);
    rect(g, left, bottom, w, h, '#D2EDE7');
    const ridge = (height: number, amplitude: number, phase: number, ink: string) => {
        g.fillColor = tint(ink);
        g.moveTo(left, bottom);
        for (let i = 0; i <= 48; i++) {
            const t = i / 48;
            const wave = Math.cos(t * 5 + phase) + .22 * Math.sin(t * 9 + phase);
            g.lineTo(left + w * t, bottom + h * height + unit * amplitude * wave);
        }
        g.lineTo(w / 2, bottom);
        g.close();
        g.fill();
    };
    dot(g, -.23 * w, .365 * h, .137 * unit, '#FFF3CC');
    ridge(.825, .058, -.6, '#E8F6EB');
    ridge(.72, .077, 1.4, '#F6F8E9');
    ridge(.46, .115, .25, '#FFF7E6');
    ridge(.21, .082, 1.8, '#FBEBCC');
    ridge(.07, .05, -.4, '#F5DDB4');
    for (let i = 0; i < 46; i++) {
        const x = ((i * 37 % 47) / 47 - .5) * w;
        const y = (i * 13 % 23) / 23 * .16 * h;
        dot(g, x, bottom + y, unit * (.0015 + i % 3 * .001), i % 2 ? '#FFF8E0' : '#EBCFA3');
    }
}

export function frame(g: Graphics, w: number, h: number, tray = false): void {
    const x = -w / 2, y = -h / 2, radius = tray ? 44 : 30;
    rect(g, x, y - 9, w, h, '#453C2520', radius);
    rect(g, x, y - 5, w, h, tray ? '#C89D76' : '#CEAB78', radius);
    rect(g, x, y, w, h, '#FFFEF4', radius);
    rect(g, x + 4, y + 3, w - 8, h - 9, tray ? '#E9C79D' : '#FAE6BE', radius - 4);
    if (tray) {
        rect(g, x+7, y+8, w-14, h-16, '#FFFAEF', radius-7);
        rect(g, x+9, y+9, w-18, h-21, '#FFF1D8', radius-9);
    }
    const inset = tray ? 17 : 14;
    rect(g, x + inset, y + inset, w - 2 * inset, h - 2 * inset, tray ? '#A77D58' : '#B79160', radius - inset);
    if (tray) rect(g, x + 18, y + 17, w - 36, h - 40, '#EADAC5', 24);
}
