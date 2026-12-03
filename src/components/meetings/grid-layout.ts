export type GridTile = { x: number; y: number; width: number; height: number };
export type GridPlan = {
  tiles: GridTile[];
  rows: number;
  columns: number;
  rowSizes: number[];
};

/** Equal 16:9 tiles. pageCapacity keeps a partial page at the full page's scale. */
export function planMeetingGrid(
  count: number,
  width: number,
  height: number,
  gap = 12,
  pageCapacity = count,
): GridPlan {
  const total = Math.max(0, Math.floor(count));
  if (!total || width <= 0 || height <= 0)
    return { tiles: [], rows: 0, columns: 0, rowSizes: [] };
  const tileWidthCeiling =
    pageCapacity > total
      ? (planMeetingGrid(pageCapacity, width, height, gap).tiles[0]?.width ??
        Infinity)
      : Infinity;
  let best = { rows: 1, columns: total, tileWidth: 0, tileHeight: 0 };
  for (let rows = 1; rows <= total; rows++) {
    const columns = Math.ceil(total / rows);
    const tileWidth = Math.max(
      0,
      Math.min(
        tileWidthCeiling,
        (width - gap * (columns - 1)) / columns,
        (((height - gap * (rows - 1)) / rows) * 16) / 9,
      ),
    );
    if (tileWidth > best.tileWidth)
      best = { rows, columns, tileWidth, tileHeight: (tileWidth * 9) / 16 };
  }
  const rowSizes = Array.from(
    { length: best.rows },
    (_, row) =>
      Math.floor(total / best.rows) + (row < total % best.rows ? 1 : 0),
  );
  const blockHeight = best.rows * best.tileHeight + gap * (best.rows - 1);
  const tiles = rowSizes.flatMap((size, row) =>
    Array.from({ length: size }, (_, column) => ({
      x:
        (width - (size * best.tileWidth + gap * (size - 1))) / 2 +
        column * (best.tileWidth + gap),
      y: (height - blockHeight) / 2 + row * (best.tileHeight + gap),
      width: best.tileWidth,
      height: best.tileHeight,
    })),
  );
  return { tiles, rows: best.rows, columns: best.columns, rowSizes };
}

/** Bound decoding work and preserve readable labels as the actual stage shrinks. */
export function meetingGridCapacity(width: number, height: number) {
  const narrow = width < 600;
  const minimumWidth = narrow ? 150 : 240;
  const limit = narrow ? 4 : 12;
  for (let count = limit; count >= 1; count--) {
    const plan = planMeetingGrid(count, width, height);
    if (plan.tiles[0]?.width >= minimumWidth) return count;
  }
  return 1;
}

export function meetingPage(
  total: number,
  capacity: number,
  requestedPage: number,
) {
  const size = Math.max(1, Math.floor(capacity));
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.max(0, Math.min(pages - 1, Math.floor(requestedPage)));
  return {
    page,
    pages,
    start: page * size,
    end: Math.min(total, (page + 1) * size),
    capacity: size,
  };
}
