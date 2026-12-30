import { test } from 'node:test';
import assert from 'node:assert/strict';
import board from '../.test-output/core/Board.js';
import palette from '../.test-output/core/Palette.js';
import game from '../.test-output/core/Game.js';
import levels from '../.test-output/core/Levels.js';
import ledger from '../.test-output/core/Ledger.js';
import artwork from '../.test-output/core/Artwork.js';
import { GravityPour } from '../.test-output/core/GravityPour.js';
import random from '../.test-output/core/Random.js';
import timeline from '../.test-output/core/Timeline.js';
import layout from '../.test-output/core/Layout.js';
import saves from '../.test-output/core/Save.js';

test('the illustrated cat reveals only the high-resolution pixels belonging to a filled region', () => {
    const level = levels.LEVELS.find(level => level.regions.some(region => region.id === 'cat'));
    assert.ok(level);
    const art = new artwork.Artwork(level.regions);
    const cat = art.detailed;
    assert.ok(cat);
    const sun = level.regions.findIndex(region => region.id === 'sun');
    art.reset(level.regions.map((_, i) => Number(i === sun)));
    const rendered = cat.render(art.sand);
    for (let y = 0; y < cat.height; y++) for (let x = 0; x < cat.width; x++) {
        const cell = (y >> 1) * artwork.ART_WIDTH + (x >> 1);
        const at = (y * cat.width + x) * 4;
        const expected = art.mask[cell] === sun + 1 ? cat.color : cat.outline;
        for (let c = 0; c < 4; c++) assert.equal(rendered[at + c], expected[at + c]);
    }
    art.reset(level.regions.map(() => 1));
    assert.deepEqual(cat.render(art.sand), cat.color);
});

const { Sand: C } = palette;
const { Game, Phase } = game;
test('daily targets are reachable, score once per swap and restore the third-hit reward on undo', () => {
    const date = new Date(2026, 11, 27, 9);
    const daily = levels.dailyLevel(date);
    assert.equal(daily.daily, 20261227);
    const model = new Game(daily);
    assert.deepEqual(model.snapshot(), new Game(levels.dailyLevel(new Date(2026, 11, 27, 23))).snapshot());
    assert.notDeepEqual(model.grid, new Game(levels.dailyLevel(new Date(2026, 11, 28))).grid);
    const normal = new Game(levels.LEVELS[9], daily.seed);
    for (let hit = 1; hit <= 4; hit++) {
        const before = model.snapshot();
        const move = model.hint(false);
        assert.ok(model.preview(move).units[model.chase.target]);
        model.swap(move);
        model.finish();
        normal.swap(move);
        normal.finish();
        assert.deepEqual(model.grid, normal.grid);
        assert.deepEqual(model.ledger.snapshot(), normal.ledger.snapshot());
        assert.equal(model.chase.points, [0,100,300,600,900][hit]);
        assert.equal(model.tools.paint, hit >= 3 ? 2 : 1);
        if (hit === 3) {
            const after = model.snapshot();
            assert.ok(model.undo());
            assert.deepEqual(model.chase, before.chase);
            assert.equal(model.tools.paint, 1);
            model.swap(move);
            model.finish();
            assert.deepEqual(model.chase, after.chase);
            assert.equal(model.tools.paint, 2);
        }
    }
    const miss = model.board.legal(model.grid).find(move => !model.preview(move).units[model.chase.target]);
    assert.ok(miss);
    model.swap(miss);
    model.finish();
    assert.equal(model.chase.streak, 0);
    assert.equal(model.chase.points, 900);
});

test('daily best is local to the day and independent of the campaign', () => {
    const data = new Map();
    const port = { getItem: key => data.get(key), setItem: (key,value) => data.set(key,value) };
    const save = new saves.Save(port,10);
    save.recordDaily(20261227, 1750);
    save.recordDaily(20261227, 1200);
    const loaded = new saves.Save(port,10);
    assert.equal(loaded.data.daily.best, 1750);
    assert.equal(loaded.data.unlocked, 0);
    assert.deepEqual(loaded.data.gallery, []);
    loaded.recordDaily(20261228, 800);
    assert.equal(loaded.data.daily.best, 800);
});

