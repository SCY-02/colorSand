import { test } from 'node:test';
import assert from 'node:assert/strict';
import board from '../.test-output/core/Board.js';
import palette from '../.test-output/core/Palette.js';
import game from '../.test-output/core/Game.js';
import levels from '../.test-output/core/Levels.js';
import ledger from '../.test-output/core/Ledger.js';
import artwork from '../.test-output/core/Artwork.js';

const { Sand: C } = palette;
const { Game, Phase } = game;
test('yellow match releases only yellow and infects blue from a snapshot', () => {
    const b = new board.Board({ columns: 3, rows: 3, weights: [1,1,1], infection: true, specials: false });
    const grid = [1,1,1,2,0,2,0,2,0].map(color => ({ color }));
    const result = b.resolve(grid);
    assert.deepEqual(result.units, [0,3,0,0,0,0]);
    assert.equal(result.infections.find(hit => hit.at === 3).color, C.Green);
    assert.equal(result.infections.find(hit => hit.at === 4).color, C.Orange);
    assert.equal(palette.mix(C.Red,C.Blue), C.Purple);
});
test('special patterns reserve one cell and intersections are unique', () => {
    const b = new board.Board({ columns: 5, rows: 5, weights: [1,1,1], infection: false, specials: true });
    for (const [indexes, expected] of [
        [[0,1,2,3], 'row'], [[0,5,10,15], 'column'], [[0,1,2,3,4], 'rainbow'],
        [[0,1,2,5,10], 'burst'], [[0,1,2,6,11], 'burst'],
    ]) {
        const g = Array.from({ length: 25 }, (_, i) => ({ color: indexes.includes(i) ? 3 : (i % 5 + Math.floor(i / 5)) % 3 }));
        const r = b.resolve(g);
        assert.equal(r.creation?.kind, expected);
        assert.equal(r.removed.length, indexes.length - 1);
    }
});
test('locked sand releases once and excess remains in storage', () => {
    const l = new ledger.Ledger([{id:'sun',title:'太阳',color:C.Yellow,units:3,stage:0},
        {id:'cat',title:'小猫',color:C.Orange,units:4,stage:1}]);
    l.accept([0,0,0,0,8,0]); l.settle();
    assert.equal(l.state.stored[C.Orange],8);
    l.accept([0,3,0,0,0,0]);
    assert.equal(l.settle().find(d=>d.color===C.Orange)?.release,true);
    assert.equal(l.state.stored[C.Orange],4);
    assert.equal(l.state.filled[1],4);
    assert.equal(l.complete,true);
    l.assert();
});
test('invalid rollback, one step, input gate, and exact random restoration', () => {
    const base = levels.LEVELS[0];
    const g = new Game({...base,regions:base.regions.map(r=>({...r,units:200}))});
    const snap = g.snapshot();
    let invalid;
    for(let a=0;a<g.grid.length&&!invalid;a++) for(const b of g.board.neighbors(a)) {
        if(!g.preview({a,b}).removed.length) { invalid={a,b}; break; }
    }
    assert.equal(g.swap(invalid).valid,false);
    g.finish();
    assert.deepEqual(g.snapshot(),snap);
    const move = g.hint(false);
    assert.ok(g.swap(move).rounds.length);
    assert.equal(g.swap(move),undefined);
    assert.equal(g.steps,snap.steps-1);
    g.finish();
    assert.ok(g.undo());
    const restored=g.snapshot();
    assert.deepEqual({...restored,tools:snap.tools},snap);
});
test('last move completes before failure is checked', () => {
    const config = {...levels.LEVELS[0],steps:1,regions:[{id:'sun',title:'太阳',color:C.Yellow,units:1,stage:0}]};
    const g = new Game(config);
    const m = g.board.legal(g.grid).find(m => g.preview(m).units[C.Yellow] > 0);
    assert.ok(m);
    g.swap(m); g.finish();
    assert.equal(g.phase,Phase.Won);
});
test('every painting has a distinct playable color mask within the texture', () => {
    for(const level of levels.LEVELS){
        const a=new artwork.Artwork(level.regions);
        a.order.forEach(region=>assert.ok(region.length>30));
        a.target(0,.4);
        for(let i=0;i<500;i++) a.step();
        assert.equal(a.amounts[0],Math.floor(a.order[0].length*.4));
        a.sand.forEach((value,i)=>{if(value) assert.equal(a.mask[i],1);});
    }
});
test('100 deterministic seeded sessions per level maintain invariants', () => {
    const metrics=[];
    for(const config of levels.LEVELS){
        levels.validateLevel(config);
        let turns=0, chains=0, wins=0, late=0, lateFinish=0, shuffles=0;
        const obtained=[0,0,0,0,0,0];
        for(let seed=1;seed<=100;seed++){
            const g=new Game(config,seed);
            assert.deepEqual(g.grid,new Game(config,seed).grid);
            let at90=-1;
            while(g.phase===Phase.Ready){
                assert.equal(g.board.lines(g.grid).length,0);
                const moves=g.board.legal(g.grid);
                assert.ok(moves.length);
                const m=moves[(seed*937+g.steps*173)%moves.length];
                const turn=g.swap(m);
                assert.ok(turn?.valid);
                assert.ok(turn.rounds.length<80);
                g.finish();
                g.ledger.assert();
                if(at90<0 && g.ledger.progress>=.9 && g.ledger.progress<1) at90=g.steps;
                turns++; chains+=turn.rounds.length;
            }
            if(g.phase===Phase.Won){
                wins++;
                if(at90>=0){lateFinish++;late+=at90-g.steps;}
            }
            g.ledger.state.produced.forEach((n,c)=>{obtained[c]+=n;});
            shuffles+=g.shuffles;
        }
        metrics.push({id:config.id, avgSteps:turns/100, wavesPerMove:+(chains/turns).toFixed(2), wins, lateSteps:lateFinish?+(late/lateFinish).toFixed(2):null, shuffles, avgSand:obtained.map(n=>n/100)});
    }
    console.log(JSON.stringify(metrics));
});
