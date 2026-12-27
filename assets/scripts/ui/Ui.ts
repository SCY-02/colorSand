import { Color, Graphics, Label, Node, UITransform, resources, Sprite, SpriteFrame, Texture2D, Rect } from 'cc';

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
export const WOOD = '#BC8953';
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

export function label(parent: Node, name: string, x: number, y: number, size: number, width: number, height = size * 1.6): Label {
    const node = item(parent, name, x, y, width, height);
    const text = node.addComponent(Label);
    text.fontSize = size;
    text.lineHeight = Math.round(size * 1.25);
    text.horizontalAlign = Label.HorizontalAlign.CENTER;
    text.verticalAlign = Label.VerticalAlign.CENTER;
    text.overflow = Label.Overflow.SHRINK;
    text.color = tint(INK);
    text.string = name;
    return text;
}

export interface Control { node: Node; title: Label; count?: Label; enabled(value: boolean): void }

export function card(g: Graphics, w: number, h: number, dark = false): void {
    rect(g, -w / 2, -h / 2 - 8, w, h, '#70391129', 34);
    rect(g, -w / 2, -h / 2, w, h, dark ? '#18533F' : '#DAB890', 34);
    rect(g, -w / 2 + 2, -h / 2 + 5, w - 4, h - 5, dark ? '#2A7964' : PAPER, 32);
}

export function button(parent: Node, text: string, x: number, y: number, w: number, action: () => void,
    primary = false, h = 76, icon?: string): Control {
    const g = graphics(parent, text, x, y, w, h);
    const glyph = icon ? surface(g.node, 'icons/' + icon, 62, 62) : undefined;
    const title = label(g.node, text, 0, 2, icon ? 24 : h >= 100 ? 42 : h < 64 ? 24 : 30, w - 12, icon ? 32 : h - 8);
    title.isBold = true;
    const badge = icon ? graphics(g.node, '次数', 44, 30) : undefined;
    const count = badge ? label(badge.node, '', 0, 1, 21, 42, 28) : undefined;
    if (count) count.isBold = true;
    let active = true;
    const draw = (pressed = false) => {
        g.clear();
        const lift = pressed ? -3 : 2;
        const radius = icon ? 31 : h / 2;
        const face = !active ? '#847662' : primary ? '#237A61' : PAPER;
        const rim = !active ? '#655742' : primary ? '#155744' : '#CA955E';
        rect(g, -w / 2, -h / 2 - 6, w, h, '#743B1D28', radius);
        rect(g, -w / 2, -h / 2 - 2, w, h, rim, radius);
        rect(g, -w / 2 + 2, -h / 2 + 4 + lift, w - 4, h - 5, face, radius);
        rect(g, -w / 2 + 7, -h / 2 + 10 + lift, w - 14, h - 13, '#FFFFFF20', radius);
        title.color = tint(primary ? '#FFFFFF' : INK);
        title.node.setPosition(0, lift + (icon ? -24 : 1));
        if (glyph && badge && count) {
            glyph.setPosition(0, lift + 14);
            badge.clear();
            rect(badge, -21, -15, 42, 30, active ? '#FFDC86' : '#ECE2D3', 15);
            count.color = tint(INK);
        }
    };
    draw();
    g.node.on(Node.EventType.TOUCH_START, () => { if (active) draw(true); });
    g.node.on(Node.EventType.TOUCH_CANCEL, () => draw());
    g.node.on(Node.EventType.TOUCH_END, () => { draw(); if (active) action(); });
    return { node: g.node, title, count, enabled(value) { if (active !== value) { active = value; draw(); } } };
}

export function wood(g: Graphics, w: number, h: number, tray = false): void {
    rect(g, -w / 2, -h / 2 - 9, w, h + 4, '#54351E35', 33);
    rect(g, -w / 2, -h / 2 - 5, w, h, '#A97F56', 31);
    rect(g, -w / 2, -h / 2 + 1, w, h, WOOD, 31);
    rect(g, -w / 2 + 11, -h / 2 + 11, w - 22, h - 22, '#F0CD9E', 23);
    rect(g, -w / 2 + 17, -h / 2 + 15, w - 34, h - 32, tray ? '#8F694F' : '#95765B', 18);
    surface(g.node, 'boards/atelier-frame', w, h);
}