test('yellow match releases only yellow and infects blue from a snapshot', () => {
    const b = new board.Board({ columns: 3, rows: 3, weights: [1,1,1], infection: true, specials: false });
    const grid = [1,1,1,2,0,2,0,2,0].map(color => ({ color }));
    const result = b.resolve(grid);
    assert.deepEqual(result.units, [0,3,0,0,0,0]);
    assert.equal(result.infections.find(hit => hit.at === 3).color, C.Green);
    assert.equal(result.infections.find(hit => hit.at === 4).color, C.Orange);
    assert.equal(palette.mix(C.Red,C.Blue), C.Purple);
});
test('all boards start ordinary and level one earns specials by matching', () => {
    for (const level of [...levels.LEVELS, levels.dailyLevel(new Date(2026,11,28))]) {
        const game = new Game(level);
        assert.equal(level.specials,true);
        assert.ok(game.grid.every(tile => !tile.special));
        game.shuffle();
        assert.ok(game.grid.every(tile => !tile.special));
    }
    const g = new Game(levels.LEVELS[0]);
    const move = g.board.legal(g.grid).find(m => g.preview(m).creations.some(c => c.kind === 'rainbow'));
    assert.ok(move);
    const turn = g.swap(move);
    const {before,resolution,tinted} = turn.rounds[0];
    const {at,kind} = resolution.creations[0];
    assert.ok(!before[at].special && !resolution.removed.includes(at));
    assert.equal(tinted[at].special,kind);
    assert.equal(resolution.units.reduce((sum,n)=>sum+n,0),new Set(resolution.removed).size);
    assert.equal(g.steps,g.level.steps-1);
});

test('a square alone is a legal swap, paying three cells and reserving the fourth', () => {
    const game = new Game(levels.LEVELS[0]);
    const move = game.board.legal(game.grid).find(m => {
        const lines = game.board.lines(game.board.swapped(game.grid,m));
        return lines.length===1 && lines[0].axis==='square';
    });
    assert.ok(move);
    const preview = game.preview(move);
    const turn = game.swap(move);
    assert.ok(turn.valid);
    assert.equal(game.steps,game.level.steps-1);
    const {before,tinted,resolution} = turn.rounds[0];
    assert.deepEqual(resolution,preview);
    const {at,kind} = resolution.creations[0];
    assert.equal(kind,'cross');
    assert.ok(at===move.a || at===move.b);
    assert.equal(tinted[at].special,'cross');
    assert.ok(!resolution.removed.includes(at));
    assert.equal(resolution.removed.length,3);
    assert.equal(resolution.units[before[at].color],3);
});

test('cross clears both axes once using the original colors on a rectangular board', () => {
    const b = new board.Board({columns:6,rows:4,weights:[1,1,1],infection:true,specials:true});
    const grid = Array.from({length:24},(_,i)=>({color:(i%6+Math.floor(i/6))%3}));
    for (const at of [7,8,9]) grid[at]={color:C.Purple};
    grid[8].special='cross';
    const result=b.resolve(grid);
    const expected=[2,6,7,8,9,10,11,14,20];
    assert.deepEqual(result.removed,expected);
    const units=palette.quantities();
    for (const at of expected) units[grid[at].color]++;
    assert.deepEqual(result.units,units);
});

test('special patterns reserve one cell and intersections are unique', () => {
    const b = new board.Board({ columns: 5, rows: 5, weights: [1,1,1], infection: false, specials: true });
    for (const [indexes, expected] of [
        [[0,1,2,3], 'row'], [[0,5,10,15], 'column'], [[0,1,2,3,4], 'rainbow'],
        [[0,1,5,6], 'cross'], [[0,1,2,5,6,7], 'cross'], [[0,1,2,3,4,5,6], 'rainbow'],
        [[0,1,2,5,10], 'burst'], [[0,1,2,6,11], 'burst'],
    ]) {
        const g = Array.from({ length: 25 }, (_, i) => ({ color: indexes.includes(i) ? 3 : (i % 5 + Math.floor(i / 5)) % 3 }));
        const r = b.resolve(g);
        assert.equal(r.creations[0]?.kind, expected);
        assert.equal(r.removed.length, indexes.length - 1);
    }
});
test('direction, capacity and rupture use the same snapshot and never spread on cascades', () => {
    const b = new board.Board({columns:3,rows:3,weights:[1,1,1],specials:false,infection:true,directional:true});
    const grid = [1,2,1,0,0,0,2,2,3].map(color=>({color}));
    const up={a:7,b:4};
    const r=b.resolve(grid,up);
    assert.deepEqual(r.infections.map(h=>h.color),[C.Orange,C.Purple,C.Orange]);
    assert.deepEqual(b.resolve(grid,{a:4,b:7}).infections.map(h=>h.at),[6,7,8]);
    assert.deepEqual(b.resolve(grid).infections,[]);
    grid[1].charge=3;
    grid[0].charge=2;
    const burst=b.resolve(grid,up);
    assert.deepEqual(burst.removed,[1,3,4,5]);
    assert.deepEqual(burst.units,[3,0,1,0,0,0]);
    assert.equal(b.afterInfection(grid,burst)[0].charge,3);
    assert.equal(grid[0].charge,2);
});

