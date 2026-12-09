/**
 * Pure geometry for the Titanic GameRunner demo (GameLevelTitanic.js):
 * where the tabs, dot plot, side panel and caption go, and where each
 * passenger dot sits in a grid or a decision-tree leaf.
 */

/** Demo steps, in the same order as the lesson below the demo; narrow canvases use shortLabel. */
export const STAGES = [
  { key: 'data', label: '1 Data', shortLabel: 'Data' },
  { key: 'clean', label: '2 Clean', shortLabel: 'Clean' },
  { key: 'train', label: '3 Train', shortLabel: 'Train' },
  { key: 'predict', label: '4 Predict', shortLabel: 'Predict' },
];

/** Narrower canvases stack the panel under the plot instead of beside it. */
export const WIDE_MIN_WIDTH = 720;

const PAD = 14;
const BODY_TOP = 58;
const CAPTION_HEIGHT = 46;

/**
 * Split the canvas into tabs, plot, panel and caption rectangles.
 * @returns {{wide:boolean, tabs:Object, plot:Object, panel:Object, caption:Object}}
 */
export function screenLayout(width, height) {
  const wide = width >= WIDE_MIN_WIDTH;
  const tabs = { x: PAD, y: 12, w: width - 2 * PAD, h: 34 };
  const caption = { x: PAD, y: height - CAPTION_HEIGHT - 8, w: width - 2 * PAD, h: CAPTION_HEIGHT };
  const bodyHeight = caption.y - BODY_TOP - 8;

  if (wide) {
    const plotWidth = Math.round((width - 3 * PAD) * 0.6);
    return {
      wide,
      tabs,
      caption,
      plot: { x: PAD, y: BODY_TOP, w: plotWidth, h: bodyHeight },
      panel: { x: 2 * PAD + plotWidth, y: BODY_TOP, w: width - 3 * PAD - plotWidth, h: bodyHeight },
    };
  }

  const plotHeight = Math.round((bodyHeight - PAD) * 0.42);
  return {
    wide,
    tabs,
    caption,
    plot: { x: PAD, y: BODY_TOP, w: width - 2 * PAD, h: plotHeight },
    panel: { x: PAD, y: BODY_TOP + plotHeight + PAD, w: width - 2 * PAD, h: bodyHeight - plotHeight - PAD },
  };
}

/** Largest square cell (px) that fits `count` cells in a w×h rectangle. */
export function fitCell(count, width, height) {
  if (count <= 0) return Math.max(1, Math.floor(Math.min(width, height)));
  let cell = Math.max(1, Math.floor(Math.sqrt((width * height) / count)));
  while (cell > 1) {
    const columns = Math.floor(width / cell);
    if (columns > 0 && Math.ceil(count / columns) * cell <= height) break;
    cell--;
  }
  return cell;
}

/**
 * Centres of `count` grid cells inside `rect`, left to right, filled from the
 * top, or from the bottom like a rising water level when `fromBottom` is set.
 * @returns {{cell:number, slots:Array<{x:number, y:number}>}}
 */
export function gridSlots(count, rect, { cell = fitCell(count, rect.w, rect.h), fromBottom = false } = {}) {
  const columns = Math.max(1, Math.floor(rect.w / cell));
  const offsetX = rect.x + (rect.w - Math.min(count, columns) * cell) / 2;
  const slots = [];
  for (let index = 0; index < count; index++) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const y = fromBottom ? rect.y + rect.h - (row + 0.5) * cell : rect.y + (row + 0.5) * cell;
    slots.push({ x: offsetX + (column + 0.5) * cell, y });
  }
  return { cell, slots };
}

/**
 * Positions for the two-question tree: a root, two sex nodes and six class
 * leaves (female 1-3, then male 1-3). Every leaf shares one cell size so the
 * leaves' dot areas compare honestly.
 * @param {Object} plot plot rectangle
 * @param {number[]} leafCounts passengers in each of the six leaves
 */
export function treeGeometry(plot, leafCounts) {
  const header = Math.max(60, Math.min(96, plot.h * 0.3));
  const rootY = plot.y + header * 0.12;
  const sexY = plot.y + header * 0.48;
  const leafLabelY = plot.y + header * 0.84;
  const leafTop = plot.y + header;
  const leafGap = 6;
  const groupGap = 18;
  const leafWidth = (plot.w - 4 * leafGap - groupGap) / 6;
  const leafHeight = Math.max(8, plot.y + plot.h - leafTop - 4);

  const leaves = leafCounts.map((count, index) => {
    const groupOffset = index >= 3 ? groupGap - leafGap : 0;
    const x = plot.x + index * (leafWidth + leafGap) + groupOffset;
    return { rect: { x, y: leafTop, w: leafWidth, h: leafHeight }, centerX: x + leafWidth / 2, labelY: leafLabelY, count };
  });
  const cell = Math.min(...leafCounts.map((count) => fitCell(count, leafWidth, leafHeight)));
  const groupCenter = (first) => (leaves[first].rect.x + leaves[first + 2].rect.x + leaves[first + 2].rect.w) / 2;

  return {
    root: { x: plot.x + plot.w / 2, y: rootY },
    sexNodes: [{ x: groupCenter(0), y: sexY }, { x: groupCenter(3), y: sexY }],
    leaves,
    cell,
  };
}
