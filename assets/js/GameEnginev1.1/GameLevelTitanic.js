import {
  CHANGEABLE_FEATURES, FEATURE_ORDER, PROFILE_CHOICES,
  bestImprovement, decodePassengers, dropReason, isCleanRow, matchesProfile,
  predictSurvival, survivalStats, treeLeaves,
} from './TitanicData.js';
import { STAGES, gridSlots, screenLayout, treeGeometry } from './TitanicDemoLayout.js';

/**
 * Titanic: from data to prediction.
 *
 * A visual introduction to the /ml/titanic lesson. 891 real passengers are drawn
 * as dots and walked through the notebook's steps: the raw DataFrame, dropna()
 * cleaning, a two-question decision tree, and a "Would you survive?" prediction.
 * The level draws on the GameEnv canvas from update(), so the runner's pause and
 * stop controls work as they do for any level; it creates no game objects.
 */
const COLORS = {
  seaTop: '#0a1a2f', seaBottom: '#123158', card: 'rgba(255, 255, 255, 0.06)', line: 'rgba(255, 255, 255, 0.16)',
  text: '#eef4ff', muted: '#a9bdd6', survived: '#3ddbc8', perished: '#ff7a6b', dropped: '#6b7c93', accent: '#ffd166',
};
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const FEATURE_LABELS = { sex: 'Sex', pclass: 'Class', ageGroup: 'Age', alone: 'Alone' };
const CHOICE_LABELS = {
  sex: { female: 'Female', male: 'Male' },
  pclass: { 1: '1st', 2: '2nd', 3: '3rd' },
  ageGroup: { child: 'Child', adult: 'Adult' },
  alone: { true: 'Yes', false: 'No' },
};
const CAPTIONS = [
  'Each dot is one row of titanic_data: one passenger. Teal survived, coral perished. Hover over a dot to read its row.',
  'Cleaning: dropna() removes the 179 rows missing an age or a port, and words become numbers so a model can do math with them.',
  'Training: a decision tree learns the questions that best separate survivors. Here it asks sex, then class. Each leaf\'s survival rate is its prediction.',
  'Predicting: describe a passenger. The model follows the same questions and reports how many passengers like them survived.',
];

const percent = (rate) => `${Math.round(rate * 100)}%`;
const ordinal = (pclass) => CHOICE_LABELS.pclass[pclass];

class GameLevelTitanic {
  static displayName = 'Titanic: from data to prediction';

  constructor(gameEnv) {
    this.gameEnv = gameEnv;
    this.classes = [];
    this.passengers = decodePassengers();
    this.clean = this.passengers.filter(isCleanRow);
    this.leaves = treeLeaves(this.clean);
    // The most common passenger: an adult man travelling alone in 3rd class.
    this.profile = { sex: 'male', pclass: 3, ageGroup: 'adult', alone: true };
    this.dots = this.passengers.map((p) => ({ p, x: 0, y: 0, tx: 0, ty: 0, r: 0, tr: 2, alpha: 0, ta: 1, delay: 0 }));
    this.stage = 0;
    this.frame = 0;
    this.buttons = [];
    this.pointer = null;
    this.shownRate = 0;
    this.size = { w: 0, h: 0 };
    this.updatePrediction();
  }

  initialize() {
    this.canvas = this.gameEnv.canvas;
    this.ctx = this.gameEnv.ctx;
    this.onPointerMove = (event) => { this.pointer = this.toCanvasPoint(event); };
    this.onPointerLeave = () => { this.pointer = null; };
    this.onPointerDown = (event) => {
      this.pointer = this.toCanvasPoint(event);
      const button = this.buttonAt(this.pointer);
      if (button) button.onClick();
    };
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    // Record the size now so the first update() keeps the staggered drop-in targets.
    this.size = { w: this.gameEnv.innerWidth, h: this.gameEnv.innerHeight };
    this.layout = screenLayout(this.size.w, this.size.h);
    this.setStage(0);
  }

  destroy() {
    if (!this.canvas) return;
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
  }

  // ---- state -------------------------------------------------------------

