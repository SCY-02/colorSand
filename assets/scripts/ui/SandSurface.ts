import { Rect, SpriteFrame, Texture2D } from 'cc';
import { pixels } from '../core/SeasonCanvas';
import { SAMPLES } from './SandSamples';

const N = 48, AREA = N*N;
const samples = pixels(SAMPLES);
const noise = Float32Array.from({length:AREA}, (_,i) => {
    const n = Math.imul(i+1, 2654435761);
    return (Math.imul(n ^ (n >>> 16), 2246822519) >>> 0) / 4294967296;
});
const clamp = (n:number) => Math.max(0, Math.min(1,n));

// One reusable frame per simultaneously animated cell. The wave front is
// measured from the touching edge in texture space (positive y points down).
export class SandSurface {
    private readonly texture = new Texture2D();
    private readonly rgba = new Uint8Array(AREA*4);
    readonly frame = new SpriteFrame();

    constructor() {
        this.texture.reset({width:N,height:N});
        this.frame.texture = this.texture;
        this.frame.rect = new Rect(0,0,N,N);
    }

    draw(color: number, t: number, dx = 0, dy = 0, source = color, result = color): SpriteFrame {
        const out = this.rgba;
        for (let i=0; i<AREA; i++) {
            const x = (i%N+.5)/N-.5, y = (Math.floor(i/N)+.5)/N-.5;
            const u = i*4, base = color*AREA*4+u;
            const jitter = noise[i]-.5;
            if (dx || dy) {
                const depth = .5-x*dx-y*dy;
                const across = x*dy+y*dx;
                const wet = t*1.62-.14-depth+jitter*.15+.045*Math.sin(17*across+3*t);
                // A sparse leading edge, then the incoming pigment, then the mixed sand.
                const flow = clamp(wet*9) + (wet<0 && wet>-.09 && jitter>.33 ? .72 : 0);
                const blend = clamp((wet-.095)*3.95);
                for (let k=0;k<3;k++) {
                    const ink = samples[source*AREA*4+u+k]*(1-blend)+samples[result*AREA*4+u+k]*blend;
                    out[u+k] = samples[base+k]*(1-flow)+ink*flow;
                }
                out[u+3] = samples[base+3];
            } else {
                const edge = 1-2*Math.max(Math.abs(x),Math.abs(y));
                const remaining = edge-t*1.17+jitter*.24*Math.sin(t*Math.PI)-y*t*.22;
                out[u] = samples[base];
                out[u+1] = samples[base+1];
                out[u+2] = samples[base+2];
                out[u+3] = samples[base+3]*clamp(remaining*24);
            }
        }
        this.texture.uploadData(out);
        return this.frame;
    }

    destroy(): void { this.frame.destroy(); this.texture.destroy(); }
}
