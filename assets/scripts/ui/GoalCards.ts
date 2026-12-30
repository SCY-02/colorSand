import { Graphics, Label, Node } from 'cc';
import { Level } from '../core/Levels';
import { LedgerState } from '../core/Ledger';
import { HEX, RECIPES } from '../core/Palette';
import { dot, graphics, GREEN, item, label, rect, surface, tint } from './Ui';

const tiles = ['red','yellow','blue','green','orange','purple'];
interface Card {
    index: number;
    count: Label;
    bar: Graphics;
    check: Graphics;
    width: number;
    amount: number;
    bounce: number;
}

export class GoalCards {
    private readonly root: Node;
    private cards: Card[] = [];
    private readonly lastStage: number;
    private stage = -1;
    private flip = 0;
    private pending?: LedgerState;

    constructor(parent: Node, private readonly level: Level) {
        this.lastStage = Math.max(...level.regions.map(r=>r.stage));
        this.root = item(parent,'收集目标',-141,-15);
    }

    private build(stage: number): void {
        this.stage = stage;
        for (const card of this.cards) card.bar.node.destroy();
        const ids = this.level.regions.flatMap((r,i)=>r.stage === stage ? [i] : []);
        const pitch = 386/ids.length;
        this.cards = ids.map((index,i)=>{
            const region = this.level.regions[index];
            const bar = graphics(this.root,'目标卡 '+index,(i-(ids.length-1)/2)*pitch,0);
            const width = Math.min(260,pitch-10);
            const size = ids.length===1 ? 57 : ids.length===2 ? 46 : 36;
            const recipe = region.recipe && RECIPES[region.recipe];
            const iconX = -width/2 + size/2 + 2;
            if (recipe) {
                label(bar.node,recipe.name,iconX,2,15,36,25);
            } else {
                surface(bar.node,'blocks/sand-'+tiles[region.color],size,size).setPosition(iconX,3);
            }
            const pipe = this.level.mechanics?.pipe && index < 2;
            if (pipe) label(bar.node,index?'湖面':'天空',size/2-6,15,16,64,20);
            const count = label(bar.node,'',size/2-7,pipe?-5:3,ids.length===1?36:26,width-size-19,pipe?24:44,true);
            count.isBold = true;
            const check = graphics(bar.node,'目标完成',iconX-size*.32,16);
            dot(check,0,0,10,GREEN);
            for (let n=0;n<10;n++) dot(check,-5+n*1.2, n<3 ? -n : n-6,1.55,'#FFFFFF');
            return { index, bar, width, count, check, amount:-1, bounce:0 };
        });
    }

    update(state: LedgerState, restore = false): void {
        const stage = Math.min(state.stage, this.lastStage);
        if (restore || this.stage<0) {
            this.flip=0;
            this.pending=undefined;
            this.root.setScale(1,1,1);
            this.build(stage);
        } else if (stage!==this.stage) {
            this.pending=state;
            if (!this.flip) this.flip=.48;
        }
        for (const card of this.cards) {
            const r = this.level.regions[card.index], n=state.filled[card.index];
            if (card.amount===n) continue;
            if (card.amount>=0 && n>card.amount) card.bounce=.28;
            card.amount=n;
            card.count.string=n+' / '+r.units;
            card.check.node.active=n===r.units;
            card.count.color=tint(n===r.units?GREEN:'#54331D');
            const ink=r.recipe?RECIPES[r.recipe].hex:HEX[r.color];
            const track = card.bar;
            track.clear();
            if (r.recipe) dot(track,-card.width/2+25,2,18,ink);
            rect(track,-card.width/2,-32,card.width,10,'#E2D3BB',5);
            if(n) rect(track,-card.width/2,-32,card.width*n/r.units,10,ink,5);
        }
    }

    step(dt: number): void {
        if (this.flip) {
            this.flip=Math.max(0,this.flip-dt);
            if (this.pending && this.flip<=.14) {
                const state=this.pending;
                this.pending=undefined;
                this.build(Math.min(state.stage,this.lastStage));
                this.update(state);
            }
            this.root.setScale(Math.min(1,Math.abs(this.flip-.14)/.14),1,1);
        }
        for (const card of this.cards) if (card.bounce) {
            card.bounce=Math.max(0,card.bounce-dt);
            const s=1+.15*Math.sin(Math.PI*card.bounce/.28);
            card.count.node.setScale(s,s,1);
        }
    }
}
