import { Color, Graphics, Node } from 'cc';
import { COLORS, HEX, Sand } from '../core/Palette';
import { Quality } from '../core/Save';
import { graphics, tint } from './Ui';

const CAP: Record<Quality, number> = { low: 360, medium: 1100, high: 3000 };
const DENSITY: Record<Quality, number> = { low: 7, medium: 13, high: 23 };
const STRIDE = 10;
const shades = HEX.map(hex => {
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

    pour(x: number, y: number, c: Sand, target: () => readonly [number, number], delay = 0, streams = 1): void {
        const limit = CAP[this.quality];
        const density = DENSITY[this.quality] * Math.min(7, streams);
        for (let i = 0; i < density && this.count < limit; i++) {
            const p = this.count++ * STRIDE;
            const g = this.buffer;
            const [tx, ty] = target();
            g[p] = x + (Math.random() - .5) * 43;
            g[p + 1] = y + (Math.random() - .5) * 35;
            g[p + 2] = tx;
            g[p + 3] = ty;
            g[p + 4] = -delay - Math.random() * (streams > 1 ? .29 : .15);
            g[p + 5] = c;
            g[p + 6] = 1.1 + Math.random() * 2.13;
            g[p + 7] = .24 + Math.sqrt(Math.abs(ty - y)) * .012 + Math.random() * .12;
            g[p + 8] = (Math.random() - .5) * 28;
            g[p + 9] = i % 4 === 0 ? 1 : 0;
        }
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
            if (g[p + 4] >= g[p + 7] + .13) {
                const last = --this.count * STRIDE;
                g.copyWithin(p, last, last + STRIDE);
            }
        }
        for (const c of COLORS) for (let v = 0; v < 2; v++) {
            this.surface.fillColor = shades[c][v];
            let paths = 0;
            for (let i = 0; i < this.count; i++) {
                const p = i * STRIDE;
                if (g[p + 5] !== c || g[p + 9] !== v || g[p + 4] < 0) continue;
                const t = Math.min(1, g[p + 4] / g[p + 7]);
                const bounce = Math.max(0, (g[p + 4] - g[p + 7]) / .13);
                const x = g[p] + (g[p + 2] - g[p]) * t * t + g[p + 8] * (Math.sin(3.14 * t) + bounce);
                const y = g[p+1] + (g[p+3] - g[p+1]) * t * t + 16 * Math.sin(Math.PI * t) + 7 * Math.sin(bounce * Math.PI);
                const size = g[p + 6] * (1 - bounce * .82);
                this.surface.rect(x, y, size, size);
                if (++paths % 180 === 0) this.surface.fill();
            }
            if (paths % 180) this.surface.fill();
        }
    }
}
