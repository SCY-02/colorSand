import { Node, Rect, resources, Sprite, SpriteFrame, Texture2D } from 'cc';
import { Phase } from '../core/Game';
import { item } from './Ui';

export class SugarView {
    readonly node: Node;
    private readonly poses: SpriteFrame[] = [];
    private readonly sprite: Sprite;
    private reaction = 0;
    private remaining = 0;
    private applause = -1;
    private disposed = false;

    constructor(parent: Node) {
        this.node = item(parent, '砂糖', 294, -480);
        this.sprite = item(this.node, '砂糖表情', 0, 0, 132, 132).addComponent(Sprite);
        this.sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        resources.load('art/icons/sugar-poses/texture',Texture2D,(error, texture) => {
            if (error || this.disposed) return;
            for (let i=0;i<6;i++) {
                const frame = new SpriteFrame();
                frame.texture = texture;
                frame.rect = new Rect(i%3*192,Math.floor(i/3)*192,192,192);
                this.poses.push(frame);
            }
            this.sprite.spriteFrame = this.poses[0];
        });
    }

    react(pose: 0 | 1 | 2): void {
        this.reaction = pose;
        this.remaining = pose ? .84 : 0;
    }

    celebrate(): void {
        this.applause = 0;
        this.node.setPosition(0,549);
        this.node.setScale(1.78,1.78,1);
    }

    step(dt: number, phase: Phase, steps: number): void {
        this.remaining = Math.max(0,this.remaining-dt);
        let pose = steps < 5 ? 3 : 0;
        if (this.remaining && phase !== Phase.Lost) pose = this.reaction;
        if (this.applause >= 0) {
            this.applause += dt;
            pose = this.applause < 2.1 ? 4 + Math.floor(this.applause/.175)%2 : 1;
        }
        const frame = this.poses[pose];
        if (frame && frame !== this.sprite.spriteFrame) this.sprite.spriteFrame = frame;
    }

    destroy(): void {
        this.disposed = true;
        for (const pose of this.poses) pose.destroy();
        this.node.destroy();
    }
}
