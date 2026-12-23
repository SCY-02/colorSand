import { Graphics, Label, Node } from 'cc';
import { GAME_LAYOUT } from '../core/Layout';
import { HEX, NAMES, Sand } from '../core/Palette';
import { dot, graphics, label, rect, surface, tint } from './Ui';

export type JarStatus = '需' | '锁' | '满' | '存';
const level = (n: number) => n > 0 ? Math.min(51, 6 + Math.sqrt(n) * 8) : 0;

export class JarView {
    private readonly g: Graphics;
    private readonly amount: Label;
    private readonly status: Label;
    private target = 0;
    private shown = 0;
    private state: JarStatus = '存';

    constructor(parent: Node, readonly color: Sand) {
        const x = (color - 2.5) * GAME_LAYOUT.jarPitch;
        this.g = graphics(parent, '玻璃暂存罐', x, GAME_LAYOUT.jarY, 94, 100);
        surface(this.g.node, 'bottles/atelier-glass', 92, 113).setPosition(0, 5);
        this.amount = label(this.g.node, '0', 0, -10, 25, 73);
        this.status = label(this.g.node, NAMES[color], 0, -57, 19, 96);
        this.draw();
    }

    update(amount: number, status: JarStatus): void {
        if (this.state !== status) {
            this.state = status;
            this.draw();
        }
        this.target = level(amount);
        this.amount.string = String(amount);
        this.status.string = NAMES[this.color] + ' · ' + status;
    }

    step(dt: number): void {
        if (Math.abs(this.shown - this.target) < .05) return;
        this.shown += (this.target - this.shown) * Math.min(1, dt * 10);
        this.draw();
    }

    private draw(): void {
        const g = this.g;
        g.clear();
        rect(g, -41, -42, 82, 77, '#906E4930', 19);
        rect(g, -38, -39, 76, 75, this.state === '需' ? '#B6CA9D' : '#F8E9CD85', 17);
        if (this.shown > .1) {
            rect(g, -34, -33, 68, this.shown, HEX[this.color], 13);
            for (let k = 0; k < 12; k++) {
                dot(g, -27 + k * 19 % 56, -32 + (k * 37 % 91) / 91 * this.shown, 1, '#FFF7DE90');
            }
        }
        dot(g, 25, 18, 6, HEX[this.color]);
        this.status.color = tint(this.state === '需' ? '#397054' : '#624B3B');
    }
}