test('garden grows once per swap, rewards flowering and rewinds with the board', () => {
    const level=levels.LEVELS[13];
    const game=new Game(level);
    const move=game.board.legal(game.grid).find(m=>game.preview(m).infections.length);
    const hit=game.preview(move).infections[0];
    const dye=game.board.swapped(game.grid,move)[hit.from].color;
    const g=new Game({...level,garden:{beds:[hit.at],dye}});
    g.growth=1;
    const before=g.snapshot();
    g.swap(move); g.finish();
    assert.equal(g.growth,2);
    assert.ok(g.tools.paint>before.tools.paint);
    assert.ok(g.undo());
    assert.equal(g.growth,1);
    assert.equal(g.tools.paint,before.tools.paint);
});

test('mixed sand uses two equal inputs, shares green by priority and releases red after unlocking', () => {
    const l=levels.TRIALS.find(l=>l.trial==='blend');
    for (const priority of [0,1]) {
        const book=new ledger.Ledger(l.regions);
        book.accept([6,10,10,0,0,0]);
        assert.deepEqual(book.settle(priority),[]);
        book.accept([0,0,0,3,0,0]);
        const drops=book.settle(priority);
        assert.equal(drops.length,1);
        assert.equal(drops[0].region,priority);
        assert.equal(drops[0].recipe,priority?'lime':'cyan');
        assert.equal(drops[0].count,6);
        assert.equal(book.consumed()[C.Green],3);
        book.accept([0,0,0,17,0,0]);
        book.settle(priority);
        assert.deepEqual(book.state.filled,[20,20,5]);
        assert.equal(book.state.overflow[C.Red],1);
        book.accept([4,0,0,0,0,0]);
        book.settle();
        assert.ok(book.complete);
        assert.deepEqual(book.consumed(),[9,10,10,20,0,0]);
        book.assert();
    }
    const g=new Game(l);
    assert.ok(g.switchTrial());
    const before=g.snapshot();
    g.swap(g.hint(false));g.finish();
    assert.ok(g.undo());
    assert.deepEqual(g.ledger.snapshot(),before.ledger);
    assert.equal(g.choice,1);
    assert.equal(g.steps,before.steps);
});

test('nap keeps the three pigments independent throughout filling and restoration', () => {
    const level=levels.TRIALS.find(l=>l.trial==='nap');
    assert.deepEqual(level.regions.map(r=>[r.id,r.color,r.units,r.stage]),
        [['sky',C.Blue,9,0],['ground',C.Green,9,0],['cat',C.Orange,12,0]]);
    const art=new artwork.Artwork(level.regions), plate=art.detailed;
    const empty=plate.render(art.sand,true).slice();
    assert.ok(plate.mask.every(id=>id>=1 && id<=3));
    for (const [i,r] of level.regions.entries()) {
        const book=new ledger.Ledger(level.regions);
        const units=Array(6).fill(0);
        units[r.color]=r.units;
        book.accept(units);
        assert.deepEqual(book.settle().map(d=>d.region),[i]);
        art.target(i,book.state.filled[i]/r.units);
        for (let t=0;t<200 && art.step();t++) {}
        assert.ok(art.order[i].length>1000);
        assert.equal(art.sand.reduce((a,b)=>a+b,0),art.order[i].length);
        const frame=plate.render(art.sand,true);
        for(let y=0;y<plate.height;y++)for(let x=0;x<plate.width;x++){
            if(plate.mask[(y>>1)*artwork.ART_WIDTH+(x>>1)]===i+1)continue;
            const p=(y*plate.width+x)*4;
            for(let k=p;k<p+4;k++)assert.equal(frame[k],empty[k]);
        }
        art.reset([0,0,0]);
        assert.deepEqual(plate.render(art.sand,true),empty);
    }
});

