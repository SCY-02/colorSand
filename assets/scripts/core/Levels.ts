import { Board, BoardConfig } from './Board';
import { mix, Sand } from './Palette';
import { Random } from './Random';

export type Shape = 'sky' | 'sun' | 'ground' | 'flowers' | 'cat' | 'butterfly' | 'clouds' | 'tree' | 'fish' | 'water' | 'house' | 'deer';
export interface Region {
    id: Shape;
    title: string;
    color: Sand;
    units: number;
    stage: number;
}
export interface Tools { undo: number; hint: number; paint: number; shuffle: number }
export interface Level extends BoardConfig {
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
        id, name, tip, steps, weights, columns: 7, rows: 7, seed: 40113 + id * 1739,
        infection: id >= 3, specials: id >= 6, tools: { undo: 3, hint: id <= 3 ? 12 : 8, paint: id <= 2 ? 0 : 5, shuffle: 3 },
        regions: regions.map(([shape, color, units, stage = 0]) => ({ id: shape, title: titles[shape], color, units, stage })),
    };
}

export const LEVELS: readonly Level[] = [
    level(1, '小太阳', '滑动砂块，或依次点击相邻两格。三个同色连成一线即可消除。', 18, [3, 5, 3], [['sun', Y, 9]]),
    level(2, '蓝天与云朵', '消除蓝砂填天空，消除黄砂点亮云朵。', 23, [3, 4, 5], [['sky', B, 12], ['clouds', Y, 6]]),
    level(3, '一朵小花', '按住滑动可预览侵染。只有消除的砂块会落砂。', 25, [5, 4, 4], [['flowers', R, 12], ['sun', Y, 6]]),
    level(4, '绿色小树', '黄砂与蓝砂接触可调成绿砂，连成三格后再收集。', 30, [3, 5, 5, 1], [['tree', G, 6], ['sun', Y, 6]]),
    level(5, '橙色小鱼', '先填海水，暂存的橙砂将在小鱼解锁时自动落下。', 32, [5, 5, 4, 0, 1], [['water', B, 9], ['fish', O, 9, 1]]),
    level(6, '紫色蝴蝶', '蓝与红可调成紫。四连、五连和拐角三连能制作特殊砂块。', 32, [5, 3, 5, 0, 0, 1.2], [['butterfly', P, 9], ['flowers', R, 9]]),
    level(7, '彩虹花园', '先完成天空与太阳，再为花园添上绿叶和花瓣。', 28, [4, 4, 4, 1.5, 1, 1], [['sky', B, 9], ['sun', Y, 6], ['ground', G, 9, 1], ['flowers', R, 9, 1], ['butterfly', P, 6, 2]]),
    level(8, '海边小屋', '先铺海水，再收集橙砂盖小屋。', 30, [4, 4, 5, 0.8, 1.6, 0.8], [['sky', B, 9], ['water', B, 12], ['sun', Y, 6], ['house', O, 9, 1]]),
    level(9, '森林小鹿', '可以用调色瓶补齐一条三连。小鹿最后上色。', 31, [4, 4, 4, 1.8, 1.7, 1], [['sky', B, 9], ['tree', G, 9, 1], ['ground', G, 9, 1], ['flowers', R, 6, 1], ['deer', O, 12, 2]]),
    level(10, '春日小猫', '天空与太阳、草地与花朵、小猫与蝴蝶，依次解锁。', 36, [4, 4, 4, 1.6, 1.6, 1.5],
        [['sky', B, 18], ['sun', Y, 9], ['ground', G, 15, 1], ['flowers', R, 9, 1], ['cat', O, 12, 2], ['butterfly', P, 6, 2]]),
];

export function validateLevel(config: Level): void {
    const reachable = new Set(config.weights.flatMap((weight, color) => weight > 0 ? [color] : []));
    if (config.infection) {
        for (const a of [...reachable]) for (const b of [...reachable]) {
            const color = mix(a, b);
            if (color !== undefined) reachable.add(color);
        }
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
