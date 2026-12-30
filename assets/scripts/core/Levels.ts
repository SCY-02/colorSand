import { Board, BoardConfig } from './Board';
import { mix, Recipe, Sand } from './Palette';
import { Random } from './Random';

export type Shape = 'sky' | 'sun' | 'ground' | 'flowers' | 'cat' | 'butterfly' | 'clouds' | 'tree' | 'fish' | 'water' | 'house' | 'deer';
export interface Region {
    recipe?: Recipe;
    artwork?: string;
    id: Shape;
    title: string;
    color: Sand;
    units: number;
    stage: number;
}
export interface Tools { undo: number; hint: number; paint: number; shuffle: number }
export interface Level extends BoardConfig {
    trial?: 'flow' | 'guard' | 'pipe' | 'ivy' | 'light' | 'layers' | 'blend' | 'nap';
    garden?: { beds: number[]; dye: Sand };
    objectives?: readonly ('bloom' | 'clearVines')[];
    mechanics?: {
        pipe?: boolean;
        vines?: readonly number[];
        mixOnly?: readonly Sand[];
        layers?: readonly { at: number; color: Sand }[];
        abilities?: readonly { region: Shape; special: 'row' | 'column' }[];
    };
    daily?: number;
    id: number;
    name: string;
    tip: string;
    seed: number;
    steps: number;
    regions: readonly Region[];
    tools: Tools;
}

const { Red: R, Yellow: Y, Blue: B, Green: G, Orange: O, Purple: P } = Sand;
const titles: Record<Shape, string> = {
    sky: '天空', sun: '太阳', ground: '草地', flowers: '花朵', cat: '小猫', butterfly: '蝴蝶',
    clouds: '云朵', tree: '树冠', fish: '小鱼', water: '海水', house: '小屋', deer: '小鹿',
};
type RegionData = readonly [Shape, Sand, number, number?];
function level(id: number, name: string, tip: string, steps: number, weights: number[], regions: RegionData[]): Level {
    return {
        id, name, tip, steps, weights, columns: 7, rows: 7, seed: id === 1 ? 41876 : 40113 + id * 1739,
        infection: id >= 3, directional: id >= 3, specials: true, tools: { undo: 3, hint: id <= 3 ? 12 : 8, paint: id <= 2 ? 0 : 5, shuffle: 3 },
        regions: regions.map(([shape, color, units, stage = 0]) => ({ id: shape, title: titles[shape], color, units, stage })),
    };
}

export const CHAPTERS = [
    { title: '春 · 花开', start: 1, color: '#9F4558' },
    { title: '夏 · 听风', start: 4, color: '#146D66' },
    { title: '秋 · 拾光', start: 7, color: '#A34E1F' },
    { title: '冬 · 暖雪', start: 9, color: '#365D92' },
    { title: '初春', start: 11, color: '#38714B' },
    { title: '暮春', start: 14, color: '#AC485C' },
    { title: '初夏', start: 17, color: '#147879' },
    { title: '盛夏', start: 20, color: '#B45B21' },
] as const;

export function chapterIndex(id: number): number {
    return CHAPTERS.filter(chapter => id >= chapter.start).length - 1;
}

function garden(id: number, name: string, shapes: Shape[]): Level {
    const dyes: Partial<Record<Shape,Sand>> = {sky:B,water:B,ground:G,sun:Y,flowers:R,cat:O,fish:O};
    const budgets = [41,42,41,40,42,42,40,39,42,41,43,41];
    const data = level(id,name,'顺着滑动方向调色，完成首层送调色瓶',budgets[id-11],[4,4,4,3,2,1],
        shapes.map((shape,i) => [shape,dyes[shape]!,i < 2 ? 24 : 18,i < 2 ? 0 : 1]));
    const dye = data.regions[0].color;
    const beds = [[16,18,24,30,32], [10,17,23,24,25,31,38], [9,12,22,26,36,39]];
    const garden = id >= 14 ? { beds: beds[(id-14)%beds.length], dye } : undefined;
    return {...data,garden,objectives:[14,17,18,20,22].includes(id) ? ['bloom'] : [],regions:data.regions.map(r=>({...r,artwork:'term-'+id}))};
}

const snowLake: Level['mechanics'] = {
    pipe: true,
    abilities: [{ region: 'sky', special: 'row' }, { region: 'water', special: 'column' }],
    layers: [{ at: 16, color: O }, { at: 32, color: Y }],
};