test('nap streams accelerate, land locally and leave a persistent slope without changing the ledger', () => {
    const level=levels.TRIALS.find(l=>l.trial==='nap');
    const art=new artwork.Artwork(level.regions), pour=new GravityPour(art);
    pour.release(2,118,-190);
    const grain=pour.grains[0];
    pour.advance(.1);
    const {x,y,vy}=grain;
    pour.advance(.1);
    assert.ok(grain.vy>vy && grain.y-y>vy*.1 && Math.abs(grain.x-x)<2);
    assert.ok(!art.sand.some(Boolean));
    for(let i=0;i<120 && !art.amounts[2];i++)pour.advance(1/90);
    assert.ok(art.amounts[2]>0 && art.amounts[2]<100);
    assert.ok(art.sand.every((n,i)=>!n || (art.mask[i]===3 && Math.abs(i%240-118)<25)));
    const settle=()=>{
        for(let i=0;i<240 && pour.active;i++)pour.advance(1/60);
        assert.ok(!pour.active);
    };
    settle();
    assert.equal(art.amounts[2], Math.floor(art.order[2].length/12));
    const slope=art.sand.slice();
    pour.checkpoint();
    pour.release(2,5,-100);
    settle();
    const second=art.sand.slice();
    pour.undo();
    assert.deepEqual(art.sand,slope);
    pour.release(2,5,-100);
    settle();
    assert.deepEqual(art.sand,second);
});

test('nap pours overlapping waves at multiple frame rates and never paints missing sand', () => {
    const level=levels.TRIALS.find(l=>l.trial==='nap'), g=new Game(level);
    const art=new artwork.Artwork(level.regions), pour=new GravityPour(art);
    while(g.phase===Phase.Ready){
        const turn=g.swap(g.hint(false));
        const before=g.ledger.snapshot();
        for(const round of turn.rounds){
            pour.emit(round,i=>[(i%7+.5)*34,-(7-Math.floor(i/7))*34]);
            pour.advance(.25);
        }
        for(let i=0;i<150 && pour.active;i++)pour.advance(1/30);
        assert.ok(!pour.active);
        assert.deepEqual(art.amounts,level.regions.map((r,i)=>Math.floor(art.order[i].length*before.filled[i]/r.units)));
        assert.deepEqual(g.ledger.snapshot(),before);
        g.finish();
    }
    assert.ok(art.sand.every(n=>n===1));
});

test('trial presets have aligned paintings, are winnable and preserve sand', () => {
    assert.equal(levels.TRIALS.length,8);
    for(const l of levels.TRIALS){
        const game=new Game(l);
        const art=new artwork.Artwork(l.regions);
        assert.ok(art.detailed);
        while(game.phase===Phase.Ready){
            assert.ok(game.swap(game.hint(false)).valid);
            game.finish();
            game.ledger.assert();
        }
        assert.equal(game.phase,Phase.Won,l.name);
    }
});

test('trial guard, vines, routing and light affect preview without spending steps', () => {
    const [,guard,pipe,ivy,light]=levels.TRIALS.map(l=>new Game(l));
    const m=guard.board.legal(guard.grid).find(m=>guard.preview(m).infections.some(h=>guard.board.swapped(guard.grid,m)[h.at].color===C.Yellow));
    assert.ok(guard.switchTrial());
    assert.equal(guard.steps,guard.level.steps);
    assert.ok(guard.preview(m).infections.every(h=>guard.board.swapped(guard.grid,m)[h.at].color!==C.Yellow));
    assert.ok(pipe.switchTrial());
    const blue=pipe.board.legal(pipe.grid).find(m=>pipe.preview(m).units[C.Blue]);
    const deposits=pipe.swap(blue).rounds[0].deposits;
    assert.equal(deposits.find(d=>d.color===C.Blue).region,1);
    assert.equal(pipe.switchTrial(),false);
    const vines=ivy.vines.slice();
    ivy.swap(ivy.board.legal(ivy.grid).find(m=>ivy.preview(m).removed.some(at=>vines.includes(at))));
    ivy.finish();
    assert.ok(ivy.vines.length<vines.length);
    assert.ok(ivy.undo());
    assert.deepEqual(ivy.vines,vines);
    const lit=light.board.legal(light.grid).find(m=>light.preview(m).creations.some(c=>c.kind==='rainbow'));
    assert.ok(lit);
    const row=light.field.light;
    light.swap(lit);
    assert.equal(light.field.light,row+1);
});

