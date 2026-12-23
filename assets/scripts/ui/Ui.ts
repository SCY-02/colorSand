import { Color, Graphics, Label, Node, UITransform } from 'cc';

export const INK = '#624B3B';
export const PAPER = '#FFF9EB';
export const GREEN = '#397054';
export const WOOD = '#D8B78C';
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

export interface Control { node: Node; title: Label; enabled(value: boolean): void }

export function button(parent: Node, text: string, x: number, y: number, w: number, action: () => void,
    primary = false, h = 76): Control {
    const g = graphics(parent, text, x, y, w, h);
    const title = label(g.node, text, 0, 1, h < 64 ? 24 : 30, w - 14, h - 8);
    let active = true;
    const draw = (pressed = false) => {
        g.clear();
        rect(g, -w / 2, -h / 2 - 3, w, h, primary ? '#244A35' : '#C4A789', 23);
        rect(g, -w / 2, -h / 2 + (pressed ? 0 : 3), w, h - 2,
            !active ? '#DECFB7' : primary ? (pressed ? '#315D48' : GREEN) : (pressed ? '#F0DCC0' : PAPER), 23);
        title.color = tint(!active ? '#816D58' : primary ? PAPER : INK);
    };
    draw();
    g.node.on(Node.EventType.TOUCH_START, () => { if (active) draw(true); });
    g.node.on(Node.EventType.TOUCH_CANCEL, () => draw());
    g.node.on(Node.EventType.TOUCH_END, () => { draw(); if (active) action(); });
    return { node: g.node, title, enabled(value) { if (active !== value) { active = value; draw(); } } };
}

export function wood(g: Graphics, w: number, h: number, tray = false): void {
    rect(g, -w / 2, -h / 2 - 9, w, h + 4, '#54351E35', 33);
    rect(g, -w / 2, -h / 2 - 5, w, h, '#A97F56', 31);
    rect(g, -w / 2, -h / 2 + 1, w, h, WOOD, 31);
    rect(g, -w / 2 + 11, -h / 2 + 11, w - 22, h - 22, '#F0CD9E', 23);
    rect(g, -w / 2 + 17, -h / 2 + 15, w - 34, h - 32, tray ? '#8F694F' : '#95765B', 18);
}
