import { Color, Graphics, Node } from 'cc';
import { HEX, RECIPES } from '../core/Palette';
import { Quality } from '../core/Save';
import { graphics, tint } from './Ui';

const CAP: Record<Quality, number> = { low: 360, medium: 1100, high: 3000 };
const DENSITY: Record<Quality, number> = { low: 16, medium: 36, high: 58 };
const STRIDE = 12;
const SETTLE = .19;
const fallTime = (distance: number) => .12 + Math.sqrt(Math.max(24, distance) / 1750);
export const jarArrival = fallTime(370);
const shades = [...HEX, RECIPES.cyan.hex, RECIPES.lime.hex].map(hex => {
    const c = tint(hex);
    return [c, new Color(Math.min(255, c.r + 32), Math.min(255, c.g + 32), Math.min(255, c.b + 32), 235)];
});

export class Particles {
    readonly surface: Graphics;
    readonly buffer = new Float32Array(CAP.high * STRIDE);
    count = 0;
    quality: Quality = 'high';
    private fast = 0;

    constructor(parent: Node) { this.surface = graphics(parent, '彩砂批量粒子'); }

    clear(): void { this.count = 0; this.surface.clear(); }

    pour(x: number, y: number, c: number, target: () => readonly [number, number], delay = 0, streams = 1,
        pipe?: readonly [number,number]): number {
        const limit = CAP[this.quality];
        const density = DENSITY[this.quality] * Math.min(7, streams);
        let arrival = 0;
        for (let i = 0; i < density && this.count < limit; i++) {
            const p = this.count++ * STRIDE;
            const g = this.buffer;
            const [tx, ty] = target();
            const phase = i/density;
            const radius = (delay ? 14 : 39)*(1-phase*.94);
            const along = (2*Math.random()-1)*radius;
            const edge = i%4<2 ? radius : -radius;
            g[p] = x + (i%2 ? edge : along);
            g[p + 1] = y + (i%2 ? along : edge);
            g[p + 2] = tx;
            g[p + 3] = ty;
            const stagger = phase * .26 + .012 * Math.sin(phase * 19) + Math.random() * .014;
            g[p + 4] = -delay - stagger;
            g[p + 5] = c;
            g[p + 6] = 1.3 + Math.random() * 2.6;
            g[p + 7] = fallTime(y - ty);
            g[p + 8] = (Math.random() - .5) * (i % 11 === 0 ? 59 : 19);
            g[p + 9] = i % 4 === 0 ? 1 : 0;
            g[p+10] = pipe?.[0] ?? 0;
            g[p+11] = pipe?.[1] ?? 0;
            if (pipe) g[p+7] += .32;
            if (i === 0) arrival = delay + stagger + g[p + 7];
        }
        return arrival;
    }

    step(dt: number): void {
        if (!this.count) return;
        this.fast = dt > 1 / 34 ? Math.min(20, this.fast + 1) : Math.max(0, this.fast - 1);
        const effective = this.fast > 12 ? Math.min(CAP.medium, CAP[this.quality]) : CAP[this.quality];
        const g = this.buffer;
        this.count = Math.min(this.count, effective);
        this.surface.clear();
        for (let i = this.count - 1; i >= 0; i--) {
            const p = i * STRIDE;
            g[p + 4] += dt;
            if (g[p + 4] >= g[p + 7] + SETTLE) {
                const last = --this.count * STRIDE;
                g.copyWithin(p, last, last + STRIDE);
            }
        }
        for (let c=0;c<shades.length;c++) for (let v = 0; v < 2; v++) {
            this.surface.fillColor = shades[c][v];
            let paths = 0;
            for (let i = 0; i < this.count; i++) {
                const p = i * STRIDE;
                if (g[p + 5] !== c || g[p + 9] !== v || g[p + 4] < 0) continue;
                const t = Math.min(1, g[p + 4] / g[p + 7]);
                const bounce = Math.max(0, (g[p + 4] - g[p + 7]) / SETTLE);
                const steer = t*t*(3-2*t);
                let x = g[p] + (g[p + 2] - g[p]) * steer + g[p + 8] * (Math.sin(Math.PI * t) + bounce * .62);
                let y = g[p + 1] + (g[p + 3] - g[p + 1]) * t * t +
                    (4 + Math.abs(g[p + 8]) * .23) * 4 * bounce * (1 - bounce);
                if (g[p+10] && t<1) {
                    const drop = Math.min(1,t/.58), run = Math.max(0,Math.min(1,(t-.58)/.18));
                    const exit = Math.max(0,(t-.76)/.24);
                    x = g[p]*(1-drop)+g[p+10]*(run-exit)+g[p+2]*exit;
                    y = g[p+1]+(g[p+11]-g[p+1])*drop*drop+(g[p+3]-g[p+11])*exit*exit;
                }
                const size = g[p + 6] * (1 - bounce * .78);
                const streak = bounce ? 1 : 1 + t * t * (v ? 2.6 : 1.2);
                this.surface.rect(x - size / 2, y, size, size * streak);
                if (++paths % 180 === 0) this.surface.fill();
            }
            if (paths % 180) this.surface.fill();
        }
    }
}