  setStage(stage) {
    const firstEntry = this.frame === 0;
    this.stage = stage;
    this.stageStartFrame = this.frame;
    this.placeDots({ stagger: true, dropIn: firstEntry });
  }

  setProfile(feature, value) {
    this.profile = { ...this.profile, [feature]: value };
    this.updatePrediction();
  }

  updatePrediction() {
    this.prediction = predictSurvival(this.clean, this.profile);
    this.matchedIds = new Set(this.prediction.matches.map((p) => p.id));
    this.fullMatchCount = this.clean.filter((p) => matchesProfile(p, this.profile, FEATURE_ORDER)).length;
    this.improvement = bestImprovement(this.clean, this.profile);
  }

  /** Give every dot a target position, size and opacity for the current stage. */
  placeDots({ stagger, dropIn = false }) {
    const { plot } = this.layout;
    const body = { x: plot.x + 6, y: plot.y + 26, w: plot.w - 12, h: plot.h - 30 };
    const strip = { x: body.x, y: body.y + body.h * 0.74, w: body.w, h: body.h * 0.26 };
    const target = (dot, slot, radius, alpha, order) => {
      Object.assign(dot, { tx: slot.x, ty: slot.y, tr: radius, ta: alpha });
      dot.delay = stagger ? this.frame + Math.floor(order / (dropIn ? 8 : 24)) : 0;
      if (dropIn) Object.assign(dot, { x: slot.x, y: plot.y - 10 - Math.random() * 60, r: radius });
    };

    if (this.stage === 0) {
      const { cell, slots } = gridSlots(this.dots.length, body);
      this.dots.forEach((dot, i) => target(dot, slots[i], cell * 0.38, 1, i));
      return;
    }
    const dropped = this.dots.filter((dot) => !isCleanRow(dot.p));
    if (this.stage === 1) {
      const kept = this.dots.filter((dot) => isCleanRow(dot.p));
      const keptArea = { ...body, h: body.h * 0.7 };
      const keptGrid = gridSlots(kept.length, keptArea);
      const droppedGrid = gridSlots(dropped.length, { ...strip, y: strip.y + 16, h: strip.h - 16 });
      const radius = Math.min(keptGrid.cell, droppedGrid.cell) * 0.38;
      kept.forEach((dot, i) => target(dot, keptGrid.slots[i], radius, 1, i));
      dropped.forEach((dot, i) => target(dot, droppedGrid.slots[i], radius, 0.45, i));
      return;
    }
    // Inset below the title row so the root node and leaf outlines stay inside the card.
    const treeArea = { x: plot.x + 10, y: plot.y + 30, w: plot.w - 20, h: plot.h - 34 };
    this.tree = treeGeometry(treeArea, this.leaves.map((leaf) => leaf.passengers.length));
    const byId = new Map(this.dots.map((dot) => [dot.p.id, dot]));
    this.leaves.forEach((leaf, leafIndex) => {
      // Survivors first, so each leaf fills from the bottom like a water level.
      const ordered = [...leaf.passengers].sort((a, b) => Number(b.survived) - Number(a.survived));
      const { slots } = gridSlots(ordered.length, this.tree.leaves[leafIndex].rect, { cell: this.tree.cell, fromBottom: true });
      ordered.forEach((p, i) => target(byId.get(p.id), slots[i], this.tree.cell * 0.4, 1, i));
    });
    dropped.forEach((dot) => Object.assign(dot, { ta: 0, delay: 0 }));
  }

  // ---- frame loop ----------------------------------------------------------

  update() {
    this.syncCanvasResolution();
    const { innerWidth: w, innerHeight: h } = this.gameEnv;
    if (w !== this.size.w || h !== this.size.h) {
      this.size = { w, h };
      this.layout = screenLayout(w, h);
      this.placeDots({ stagger: false });
    }
    this.frame++;
    for (const dot of this.dots) {
      if (this.frame < dot.delay) continue;
      dot.x += (dot.tx - dot.x) * 0.16;
      dot.y += (dot.ty - dot.y) * 0.16;
      dot.r += (dot.tr - dot.r) * 0.2;
      dot.alpha += (dot.ta - dot.alpha) * 0.12;
    }
    this.shownRate += (this.prediction.rate - this.shownRate) * 0.12;
    this.draw();
  }