export const LEVELS: readonly Level[] = [
    level(1, '花田初晓', '滑动三消，横向四连合成横消，竖向四连合成竖消。', 11, [3, 5, 3, 3], [['sun', Y, 21]]),
    level(2, '春燕过桥', '同色砂块拼成田字，合成十字砂块，消除时横竖齐清。', 12, [3, 4, 5, 3], [['sky', B, 18], ['clouds', Y, 9]]),
    level(3, '花间来客', '按住滑动可预览侵染。只有消除的砂块会落砂。', 15, [5, 4, 4, 3], [['flowers', R, 18], ['sun', Y, 12]]),
    {...level(4, '湖畔秋千', '绿砂只能混出 · 用黄砂侵染蓝砂或反向操作', 20, [3, 5, 5, 0, 2], [['tree', G, 6], ['sun', Y, 6]]), mechanics:{mixOnly:[G]}},
    level(5, '荷塘金鱼', '先填池水，暂存的橙砂将在小鱼解锁时自动落下。', 12, [5, 5, 4, 0, 1], [['water', B, 9], ['fish', O, 9, 1]]),
    level(6, '暮色蝶影', '蓝与红可调成紫。四连、五连和拐角三连能制作特殊砂块。', 10, [5, 3, 5, 0, 0, 1.2], [['butterfly', P, 9], ['flowers', R, 9]]),
    level(7, '丰收花园', '先完成天空与太阳，再为花园添上绿叶和花瓣。', 19, [4, 4, 4, 1.5, 1, 1], [['sky', B, 9], ['sun', Y, 6], ['ground', G, 9, 1], ['flowers', R, 9, 1], ['butterfly', P, 6, 2]]),
    level(8, '枫林小鹿', '先铺满天空，再为枫林和小鹿上色。', 29, [4, 4, 4, 2.6, 2.4, 1], [['sky', B, 9], ['tree', G, 9, 1], ['ground', G, 9, 1], ['flowers', R, 6, 1], ['deer', O, 12, 2]]),
    {...level(9, '雪湖木屋', '先铺满湖面和天空，再为木屋点灯。', 19, [4, 4, 5, 0.8, 1.6, 0.8], [['sky', B, 9], ['water', B, 12], ['sun', Y, 6], ['house', O, 9, 1]]), mechanics:snowLake},
    level(10, '冬窗小猫', '先填窗外雪景，再为围巾、小猫和蝴蝶上色。', 36, [4, 4, 4, 1.6, 1.6, 1.5],
        [['sky', B, 18], ['sun', Y, 9], ['ground', G, 15, 1], ['flowers', R, 9, 1], ['cat', O, 12, 2], ['butterfly', P, 6, 2]]),
    garden(11,'立春·梅兔',['sky','ground','flowers']),
    garden(12,'雨水·春鸭',['water','ground','sun']),
    garden(13,'惊蛰·叶醒',['ground','sun','flowers']),
    garden(14,'春分·纸鸢',['sky','sun','flowers']),
    garden(15,'清明·伞巷',['water','ground','flowers']),
    garden(16,'谷雨·采茶',['ground','sky','flowers']),
    garden(17,'立夏·庭猫',['flowers','water','cat']),
    garden(18,'小满·麦浪',['sky','sun','flowers']),
    garden(19,'芒种·白鹭',['ground','water','sun']),
    garden(20,'夏至·荷鲤',['water','ground','flowers','fish']),
    garden(21,'小暑·瓜棚',['sky','ground','flowers']),
    garden(22,'大暑·向阳',['sky','sun','ground','flowers']),
];

function trial(trial: Exclude<Level['trial'], undefined | 'nap'>, id: number, name: string, tip: string, units: number[], stages: number[], weights: number[]): Level {
    const base = LEVELS[id-1];
    return {...base,trial,name,tip,weights,garden:undefined,
        objectives:trial === 'ivy' ? ['clearVines'] : [],
        mechanics:trial === 'ivy' ? { vines:[9,12,17,22,26,31,36,39] } :
            trial === 'pipe' ? snowLake :
            trial === 'layers' ? { layers:[{at:16,color:O},{at:18,color:P},{at:30,color:P},{at:32,color:O}] } : undefined,
        infection:true,directional:true,steps:{flow:11,guard:11,pipe:16,ivy:16,light:8,layers:18,blend:23}[trial],
        tools:{undo:20,hint:50,paint:4,shuffle:8},
        regions:base.regions.map((r,i)=>({...r,units:units[i],stage:stages[i]}))};
}

