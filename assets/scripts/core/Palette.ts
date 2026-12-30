export enum Sand {
    Red, Yellow, Blue, Green, Orange, Purple,
}

export const COLORS = [Sand.Red, Sand.Yellow, Sand.Blue, Sand.Green, Sand.Orange, Sand.Purple] as const;
export const NAMES = ['红', '黄', '蓝', '绿', '橙', '紫'];
export const HEX = ['#FF707B', '#FFDA57', '#5AB7F4', '#79D59B', '#FF924F', '#BC92F3'];
// Bottle pigments are display colours only. They never spawn on the board.
export const RECIPES = {
    cyan: { first: Sand.Blue, second: Sand.Green, name: '青', hex: '#22C2C2', particle: 6 },
    lime: { first: Sand.Yellow, second: Sand.Green, name: '嫩绿', hex: '#A8D94B', particle: 7 },
} as const;
export type Recipe = keyof typeof RECIPES;
export const INFECT_PRIORITY: readonly Sand[] = COLORS;
export const MIX_TABLE: readonly (readonly [Sand, Sand, Sand])[] = [
    [Sand.Red, Sand.Yellow, Sand.Orange],
    [Sand.Red, Sand.Blue, Sand.Purple],
    [Sand.Yellow, Sand.Blue, Sand.Green],
];

export function mix(a: Sand, b: Sand): Sand | undefined {
    if (a === b) return a;
    return MIX_TABLE.find(([x, y]) => (x === a && y === b) || (x === b && y === a))?.[2];
}

export const quantities = () => [0, 0, 0, 0, 0, 0];
