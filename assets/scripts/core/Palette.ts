export enum Sand {
    Red, Yellow, Blue, Green, Orange, Purple,
}

export const COLORS = [Sand.Red, Sand.Yellow, Sand.Blue, Sand.Green, Sand.Orange, Sand.Purple] as const;
export const NAMES = ['红', '黄', '蓝', '绿', '橙', '紫'];
export const HEX = ['#F06464', '#FFD34E', '#529FE9', '#65C685', '#FF984D', '#AC83DF'];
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
