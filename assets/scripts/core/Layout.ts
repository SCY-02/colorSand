export interface Insets { top: number; right: number; bottom: number; left: number }
export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
export const DESIGN = { width: 750, height: 1460 } as const;
export const GAME_LAYOUT = {
    width: 690, boardY: 230, paintingWidth: 420, paintingHeight: 280, paintingY: -412,
    jarY: -182, jarPitch: 112,
} as const;

export function workshopLayout(height: number, daily = false, persistentTip = false, directFill = false) {
    const extra = Math.min(200, Math.max(0, height - DESIGN.height));
    // Keep the mold and its frame between the shelf and tools at every aspect ratio.
    const reserve = daily ? 78 : persistentTip ? 44 : 0;
    const top = directFill ? GAME_LAYOUT.boardY + extra / 2 - GAME_LAYOUT.width / 2 - 24 :
        GAME_LAYOUT.jarY + extra / 2 - 64;
    const bottom = -614 - extra / 2 + reserve;
    const paintingHeight = Math.min(416, (top-bottom-8) * GAME_LAYOUT.paintingHeight / (GAME_LAYOUT.paintingHeight+38));
    return {
        offset: extra / 2,
        paintingHeight,
        paintingWidth: paintingHeight * 1.5,
        paintingY: (top+bottom)/2,
        boardY: GAME_LAYOUT.boardY + extra / 2,
        jarY: GAME_LAYOUT.jarY + extra / 2,
    };
}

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