  /** Draw at the screen's pixel density; GameEnv sizes the canvas in CSS pixels. */
  syncCanvasResolution() {
    const { canvas, innerWidth: w, innerHeight: h } = this.gameEnv;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(w * ratio);
    const height = Math.round(h * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  // ---- input ---------------------------------------------------------------

  toCanvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    const scale = rect.width ? this.gameEnv.innerWidth / rect.width : 1;
    return { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale };
  }

  buttonAt(point) {
    if (!point) return null;
    return this.buttons.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) || null;
  }

  dotAt(point) {
    if (!point) return null;
    let best = null;
    let bestDistance = Infinity;
    for (const dot of this.dots) {
      if (dot.alpha < 0.3) continue;
      const distance = Math.hypot(dot.x - point.x, dot.y - point.y);
      if (distance < Math.max(dot.r + 2, 5) && distance < bestDistance) {
        best = dot;
        bestDistance = distance;
      }
    }
    return best;
  }

  // ---- drawing -------------------------------------------------------------

  draw() {
    const { ctx } = this;
    const { w, h } = this.size;
    this.buttons = [];
    const sea = ctx.createLinearGradient(0, 0, 0, h);
    sea.addColorStop(0, COLORS.seaTop);
    sea.addColorStop(1, COLORS.seaBottom);
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, w, h);

