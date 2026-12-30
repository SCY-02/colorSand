// npm run check:core && node tools/balance.cjs [sessions] [turn limit for tuning]
const { LEVELS, TRIALS } = require('../.test-output/core/Levels');
const { Game, Phase } = require('../.test-output/core/Game');
const { Random } = require('../.test-output/core/Random');
const sessions = Number(process.argv[2] || 100);
const limit = Number(process.argv[3]);
function simulate(config, guided, seed) {
    const game = new Game(config, seed);
    const rng = new Random(seed * 4021771 + config.id * 891643);
    let waves = 0;
    while (game.phase === Phase.Ready) {
        let move;
        if (guided) move = game.hint(false);
        else {
            const moves = game.board.legal(game.grid);
            move = moves[rng.int(moves.length)];
            if (config.directional && rng.int(2)) move = { a: move.b, b: move.a };
        }
        const turn = game.swap(move);
        if (!turn?.valid) throw Error(config.name + ' invalid swap');
        waves += turn.rounds.length;
        game.finish();
        game.ledger.assert();
    }
    return { waves, turns: config.steps - game.steps, win: game.phase === Phase.Won };
}
console.log('level steps random% hint% waves/randomStep oneMove% defaultHintSteps avgRandomWinSteps avgHintWinSteps');
for (const original of [...LEVELS, ...TRIALS]) {
    const config = limit ? { ...original, steps: limit } : original;
    const run = guided => Array.from({ length: sessions }, (_, i) => simulate(config, guided, i+1));
    const random = run(false), guided = run(true);
    const sum = key => random.reduce((n, r) => n+r[key], 0);
    const percent = list => +(100 * list.filter(r => r.win).length / sessions).toFixed(1);
    const average = list => {
        const wins = list.filter(r => r.win);
        return wins.length ? (wins.reduce((n,r)=>n+r.turns,0) / wins.length).toFixed(2) : '-';
    };
    const fixed = simulate(config, true, config.seed);
    console.log(config.trial || config.id, config.steps, percent(random), percent(guided),
        (sum('waves') / sum('turns')).toFixed(2), 100*random.filter(r=>r.win && r.turns===1).length/sessions,
        fixed.win ? fixed.turns : '-', average(random), average(guided));
}
