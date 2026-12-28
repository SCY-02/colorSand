import { Node, Rect, Sprite, SpriteFrame, Texture2D } from 'cc';
import { Artwork, ART_HEIGHT, ART_WIDTH } from '../core/Artwork';
import { Region } from '../core/Levels';
import { frame, graphics, item } from './Ui';

export class PaintingView {
    readonly node: Node;
    readonly artwork: Artwork;
    private readonly texture = new Texture2D();
    private readonly frame = new SpriteFrame();
    private readonly clock = 1 / 30;
    private elapsed = 0;
    private mask = false;
    private visible = Infinity;

    showLayers(count: number): void {
        if (count === this.visible) return;
        this.visible = count;
        this.upload();
    }

    constructor(parent: Node, readonly regions: readonly Region[], x: number, y: number, w: number, h: number) {
        this.node = item(parent, '沙画作品', x, y);
        frame(graphics(this.node, '奶油色画框'), w + 36, h + 38);
        this.artwork = new Artwork(regions);
        const width = this.artwork.detailed?.width ?? ART_WIDTH;
        const height = this.artwork.detailed?.height ?? ART_HEIGHT;
        this.texture.reset({ width, height });
        this.frame.texture = this.texture;
        this.frame.rect = new Rect(0, 0, width, height);
        const sprite = item(this.node, '画布动态纹理', 0, 0, w, h).addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.spriteFrame = this.frame;
        this.upload();
    }

    target(filled: readonly number[]): void {
        filled.forEach((count, i) => this.artwork.target(i, count / this.regions[i].units));
    }

    sync(filled: readonly number[]): void {
        this.artwork.reset(filled.map((count, i) => count / this.regions[i].units));
        this.upload();
    }

    complete(): void { this.visible = Infinity; this.sync(this.regions.map(region => region.units)); }

    drawMask(value: boolean): void {
        this.mask = value;
        this.upload();
    }

    step(dt: number): void {
        this.elapsed += dt;
        let dirty = false;
        for (let n = 0; this.elapsed >= this.clock && n < 4; n++) {
            this.elapsed -= this.clock;
            if (this.artwork.step()) dirty = true;
        }
        this.elapsed = Math.min(this.elapsed, this.clock * 2);
        if (dirty && !this.mask) this.upload();
    }

    destroy(): void {
        this.node.active = false;
        this.frame.destroy();
        this.texture.destroy();
        this.node.destroy();
    }

    private upload(): void {
        const art = this.artwork;
        const detailed = art.detailed;
        this.texture.uploadData(detailed ? (this.mask ? detailed.color : detailed.render(art.sand,true,this.visible)) :
            (this.mask ? art.tinted : art.pixels));
    }
}
