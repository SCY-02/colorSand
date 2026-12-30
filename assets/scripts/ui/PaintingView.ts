import { Node, Rect, Sprite, SpriteFrame, Texture2D } from 'cc';
import { Artwork, ART_HEIGHT, ART_WIDTH } from '../core/Artwork';
import { Region } from '../core/Levels';
import { GravityPour } from '../core/GravityPour';
import { frame, graphics, item } from './Ui';

export class PaintingView {
    readonly node: Node;
    readonly artwork: Artwork;
    private simulation?: GravityPour;
    private readonly texture = new Texture2D();
    private readonly frame = new SpriteFrame();
    // Static gallery and home previews never allocate a simulation.
    get pour(): GravityPour { return this.simulation ??= new GravityPour(this.artwork); }
    private mask = false;
    private visible = Infinity;

    showLayers(count: number): void {
        if (count === this.visible) return;
        this.visible = count;
        this.upload();
    }

    constructor(parent: Node, readonly regions: readonly Region[], x: number, y: number, w: number, h: number) {
        this.node = item(parent, '沙画作品', x, y, w, h);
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

    // Share the live texture. A preview must never reveal a locked or unfilled region.
    preview(parent: Node): void {
        frame(graphics(parent, '作品预览画框'), 734, 502);
        const sprite = item(parent, '作品预览', 0, 0, 696, 464).addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.spriteFrame = this.frame;
    }

    undo(): void {
        this.pour.undo();
        this.upload();
    }

    complete(): void {
        this.visible = Infinity;
        if (!this.simulation) this.artwork.reset(this.regions.map(()=>1));
        this.upload();
    }

    drawMask(value: boolean): void {
        this.mask = value;
        this.upload();
    }

    step(dt: number): void {
        if (this.pour.advance(dt) && !this.mask) this.upload();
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