const blend = trial('blend',11,'春日调色坊','蓝绿调青，黄绿调嫩绿，各一份调出两份',[20,20,9],[0,0,1],[4,4,4,3,1,1]);
const nap = level(1,'午睡的小猫','蓝砂铺天空，绿砂铺草地，橙砂填小猫',9,[3,0,4,4,5],
    [['sky',B,9],['ground',G,9],['cat',O,12]]);
export const TRIALS: readonly Level[] = [
    trial('flow',3,'花田引色','按住滑动预览，红黄变橙，红蓝变紫',[15,12],[0,0],[4,4,4,1,1]),
    trial('guard',4,'叶色守护','黄蓝混绿，点这里切换保护色',[12,12],[0,0],[4,5,5,2]),
    trial('pipe',9,'雪湖分流','点这里切换蓝砂的优先出口',[12,12,6,6],[0,0,1,1],[3,4,6,1,3]),
    trial('ivy',11,'破藤传色','藤蔓隔色，邻消破藤并向四周染色',[9,9,12],[0,0,1],[4,4,4,3,1]),
    trial('light',6,'月光棱镜','光带内三连合成虹球，交换可收同色',[9,12],[0,0],[5,3,4,1,1,3]),
    trial('layers',10,'冬窗叠彩','逐层解锁，先铺天空和日光',[6,6,6,6,6,6],[0,0,1,1,2,2],[4,4,4,3,3,3]),
    {...blend,seed:59245,regions:blend.regions.map((r,i):Region=>i===0 ? {...r,recipe:'cyan'} :
        i===1 ? {...r,color:Y,recipe:'lime'} : r)},
    {...nap,trial:'nap',seed:41890,regions:nap.regions.map(r=>({...r,artwork:'nap'}))},
];

export function dailyLevel(date: Date): Level {
    const daily = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
    return {
        ...LEVELS[9], daily, seed: daily, name: '每日追色', steps: 32,
        tools: { undo: 3, hint: 6, paint: 1, shuffle: 2 },
        tip: '首波消除目标色得分，连中三次送一瓶调色瓶',
    };
}

export function validateLevel(config: Level): void {
    const reachable = new Set(config.weights.flatMap((weight, color) => weight > 0 ? [color] : []));
    if (config.infection) {
        for (const a of [...reachable]) for (const b of [...reachable]) {
            const color = mix(a, b);
            if (color !== undefined) reachable.add(color);
        }
    }
    const { mechanics, garden, objectives } = config;
    const cells = [...(garden?.beds ?? []), ...(mechanics?.vines ?? []), ...(mechanics?.layers ?? []).map(layer => layer.at)];
    if (cells.some(i => !Number.isInteger(i) || i < 0 || i >= config.rows * config.columns) ||
        (garden && (!config.infection || !garden.beds.length || !reachable.has(garden.dye))) ||
        (objectives?.includes('bloom') && !garden) ||
        (objectives?.includes('clearVines') && !mechanics?.vines?.length) ||
        (mechanics?.pipe && ['sky','water'].some((id,i) => config.regions[i]?.id !== id ||
            config.regions[i].color !== B || config.regions[i].stage !== 0)) ||
        mechanics?.abilities?.some(a => !config.specials || !config.regions.some(r => r.id === a.region)) ||
        mechanics?.layers?.some(l => !Number.isInteger(l.color) || l.color < 0 || l.color > 5) ||
        mechanics?.mixOnly?.some(c => !reachable.has(c) || config.weights[c] || mechanics.layers?.some(l => l.color === c))) {
        throw new Error('关卡机关配置无效：' + config.name);
    }
    const stages = new Set(config.regions.map(region => region.stage));
    if (!config.regions.length || new Set(config.regions.map(region => region.id)).size !== config.regions.length ||
        config.regions.some(region => !reachable.has(region.color) || !Number.isSafeInteger(region.units) || region.units < 1) ||
        Array.from({ length: stages.size }, (_, i) => i).some(i => !stages.has(i)) ||
        config.weights.length > 6 || config.weights.some(w => !Number.isFinite(w) || w < 0) ||
        !Number.isSafeInteger(config.steps) || config.steps < 1) throw new Error('关卡配置无效：' + config.name);
    const board = new Board(config);
    if (!board.legal(board.generate(new Random(config.seed))).length) throw new Error('关卡无法开始');
}