test('locked sand caps at five and records overflow before releasing once', () => {
    const l = new ledger.Ledger([{id:'sun',title:'太阳',color:C.Yellow,units:3,stage:0},
        {id:'cat',title:'小猫',color:C.Orange,units:4,stage:1}]);
    l.accept([0,0,0,0,8,0]); l.settle();
    assert.equal(l.state.stored[C.Orange],5);
    assert.equal(l.state.overflow[C.Orange],3);
    l.accept([0,3,0,0,0,0]);
    assert.equal(l.settle().find(d=>d.color===C.Orange)?.release,true);
    assert.equal(l.state.stored[C.Orange],1);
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
function sandHue(r,g,b) {
    const high=Math.max(r,g,b), delta=high-Math.min(r,g,b);
    if (high<48 || delta/high<.16) return undefined;
    const sector=high===r ? (g-b)/delta : high===g ? 2+(b-r)/delta : 4+(r-g)/delta;
    const hue=(sector*60+360)%360;
    if (hue<15 || hue>=333) return C.Red;
    if (hue<41) return C.Orange;
    if (hue<66) return C.Yellow;
    if (hue<172) return C.Green;
    if (hue<250) return C.Blue;
    return C.Purple;
}

test('gradient and mixer share a mask, preserve printed scenery and use different pigment ramps', () => {
    const images=['ivy','blend'].map(mode=>new artwork.Artwork(levels.TRIALS.find(l=>l.trial===mode).regions).detailed);
    const [plain,mixed]=images;
    assert.deepEqual(plain.mask,mixed.mask);
    const tones=[new Set(),new Set()];
    for(let i=0;i<plain.mask.length;i++){
        const id=plain.mask[i], p=(Math.floor(i/240)*2*plain.width+i%240*2)*4;
        if(id===1||id===2){
            const [r,g,b]=mixed.color.subarray(p,p+3);
            assert.ok(id===1 ? b===g&&g>r : g>r&&r>b);
            tones[id-1].add(g);
        } else {
            for(let k=0;k<3;k++)assert.equal(mixed.color[p+k],plain.color[p+k]);
        }
    }
    assert.ok(tones.every(set=>set.size>30));
});

test('relief view reveals scenery gradually without coloring empty target cells', () => {
    const art = new artwork.Artwork(levels.LEVELS[0].regions);
    const canvas = art.detailed;
    const shot = fraction => {
        art.reset([fraction]);
        return canvas.render(art.sand,true).slice();
    };
    const empty = shot(0), half = shot(.5);
    let remaining = 0, changed = 0;
    art.mask.forEach((id,i)=>{
        const p = (Math.floor(i/240)*2*canvas.width+i%240*2)*4;
        if (id && !art.sand[i]) {
            assert.deepEqual(half.slice(p,p+3),empty.slice(p,p+3));
            remaining++;
        } else if (!id && empty[p] !== canvas.color[p]) {
            assert.ok(Math.abs(half[p]-canvas.color[p])<=Math.abs(empty[p]-canvas.color[p]));
            changed += Number(half[p]!==empty[p]);
        }
    });
    assert.ok(remaining>0 && changed>1000);
    const full = shot(1);
    assert.deepEqual(shot(0),empty);
    assert.notDeepEqual(full,half);
});

test('each sand cell reveals only matching pigment and leaves printed scenery unchanged', () => {
    for (const level of levels.LEVELS) {
        const art=new artwork.Artwork(level.regions);
        const {width,height,color,outline}=art.detailed;
        for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
            const id=art.mask[(y>>1)*artwork.ART_WIDTH+(x>>1)];
            const p=(y*width+x)*4;
            if (!id) {
                for (let c=0;c<4;c++) assert.equal(outline[p+c],color[p+c]);
            } else {
                assert.equal(sandHue(color[p],color[p+1],color[p+2]),level.regions[id-1].color,
                    `${level.name} @ ${x},${y}`);
            }
        }
    }
});

test('every painting has a distinct playable color mask within the texture', () => {
    for(const level of levels.LEVELS){
        const a=new artwork.Artwork(level.regions);
        assert.ok(a.detailed,level.name);
        assert.ok(a.mask.every(id=>id<=level.regions.length),level.name);
        assert.equal(a.order.flat().length,a.mask.filter(Boolean).length);
        a.order.forEach(region=>assert.ok(region.length>30));
        a.target(0,.4);
        for(let i=0;i<500;i++) a.step();
        assert.equal(a.amounts[0],Math.floor(a.order[0].length*.4));
        a.sand.forEach((value,i)=>{if(value) assert.equal(a.mask[i],1);});
        a.reset(level.regions.map(()=>1));
        assert.deepEqual(a.detailed.render(a.sand),a.detailed.color);
    }
});
test('vertical matches, cross intersections, and actual mixed-color elimination', () => {
    const b = new board.Board({ columns:5, rows:5, weights:[1,1,1], infection:true, specials:false });
    const g = Array.from({ length:25 }, (_, i) => ({color:(i%5+Math.floor(i/5))%3}));
    for (const at of [2,7,12,11,13]) g[at] = {color:C.Green};
    const result=b.resolve(g);
    assert.equal(b.lines(g).some(line=>line.axis==='column'),true);
    assert.deepEqual(result.removed,[2,7,11,12,13]);
    assert.deepEqual(result.units,[0,0,0,5,0,0]);
    assert.deepEqual(result.infections,[]);
});
test('infection counts eligible neighbors per original color and uses stable ties', () => {
    const b = new board.Board({columns:5,rows:5,weights:[1,1,1],infection:true,specials:false});
    const cells = Array.from({length:25},(_,i)=>({color:3+(i%5+Math.floor(i/5))%3}));
    for (const i of [7,8,9,17,18,19]) cells[i]={color:C.Red};
    for (const i of [6,11,16]) cells[i]={color:C.Yellow};
    cells[12]={color:C.Blue};
    for (const grid of [cells, cells.map((tile,i)=>[17,18,19].includes(i)?{color:C.Orange}:tile)]) {
        assert.deepEqual(b.resolve(grid).infections.find(hit=>hit.at===12),{at:12,from:7,color:C.Purple});
    }
    const yellowWins = cells.map((tile,i)=>[7,8,9,17,18,19].includes(i)?{color:4+(i%2)}:tile);
    assert.equal(b.resolve(yellowWins).infections.find(hit=>hit.at===12).color,C.Green);
});
test('gravity preserves column order and deterministic replenishment', () => {
    const b = new board.Board({columns:3,rows:3,weights:[1,1,1],infection:false,specials:false});
    const cells = [0,1,2,1,2,0,2,0,1].map(color=>({color}));
    const result = b.fall(cells,[3,6,8],new random.Random(513));
    assert.deepEqual(result,b.fall(cells,[3,6,8],new random.Random(513)));
    assert.equal(result.grid[6],cells[0]);
    assert.equal(result.grid[8],cells[5]);
    assert.equal(result.grid[5],cells[2]);
    assert.ok(result.falls.some(f=>f.to===6&&f.from===0&&f.distance===2));
    assert.equal(result.falls.filter(f=>f.from<0).length,3);
});
test('deadlocked board can be shuffled freely without adding a match', () => {
    const b = new board.Board({columns:3,rows:3,weights:[1,1,1],infection:false,specials:false});
    const cells = [0,1,2,1,2,0,2,0,1].map(color=>({color}));
    assert.equal(b.legal(cells).length,0);
    const shuffled=b.shuffle(cells,new random.Random(97));
    assert.equal(b.lines(shuffled).length,0);
    assert.ok(b.legal(shuffled).length);
    assert.deepEqual(shuffled.map(t=>t.color).sort(),cells.map(t=>t.color).sort());
});
test('manual shuffle keeps ordinary and special tile inventories across the full sized board', () => {
    const model = new Game(levels.LEVELS[0]);
    for (let seed=1; seed<=40; seed++) {
        const rng = new random.Random(seed);
        const original = model.board.generate(rng);
        original[11] = {...original[11],special:'burst'};
        original[29] = {...original[29],special:'column'};
        const shuffled=model.board.shuffle(original,rng);
        const contents=grid=>grid.map(tile=>tile.color+':' +(tile.special??'')).sort();
        assert.deepEqual(contents(shuffled),contents(original));
        assert.equal(model.board.lines(shuffled).length,0);
        assert.ok(model.board.legal(shuffled).length);
    }
});
test('special effects chain without paying protected tiles or duplicate targets', () => {
    const b = new board.Board({columns:5,rows:5,weights:[1,1,1],infection:false,specials:true});
    const cells=Array.from({length:25},(_,i)=>({color:(i%5+Math.floor(i/5))%3}));
    cells[0]={color:C.Purple,special:'row'};
    cells[1]={color:C.Purple};
    cells[2]={color:C.Purple};
    cells[4]={color:C.Yellow,special:'column'};
    const result=b.resolve(cells);
    assert.deepEqual(result.removed,[0,1,2,3,4,9,14,19,24]);
    assert.equal(result.units.reduce((a,b)=>a+b,0),9);
    assert.equal(result.units[C.Purple],3);
});
test('independent matches create separate specials and rainbow removal uses its swapped target', () => {
    const b = new board.Board({columns:5,rows:5,weights:[1,1,1],infection:false,specials:true});
    const cells=Array.from({length:25},(_,i)=>({color:(i%5+Math.floor(i/5))%3}));
    for(const i of [0,1,2,3]) cells[i]={color:C.Green};
    for(const i of [20,21,22,23,24]) cells[i]={color:C.Orange};
    const result=b.resolve(cells,{a:21,b:22});
    assert.deepEqual(result.creations,[{at:0,kind:'row'},{at:22,kind:'rainbow'}]);
    const clean=b.generate(new random.Random(65));
    clean[0]={...clean[0],special:'rainbow'};
    const target=clean[1].color;
    const rainbow=b.resolve(b.swapped(clean,{a:0,b:1}),{a:0,b:1});
    assert.equal(rainbow.units[target],clean.filter(tile=>tile.color===target).length);
    assert.ok(rainbow.removed.includes(1));
});
test('same-color regions settle in sequence with a chain of unlocks', () => {
    const l=new ledger.Ledger([
        {id:'clouds',title:'云',color:C.Blue,units:2,stage:0},{id:'water',title:'海',color:C.Blue,units:2,stage:0},
        {id:'sun',title:'太阳',color:C.Yellow,units:4,stage:1},{id:'flowers',title:'花',color:C.Red,units:2,stage:2},
    ]);
    l.accept([6,7,0,0,0,0]); l.settle();
    l.accept([0,0,5,0,0,0]);
    assert.deepEqual(l.settle().map(({region,count,release})=>[region,count,release]),[[0,2,false],[1,2,false],[2,4,true],[3,2,true]]);
    assert.deepEqual(l.state.stored,[3,1,1,0,0,0]);
    assert.deepEqual(l.state.overflow,[1,2,0,0,0,0]);
    assert.deepEqual(l.settle(),[]);
    l.assert();
});
test('paint with no match consumes no sand and can restore a full undo snapshot', () => {
    const g = new Game(levels.LEVELS[4]);
    const before = g.snapshot();
    const at=g.grid.findIndex(tile=>tile.color!==C.Purple);
    const turn=g.recolor(at,C.Purple);
    assert.equal(turn.rounds.length,0);
    g.finish();
    assert.deepEqual(g.snapshot().ledger,before.ledger);
    assert.equal(g.steps,before.steps);
    assert.ok(g.undo());
    assert.deepEqual(g.snapshot().grid,before.grid);
    assert.equal(g.tools.paint,before.tools.paint);
});
test('timeline cancellation never emits a stale completion, normal timeline completes exactly once', () => {
    const order=[];
    const cues=[{id:'swap',seconds:.15},{id:'tint',seconds:.20},{id:'fall',seconds:.22}];
    const stopped=new timeline.Timeline(cues,c=>order.push(c.id),()=>{},()=>order.push('complete'));
    stopped.tick(.17); stopped.cancel(); stopped.tick(3);
    assert.deepEqual(order,['swap','tint']);
    const run=new timeline.Timeline(cues,c=>order.push(c.id),()=>{},()=>order.push('complete'));
    run.tick(1); run.tick(1);
    assert.deepEqual(order,['swap','tint','swap','tint','fall','complete']);
});
test('safe area keeps all portrait content inside the screen and rectangular board cells square', () => {
    for (const [width,height] of [[320,568],[390,844],[800,900],[1024,768]]) {
        const gaps={top:50,right:5,bottom:20,left:15};
        const f=layout.fit(width,height,gaps);
        assert.ok(f.scale*750+gaps.left+gaps.right<=width+1e-8);
        assert.ok(f.scale*layout.DESIGN.height+gaps.top+gaps.bottom<=height+1e-8);
        for (const [daily,tip,reserve] of [[false,false,0],[false,true,44],[true,true,78]]) {
            const view = layout.workshopLayout((height-gaps.top-gaps.bottom)/f.scale,daily,tip);
            const halfFrame = view.paintingHeight * 159/280;
            assert.ok(view.boardY - layout.GAME_LAYOUT.width / 2 > view.jarY + 60);
            assert.ok(view.jarY - 60 > view.paintingY + halfFrame);
            assert.ok(view.paintingY - halfFrame > -614 - view.offset + reserve);
            assert.ok(view.paintingWidth * 456/420 < 750);
        }
    }
    assert.equal(layout.cellAt(-61,-10,60,7,4),16);
    assert.equal(layout.swipeNeighbor(3,0,-131,60,7,4),10);
    assert.equal(layout.swipeNeighbor(6,90,0,60,7,4),-1);
});
test('save migrates old unlocks, validates preferences and tolerates invalid JSON', () => {
    const values=new Map([['colorsand-unlocked-v1','2'],['colorsand-art-v1-1','1']]);
    const port={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
    const migrated = new saves.Save(port,10);
    assert.deepEqual(migrated.data.gallery,[1]);
    assert.equal(migrated.data.unlocked,2);
    migrated.win(2); migrated.win(2); migrated.update({volume:9,quality:'bad'});
    const loaded=new saves.Save(port,10);
    assert.deepEqual(loaded.data.completed,[1,2]);
    assert.equal(loaded.data.preferences.quality,'high');
    assert.equal(loaded.data.preferences.volume,1);
    values.set('colorsand-save','{');
    assert.equal(new saves.Save(port,10).data.version,1);
});
test('every default level seed can finish using goal-aware legal swaps alone', () => {
    for (const config of levels.LEVELS) {
        const model = new Game(config);
        const candidates = model.grid.flatMap((_, a) => model.board.neighbors(a)
            .filter(b=>b>a).map(b=>({a,b})));
        assert.deepEqual(model.board.legal(model.grid),candidates.filter(move=>model.preview(move).removed.length));
        assert.equal(model.preview({a:1.1,b:2.1}),undefined);
        assert.equal(model.preview({a:999,b:0}),undefined);
        while (model.phase === Phase.Ready) {
            const move = model.hint(false);
            assert.ok(move);
            assert.ok(model.swap(move)?.valid);
            model.finish();
        }
        assert.equal(model.phase,Phase.Won,config.name);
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
            const currentStart=turns;
            const chooser = new random.Random(seed * 4021771 + config.id * 891643);
            assert.deepEqual(g.grid,new Game(config,seed).grid);
            let at90=-1;
            while(g.phase===Phase.Ready){
                assert.equal(g.board.lines(g.grid).length,0);
                const moves=g.board.legal(g.grid);
                assert.ok(moves.length);
                const m=moves[chooser.int(moves.length)];
                const turn=g.swap(m);
                assert.ok(turn?.valid);
                assert.ok(turn.rounds.length<80);
                assert.equal(g.steps,config.steps - ((turns - currentStart) + 1));
                g.finish();
                g.ledger.assert();
                assert.deepEqual(g.ledger.state.pending,[0,0,0,0,0,0]);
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
    assert.ok(metrics.some(row=>row.shuffles>0));
    assert.ok(metrics.every(row=>row.wins>0));
    console.log(JSON.stringify(metrics));
});
