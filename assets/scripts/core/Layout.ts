export interface Insets { top: number; right: number; bottom: number; left: number }
export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
export const DESIGN = { width: 750, height: 1624 } as const;
export const GAME_LAYOUT = {
    width: 660, boardY: 287, paintingWidth: 615, paintingHeight: 410, paintingY: -378,
    jarY: -97, jarPitch: 108,
} as const;

export function fit(width: number, height: number, insets: Insets) {
    const w = Math.max(1, width - insets.left - insets.right);
    const h = Math.max(1, height - insets.top - insets.bottom);
    return { scale: Math.min(w / DESIGN.width, h / DESIGN.height),
        x: (insets.left - insets.right) / 2, y: (insets.bottom - insets.top) / 2 };
}

export function cellAt(x: number, y: number, side: number, columns: number, rows: number): number {
    const col = Math.floor(x / side + columns / 2);
    const row = Math.floor(rows / 2 - y / side);
    return col < 0 || col >= columns || row < 0 || row >= rows ? -1 : row * columns + col;
}

export function swipeNeighbor(at: number, dx: number, dy: number, side: number, columns: number, rows: number): number {
    if (at < 0 || Math.max(Math.abs(dx), Math.abs(dy)) < side * .28) return -1;
    const x = at % columns;
    const y = Math.floor(at / columns);
    const xy = Math.abs(dx) > Math.abs(dy) ? [x + Math.sign(dx), y] : [x, y - Math.sign(dy)];
    return xy[0] < 0 || xy[0] >= columns || xy[1] < 0 || xy[1] >= rows ? -1 : xy[1] * columns + xy[0];
}
