import { describe, expect, it } from "vitest";
import {
  meetingGridCapacity,
  meetingPage,
  planMeetingGrid,
} from "./grid-layout";

describe("balanced meeting grid", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 10, 12, 16, 25, 50, 51])(
    "keeps %i tiles equal, centered, inside the stage and separate",
    (count) => {
      for (const [width, height] of [
        [1280, 650],
        [820, 500],
        [360, 460],
        [720, 280],
      ]) {
        const plan = planMeetingGrid(count, width, height);
        expect(plan.tiles).toHaveLength(count);
        expect(
          Math.max(...plan.rowSizes) - Math.min(...plan.rowSizes),
        ).toBeLessThanOrEqual(1);
        let offset = 0;
        for (const rowSize of plan.rowSizes) {
          const row = plan.tiles.slice(offset, offset + rowSize);
          expect(row[0].x).toBeCloseTo(
            width - row.at(-1)!.x - row.at(-1)!.width,
          );
          offset += rowSize;
        }
        for (const [index, tile] of plan.tiles.entries()) {
          expect(tile.width).toBeCloseTo(plan.tiles[0].width);
          expect(tile.height).toBeCloseTo(plan.tiles[0].height);
          expect(tile.width / tile.height).toBeCloseTo(16 / 9);
          expect(tile.x).toBeGreaterThanOrEqual(-0.001);
          expect(tile.y).toBeGreaterThanOrEqual(-0.001);
          expect(tile.x + tile.width).toBeLessThanOrEqual(width + 0.001);
          expect(tile.y + tile.height).toBeLessThanOrEqual(height + 0.001);
          for (const other of plan.tiles.slice(index + 1)) {
            expect(
              tile.x + tile.width <= other.x + 0.001 ||
                other.x + other.width <= tile.x + 0.001 ||
                tile.y + tile.height <= other.y + 0.001 ||
                other.y + other.height <= tile.y + 0.001,
            ).toBe(true);
          }
        }
      }
    },
  );

  it("uses readable capacities for actual stage dimensions", () => {
    expect(meetingGridCapacity(1280, 650)).toBe(12);
    expect(meetingGridCapacity(360, 460)).toBe(4);
    expect(meetingGridCapacity(700, 250)).toBeLessThan(
      meetingGridCapacity(1280, 650),
    );
    expect(planMeetingGrid(0, 0, 0).tiles).toEqual([]);
  });

  it.each([1, 2, 3, 5, 7, 11])(
    "keeps a partial page of %i at the full page's tile size",
    (remaining) => {
      const full = planMeetingGrid(12, 1280, 650);
      const partial = planMeetingGrid(remaining, 1280, 650, 12, 12);
      for (const tile of partial.tiles) {
        expect(tile.width).toBeCloseTo(full.tiles[0].width);
        expect(tile.height).toBeCloseTo(full.tiles[0].height);
      }
      const left = Math.min(...partial.tiles.map((tile) => tile.x));
      const right = Math.max(
        ...partial.tiles.map((tile) => tile.x + tile.width),
      );
      expect(left).toBeCloseTo(1280 - right);
      expect(partial.tiles[0].y).toBeCloseTo(
        650 - partial.tiles.at(-1)!.y - partial.tiles.at(-1)!.height,
      );
      if (remaining <= 5)
        expect(
          planMeetingGrid(remaining, 1280, 650).tiles[0].width,
        ).toBeGreaterThan(full.tiles[0].width);
    },
  );

  it.each([50, 51])(
    "pages all %i participants exactly once, including a possible Javis seat",
    (total) => {
      const identities = Array.from({ length: total }, (_, index) => index);
      const seen: number[] = [];
      for (let page = 0; page < meetingPage(total, 12, 0).pages; page++) {
        const range = meetingPage(total, 12, page);
        seen.push(...identities.slice(range.start, range.end));
        expect(Number.isInteger(range.page)).toBe(true);
        expect(range.end - range.start).toBeLessThanOrEqual(12);
      }
      expect(seen).toEqual(identities);
      expect(meetingPage(2, 12, 4)).toMatchObject({
        page: 0,
        pages: 1,
        start: 0,
        end: 2,
      });
    },
  );
});
