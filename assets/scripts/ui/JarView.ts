import { Graphics, Label, Node } from 'cc';
import { GAME_LAYOUT } from '../core/Layout';
import { HEX, Sand } from '../core/Palette';
import { dot, graphics, label, rect, surface, tint } from './Ui';

export type JarStatus = '需' | '锁' | '满' | '存';
const level = (n: number) => n > 0 ? Math.min(39, 5 + Math.sqrt(n) * 8) : 0;

export class JarView {
    private readonly g: Graphics;
    private readonly amount: Label;
    private readonly face: Graphics;
    private release = 0;
    private target = 0;
    private shown = 0;
    private state: JarStatus = '存';

    constructor(parent: Node, readonly color: Sand) {
        const x = (color - 2.5) * GAME_LAYOUT.jarPitch;
        this.g = graphics(parent, '玻璃暂存罐', x, GAME_LAYOUT.jarY, 94, 100);
        surface(this.g.node, 'bottles/crystal', 110, 110).setPosition(0, 5);
        this.face = graphics(this.g.node, '玻璃高光');
        this.amount = label(this.g.node, '0', 0, -9, 21, 55);
        this.amount.isBold = true;
        this.draw();
    }

    update(amount: number, status: JarStatus, restore = false): void {
        const next = level(amount);
        if (restore) { this.release = 0; this.shown = next; }
        else if (next < this.target) this.release = .48;
        this.state = status;
        this.target = next;
        this.amount.string = String(amount);
        this.amount.color = tint('#65412D');
        this.draw();
    }

    step(dt: number): void {
        if (this.release <= 0 && Math.abs(this.shown - this.target) < .05) return;
        this.release = Math.max(0,this.release-dt);
        this.shown += (this.target - this.shown) * Math.min(1, dt * 10);
        this.draw();
    }

    private draw(): void {
        const g = this.g;
        g.clear();
        const front = this.face;
        front.clear();
        rect(g,-40,-50,80,12,'#814B303F',6);
        if (this.state === '需') {
            rect(g,-42,26,84,34,'#FFCA4C65',17);
            rect(g,-38,29,76,29,'#FFE485',14);
        }
        rect(g,-38,-36,76,54,'#FFFBEEA9',12);
        if (this.shown > .1) {
            const top = -35 + this.shown;
            rect(g,-36,-35,72,this.shown,HEX[this.color],6);
            rect(g,-35,-35,70,Math.min(7,this.shown),'#773C291F',3);
            rect(g,-33,top-3,66,6,'#FFFAD862',3);
            for (let k=0; k<28; k++) {
                dot(g,-31+k*19%63,-34+(k*37%91)/91*this.shown,.6+k%3*.28,k%2?'#FFF6DB8A':'#9E533436');
            }
        }
        rect(front,-28,14,56,6,HEX[this.color],3);
        if (this.state === '锁') {
            rect(front,-36,-34,72,58,'#F2F8FA83',14);
            rect(front,21,2,13,16,'#876346',6);
            rect(front,24,5,7,10,'#FFF7E0',4);
            rect(front,18,-3,19,12,'#B48A57',3);
        }
        rect(front,-21,-21,42,24,'#FFFAEACF',12);
        rect(front,-33,-18,4,31,'#FFFFFFB8',2);
        if (this.state === '满') {
            dot(front,27,24,11,'#39886F');
            for (let i=0;i<10;i++) dot(front,21+i*1.35,24+(i<3 ? -i : i-6),1.65,'#FFFAEF');
        }
        for (let i=0; i<7 && this.release>0; i++) {
            const t = ((.48-this.release)*3 + i/7)%1;
            dot(front,Math.sin(t*10)*9*(1-t),-28-t*28,2.6-t,HEX[this.color]);
        }
    }
}