    this.drawTabs();
    this.drawPlot();
    this.drawPanel();
    this.drawCaption();
    this.drawTooltip();
    this.canvas.style.cursor = this.buttonAt(this.pointer) ? 'pointer' : 'default';
  }

  drawTabs() {
    const { tabs } = this.layout;
    const { wide } = this.layout;
    const nextWidth = wide ? 112 : 70;
    const tabWidth = Math.min(120, (tabs.w - nextWidth - 8) / STAGES.length - 6);
    STAGES.forEach((stage, i) => {
      const rect = { x: tabs.x + i * (tabWidth + 6), y: tabs.y, w: tabWidth, h: tabs.h };
      this.button(rect, wide ? stage.label : stage.shortLabel, () => this.setStage(i), { active: i === this.stage });
    });
    const last = this.stage === STAGES.length - 1;
    this.button({ x: tabs.x + tabs.w - nextWidth, y: tabs.y, w: nextWidth, h: tabs.h },
      last ? 'Restart' : 'Next ▶', () => this.setStage(last ? 0 : this.stage + 1), { accent: true });
  }

  drawPlot() {
    const { ctx } = this;
    const { plot } = this.layout;
    this.card(plot);
    const titles = ['titanic_data · 891 rows', 'td after cleaning · 712 rows', 'Decision tree', 'Decision tree · your leaf'];
    this.text(titles[this.stage], plot.x + 12, plot.y + 17, { size: 13, weight: 600 });
    this.legend(plot.x + plot.w - 12, plot.y + 17);

    if (this.stage === 1) {
      const stripY = plot.y + 26 + (plot.h - 30) * 0.74;
      ctx.strokeStyle = COLORS.line;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(plot.x + 10, stripY);
      ctx.lineTo(plot.x + plot.w - 10, stripY);
      ctx.stroke();
      ctx.setLineDash([]);
      this.text('dropped by dropna(): 179 rows', plot.x + 12, stripY + 12, { size: 11, color: COLORS.muted });
    }
    if (this.stage >= 2) this.drawTree();
    this.drawDots();
  }

  drawTree() {
    const { ctx, tree } = this;
    const reveal = Math.min(1, (this.frame - this.stageStartFrame) / 30);
    const all = survivalStats(this.clean);
    const sexStats = PROFILE_CHOICES.sex.map((sex) => survivalStats(this.clean.filter((p) => p.sex === sex)));
    ctx.save();
    ctx.globalAlpha = reveal;
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 1.5;
    tree.sexNodes.forEach((node, side) => {
      this.edge(tree.root, node);
      tree.leaves.slice(side * 3, side * 3 + 3).forEach((leaf) => this.edge(node, { x: leaf.centerX, y: leaf.labelY - 8 }));
    });
    this.node(tree.root, `All ${all.count} · ${percent(all.rate)} · sex?`);
    tree.sexNodes.forEach((node, side) => {
      const sex = PROFILE_CHOICES.sex[side];
      this.node(node, `${CHOICE_LABELS.sex[sex]} ${percent(sexStats[side].rate)} · class?`);
    });
    tree.leaves.forEach((leaf, i) => {
      const { sex, pclass, passengers } = this.leaves[i];
      const inPath = this.stage === 3 && sex === this.profile.sex && pclass === this.profile.pclass;
      const style = { size: 11, align: 'center', weight: 600, color: inPath ? COLORS.accent : COLORS.text };
      const rate = percent(survivalStats(passengers).rate);
      if (leaf.rect.w >= 64) {
        this.text(`${ordinal(pclass)} ${rate}`, leaf.centerX, leaf.labelY, style);
      } else {
        // Thin leaves (phones) stack class over rate so neighbouring labels don't run together.
        this.text(ordinal(pclass), leaf.centerX, leaf.labelY - 6, { ...style, size: 10 });
        this.text(rate, leaf.centerX, leaf.labelY + 5, { ...style, size: 10 });
      }
      if (inPath) {
        ctx.strokeStyle = COLORS.accent;
        ctx.lineWidth = 2;
        this.roundRect(leaf.rect.x - 2, leaf.rect.y - 2, leaf.rect.w + 4, leaf.rect.h + 4, 6);
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  drawDots() {
    const { ctx } = this;
    const predicting = this.stage === 3;
    for (const dot of this.dots) {
      const dim = predicting && !this.matchedIds.has(dot.p.id) ? 0.16 : 1;
      const alpha = dot.alpha * dim;
      if (alpha < 0.02 || dot.r < 0.3) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = this.stage >= 1 && !isCleanRow(dot.p) ? COLORS.dropped : (dot.p.survived ? COLORS.survived : COLORS.perished);
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawPanel() {
    const { panel } = this.layout;
    this.card(panel);
    const left = panel.x + 14;
    const width = panel.w - 28;
    let y = panel.y + 22;
    const line = (text, options = {}) => {
      for (const row of this.wrap(text, width, options.size || 13)) {
        this.text(row, left, y, options);
        y += (options.size || 13) + 6;
      }
    };

    if (this.stage === 0) {
      const all = survivalStats(this.passengers);
      line('The DataFrame', { size: 15, weight: 700 });
      line(`${all.count} passengers · 15 columns`, { color: COLORS.muted });
      line(`${all.survived} survived (${percent(all.rate)})`, { color: COLORS.survived, weight: 600 });
      line(`${all.count - all.survived} perished`, { color: COLORS.perished, weight: 600 });
      y += 6;
      const hovered = this.dotAt(this.pointer);
      if (!hovered) {
        line('Hover over a dot to read its row.', { color: COLORS.muted });
        return;
      }
      const p = hovered.p;
      line(`Row ${p.id}`, { weight: 700, color: COLORS.accent });
      [['survived', Number(p.survived)], ['pclass', p.pclass], ['sex', p.sex], ['age', p.age ?? 'NaN'], ['alone', p.alone ? 'True' : 'False']]
        .forEach(([key, value]) => line(`${key.padEnd(9, ' ')} ${value}`, { font: 'monospace' }));
      return;
    }

    if (this.stage === 1) {
      line('Cleaning the data', { size: 15, weight: 700 });
      const steps = [
        'drop 6 unused columns (15 → 9)',
        'dropna(): −179 rows missing age or port',
        'sex: male → 1, female → 0',
        'alone: True → 1, False → 0',
        'embarked → one-hot columns C, Q, S',
      ];
      const shown = Math.floor((this.frame - this.stageStartFrame) / 18);
      steps.slice(0, shown).forEach((step) => line(`✓ ${step}`));
      if (shown > steps.length) {
        y += 6;
        line('712 rows ready to train', { color: COLORS.accent, weight: 700 });
      }
      return;
    }

    if (this.stage === 2) {
      line('Training a decision tree', { size: 15, weight: 700 });
      line('Question 1: sex? It separates survivors best.');
      line('Question 2: class?');
      line('Each leaf predicts its own survival rate: its teal share.', { color: COLORS.muted });
      y += 4;
      line('In the notebook, train_test_split hides 30% of rows so we can test the model on passengers it never saw.', { color: COLORS.muted, size: 12 });
      return;
    }

    this.drawPredictionPanel(panel, left, width);
  }

  drawPredictionPanel(panel, left, width) {
    let y = panel.y + 22;
    this.text('Would you survive?', left, y, { size: 15, weight: 700 });
    y += 14;
    const rowHeight = Math.max(26, Math.min(36, panel.h * 0.09));
    const labelWidth = 52;
    for (const feature of FEATURE_ORDER) {
      const choices = PROFILE_CHOICES[feature];
      const choiceWidth = (width - labelWidth - (choices.length - 1) * 4) / choices.length;
      this.text(FEATURE_LABELS[feature], left, y + rowHeight / 2 + 4, { size: 12, color: COLORS.muted });
      choices.forEach((value, i) => {
        const rect = { x: left + labelWidth + i * (choiceWidth + 4), y: y + 3, w: choiceWidth, h: rowHeight - 6 };
        this.button(rect, CHOICE_LABELS[feature][value], () => this.setProfile(feature, value), { active: this.profile[feature] === value, size: 12 });
      });
      y += rowHeight;
    }

    y += 10;
    const { prediction, improvement } = this;
    this.text(percent(this.shownRate), left, y + 22, { size: 30, weight: 800, color: COLORS.accent });
    this.text('chance of survival', left + 78, y + 20, { size: 12, color: COLORS.muted });
    y += 32;
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    this.roundRect(left, y, width, 8, 4);
    this.ctx.fill();
    this.ctx.fillStyle = COLORS.survived;
    this.roundRect(left, y, Math.max(4, width * this.shownRate), 8, 4);
    this.ctx.fill();
    y += 24;

    const note = (text, color = COLORS.text) => {
      for (const row of this.wrap(text, width, 12)) {
        this.text(row, left, y, { size: 12, color });
        y += 17;
      }
    };
    note(`${prediction.count} passengers like you, ${prediction.survived} survived.`);
    if (prediction.droppedFeatures.length) {
      const ignored = prediction.droppedFeatures.map((f) => FEATURE_LABELS[f].toLowerCase()).join(' and ');
      note(`Only ${this.fullMatchCount} matched everything, so this ignores ${ignored}.`, COLORS.muted);
    }
    if (improvement) {
      const change = improvement.feature === 'pclass' ? `travel ${ordinal(improvement.value)} class` : (improvement.value ? 'travel alone' : 'travel with family');
      note(`Improve your chances: ${change} → ${percent(improvement.prediction.rate)}`, COLORS.survived);
    } else {
      note(`No change of ${CHANGEABLE_FEATURES.map((f) => FEATURE_LABELS[f].toLowerCase()).join(' or ')} helps you.`, COLORS.muted);
    }
  }

  drawCaption() {
    const { caption } = this.layout;
    const rows = this.wrap(CAPTIONS[this.stage], caption.w, 13).slice(0, 3);
    rows.forEach((row, i) => this.text(row, caption.x, caption.y + 14 + i * 17, { size: 13, color: COLORS.muted }));
  }

  drawTooltip() {
    if (this.stage === 0 || !this.pointer || this.buttonAt(this.pointer)) return;
    const dot = this.dotAt(this.pointer);
    if (!dot) return;
    const p = dot.p;
    const reason = dropReason(p);
    const label = `Row ${p.id}: ${p.sex}, ${ordinal(p.pclass)} class, age ${p.age ?? '?'}${reason ? ` (dropped: ${reason})` : ''}, ${p.survived ? 'survived' : 'perished'}`;
    const { ctx } = this;
    ctx.font = `12px ${FONT}`;
    const width = ctx.measureText(label).width + 16;
    const x = Math.min(this.pointer.x + 12, this.size.w - width - 4);
    const y = Math.max(4, this.pointer.y - 30);
    ctx.fillStyle = 'rgba(5, 12, 24, 0.92)';
    this.roundRect(x, y, width, 22, 6);
    ctx.fill();
    this.text(label, x + 8, y + 15, { size: 12 });
  }

  // ---- drawing helpers -----------------------------------------------------

  button(rect, label, onClick, { active = false, accent = false, size = 13 } = {}) {
    const { ctx } = this;
    const point = this.pointer;
    const hovered = point && point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
    ctx.fillStyle = active || accent ? COLORS.accent : hovered ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.07)';
    this.roundRect(rect.x, rect.y, rect.w, rect.h, rect.h / 2);
    ctx.fill();
    this.text(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + size * 0.35, {
      size, weight: 600, align: 'center', color: active || accent ? COLORS.seaTop : COLORS.text,
    });
    this.buttons.push({ ...rect, label, onClick });
  }

  card(rect) {
    this.ctx.fillStyle = COLORS.card;
    this.roundRect(rect.x, rect.y, rect.w, rect.h, 12);
    this.ctx.fill();
  }

  node(point, label) {
    const { ctx } = this;
    ctx.font = `600 11px ${FONT}`;
    const width = ctx.measureText(label).width + 16;
    ctx.fillStyle = '#1d3d66';
    this.roundRect(point.x - width / 2, point.y - 10, width, 20, 10);
    ctx.fill();
    this.text(label, point.x, point.y + 4, { size: 11, weight: 600, align: 'center' });
  }

  edge(from, to) {
    this.ctx.beginPath();
    this.ctx.moveTo(from.x, from.y + 10);
    this.ctx.lineTo(to.x, to.y - 10);
    this.ctx.stroke();
  }

  legend(right, y) {
    const items = [['survived', COLORS.survived], ['perished', COLORS.perished]];
    if (this.stage === 1) items.push(['dropped', COLORS.dropped]);
    let x = right;
    for (const [label, color] of items.reverse()) {
      this.ctx.font = `11px ${FONT}`;
      x -= this.ctx.measureText(label).width;
      this.text(label, x, y, { size: 11, color: COLORS.muted });
      this.ctx.fillStyle = color;
      this.ctx.beginPath();
      this.ctx.arc(x - 8, y - 4, 4, 0, Math.PI * 2);
      this.ctx.fill();
      x -= 22;
    }
  }

  text(value, x, y, { size = 13, weight = 400, color = COLORS.text, align = 'left', font = FONT } = {}) {
    this.ctx.font = `${weight} ${size}px ${font}`;
    this.ctx.fillStyle = color;
    this.ctx.textAlign = align;
    this.ctx.fillText(String(value), x, y);
    this.ctx.textAlign = 'left';
  }

  wrap(text, maxWidth, size) {
    this.ctx.font = `${size}px ${FONT}`;
    const rows = [];
    let row = '';
    for (const word of text.split(' ')) {
      const candidate = row ? `${row} ${word}` : word;
      if (row && this.ctx.measureText(candidate).width > maxWidth) {
        rows.push(row);
        row = word;
      } else {
        row = candidate;
      }
    }
    if (row) rows.push(row);
    return rows;
  }

  roundRect(x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    this.ctx.beginPath();
    this.ctx.moveTo(x + radius, y);
    this.ctx.arcTo(x + w, y, x + w, y + h, radius);
    this.ctx.arcTo(x + w, y + h, x, y + h, radius);
    this.ctx.arcTo(x, y + h, x, y, radius);
    this.ctx.arcTo(x, y, x + w, y, radius);
    this.ctx.closePath();
  }
}

export default GameLevelTitanic;
