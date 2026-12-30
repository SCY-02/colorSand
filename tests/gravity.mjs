import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Artwork } from '../.test-output/core/Artwork.js';
import { GravityPour } from '../.test-output/core/GravityPour.js';
import { Game, Phase } from '../.test-output/core/Game.js';
import { LEVELS, TRIALS, dailyLevel } from '../.test-output/core/Levels.js';
import { Sand } from '../.test-output/core/Palette.js';

test('all campaign, daily and trial masks accept their exact quotas in stage order', () => {
    for (const level of [...LEVELS,...TRIALS,dailyLevel(new Date(2026,11,27))]) {
        const art = new Artwork(level.regions), pour = new GravityPour(art);
        // Overlap every wave, including drops from outside a narrow frame.
        for (const [i,region] of level.regions.entries()) {
            for (let unit=0;unit<region.units;unit++) pour.release(i,unit%2 ? -28 : 264,-80);
        }
        for (let t=0;t<450 && pour.active;t++) {
            pour.advance(1/30);
            const stage = pour.stage;
            for (const [i,r] of level.regions.entries()) {
                if (r.stage>stage) assert.equal(art.amounts[i],0,level.name);
                assert.ok(art.amounts[i]<=art.order[i].length,level.name);
            }
        }
        assert.equal(pour.active,false,level.name);
        assert.deepEqual(pour.landed,level.regions.map(r=>r.units),level.name);
        assert.ok(art.sand.every((n,i)=>n===Number(art.mask[i]>0)),level.name);
    }
});

test('a shared pigment splits between outlets without reusing a source tile', () => {
    const level=LEVELS[8], art=new Artwork(level.regions), pour=new GravityPour(art);
    const round = {
        before:[{color:Sand.Blue},{color:Sand.Red},{color:Sand.Blue},{color:Sand.Blue}],
        resolution:{removed:[0,1,2,3]},
        deposits:[
            {color:Sand.Blue,region:1,count:1,release:false},
            {color:Sand.Blue,region:0,count:2,release:false},
        ],
    };
    const sources=[], stored=[];
    pour.emit(round,(at,r)=>{
        sources.push([at,r]);
        return [r ? 165 : 75,7,.8];
    },undefined,at=>stored.push(at));
    assert.deepEqual(sources,[[0,1],[2,0],[3,0]]);
    assert.deepEqual(stored,[1]);
    pour.advance(.75);
    assert.ok(!art.sand.some(Boolean));
    pour.advance(4);
    assert.deepEqual(pour.landed,[2,1,0,0]);
});

test('stored and mixed releases survive overlapping waves and replay without changing the ledger', () => {
    for(const level of [LEVELS[4],TRIALS.find(l=>l.trial==='blend')]){
        const g = new Game(level), art = new Artwork(level.regions), pour = new GravityPour(art);
        let releases=0;
        while (g.phase===Phase.Ready) {
            const before=art.sand.slice();
            const turn=g.swap(g.hint(false)), snapshot=g.ledger.snapshot();
            const run=()=>{
                pour.checkpoint();
                for(const round of turn.rounds){
                    pour.emit(round,at=>[(at%7+.5)*34,-150],d=>{
                        releases+=d.count;
                        return [d.recipe ? 164 : 15,-10,.55];
                    });
                    pour.advance(.3);
                }
                pour.advance(8);
                assert.equal(pour.active,false);
                assert.deepEqual(pour.landed,snapshot.filled);
                assert.deepEqual(g.ledger.snapshot(),snapshot);
            };
            run();
            const first=art.sand.slice();
            pour.undo();
            assert.deepEqual(art.sand,before);
            run();
            assert.deepEqual(art.sand,first);
            g.finish();
        }
        assert.ok(releases>0,level.name);
    }
});
