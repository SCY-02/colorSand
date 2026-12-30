import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Board } from '../.test-output/core/Board.js';
import { Game, Phase } from '../.test-output/core/Game.js';
import { LEVELS, TRIALS, validateLevel } from '../.test-output/core/Levels.js';
import { Random } from '../.test-output/core/Random.js';
import { Sand } from '../.test-output/core/Palette.js';

test('only refill-assisted groups lose high-tier rewards', () => {
    const board = new Board({...LEVELS[0], columns:5, rows:3});
    const grid = [0,0,0,0,0, 1,2,1,2,1, 2,1,2,1,2].map(color=>({color}));
    const resolve = i => board.resolve(grid, undefined, {fresh:new Set([grid[i]])});
    assert.equal(resolve(7).creations[0].kind,'rainbow');
    assert.deepEqual(resolve(1).creations,[]);
    assert.equal(resolve(1).units[0],5);
    grid[4].color=2;
    assert.equal(resolve(1).creations[0].kind,'row');
});

test('a peeled tile falls with its column and pays its core only on a subsequent match', () => {
    const board = new Board({...LEVELS[0], columns:3, rows:3, specials:false});
    const grid = [2,1,2, 0,0,0, 1,2,1].map(color=>({color}));
    grid[4].innerColor=1;
    const first = board.resolve(grid);
    assert.deepEqual(first.units,[3,0,0,0,0,0]);
    const peeled = board.fall(grid,first.removed,new Random(7));
    assert.deepEqual(peeled.grid[4],{color:1});
    assert.equal(peeled.falls.filter(f=>f.from<0).length,2);
    const next = board.fall(peeled.grid,[7],new Random(8));
    assert.ok(next.falls.some(f=>f.from===4 && f.to===7));
    assert.equal(board.resolve(next.grid).units[1],3);
    assert.equal(grid[4].innerColor,1);
});

test('painting alone cannot win a required garden and a final bloom wins before step exhaustion', () => {
    const level = LEVELS[13];
    const base = new Game(level);
    const move = base.board.legal(base.grid).find(m=>base.preview(m).infections.length);
    const hit = base.preview(move).infections[0];
    const dye = base.board.swapped(base.grid,move)[hit.from].color;
    for (const growth of [0,1]) {
        const g = new Game({...level,steps:1,garden:{beds:[hit.at],dye}});
        g.growth=growth;
        for (let i=0; i<g.ledger.stageCount; i++) {
            g.ledger.accept(Array(6).fill(100));
            g.ledger.settle();
        }
        assert.ok(g.ledger.complete && !g.complete);
        const before = g.snapshot();
        assert.ok(g.previewMechanics(move,g.preview(move)).grow);
        assert.deepEqual(g.snapshot(),before);
        g.swap(move);
        g.finish();
        assert.equal(g.phase,growth ? Phase.Won : Phase.Lost);
        g.ledger.assert();
        if (!growth) {
            assert.ok(g.undo());
            assert.equal(g.growth,0);
            assert.equal(g.steps,1);
        }
    }
});

test('both routes preview the correct one-shot reward and rewind the board, ledger and RNG', () => {
    const level = TRIALS.find(l=>l.trial==='pipe');
    const outcomes = [];
    for (const choice of [0,1]) {
        const g = new Game(level);
        if (choice) assert.ok(g.switchTrial());
        const move = g.board.legal(g.grid).find(m=>g.preview(m).units[Sand.Blue]===3);
        assert.ok(move);
        g.ledger.accept([0,0,9,0,0,0]);
        g.ledger.settle(choice);
        const before = g.snapshot();
        const preview = g.previewMechanics(move,g.preview(move));
        const special = choice ? 'column' : 'row';
        assert.deepEqual(preview.abilities.map(a=>a.special),[special]);
        assert.deepEqual(g.snapshot(),before);
        const first = g.swap(move).rounds[0];
        assert.deepEqual(first.ledger,preview.projected.state);
        assert.equal(first.after[24].special,special);
        outcomes.push(first.after);
        g.finish();
        assert.equal(g.switchTrial(),false);
        assert.ok(g.undo());
        assert.deepEqual({...g.snapshot(),tools:before.tools},before);
        assert.deepEqual(g.swap(move).rounds[0],first);
    }
    assert.notDeepEqual(outcomes[0],outcomes[1]);
});

test('mix-only green cannot be spawned or painted, and hints can finish without tools', () => {
    const level=LEVELS[3], g=new Game(level);
    assert.ok(g.grid.every(t=>t.color!==Sand.Green));
    const before=g.snapshot();
    assert.equal(g.recolor(0,Sand.Green),undefined);
    assert.deepEqual(g.snapshot(),before);
    while(g.phase===Phase.Ready) {
        const turn=g.swap(g.hint(false));
        for(const round of turn.rounds) for(const fall of round.falls) {
            if(fall.from<0) assert.notEqual(round.after[fall.to].color,Sand.Green);
        }
        g.finish();
    }
    assert.equal(g.phase,Phase.Won);
    assert.throws(()=>validateLevel({...level,weights:[3,5,5,1,2]}));
    assert.throws(()=>validateLevel({...level,objectives:['bloom']}));
});

test('all trial components validate and remaining vines block completion', () => {
    TRIALS.forEach(validateLevel);
    const g = new Game(TRIALS.find(l=>l.trial==='ivy'));
    for (let i=0; i<g.ledger.stageCount; i++) {
        g.ledger.accept(Array(6).fill(100));
        g.ledger.settle();
    }
    assert.ok(g.ledger.complete && !g.complete);
    while(g.phase===Phase.Ready) {
        g.swap(g.hint(false));
        g.finish();
    }
    assert.equal(g.phase,Phase.Won);
    assert.equal(g.vines.length,0);
});
