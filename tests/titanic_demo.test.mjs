// Titanic GameRunner demo at the top of /ml/titanic: its numbers must match the
// notebook's pandas results, and the level must run through every step.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodePassengers, isCleanRow, dropReason, survivalStats, treeLeaves,
  predictSurvival, bestImprovement, MIN_MATCHES,
} from '../assets/js/GameEnginev1.1/TitanicData.js';
import { fitCell, gridSlots, screenLayout, treeGeometry } from '../assets/js/GameEnginev1.1/TitanicDemoLayout.js';
import GameLevelTitanic from '../assets/js/GameEnginev1.1/GameLevelTitanic.js';

const passengers = decodePassengers();
const clean = passengers.filter(isCleanRow);

test('decoded rows match seaborn titanic and the notebook dropna()', () => {
  assert.equal(passengers.length, 891);
  assert.equal(survivalStats(passengers).survived, 342);
  assert.equal(passengers.filter((p) => dropReason(p) === 'missing age').length, 177);
  assert.equal(clean.length, 712);
  assert.equal(survivalStats(clean).survived, 288);
});

test('tree leaves split clean rows by sex, then class', () => {
  const leaves = treeLeaves(clean);
  assert.deepEqual(leaves.map((l) => l.passengers.length), [83, 74, 102, 101, 99, 253]);
  assert.equal(Math.round(survivalStats(leaves[0].passengers).rate * 100), 96);
});

test('prediction drops minor features when too few passengers match', () => {
  const girl = predictSurvival(clean, { sex: 'female', pclass: 1, ageGroup: 'child', alone: false });
  assert.deepEqual(girl.droppedFeatures, ['ageGroup', 'alone']);
  assert.ok(girl.count >= MIN_MATCHES);
  const man = predictSurvival(clean, { sex: 'male', pclass: 3, ageGroup: 'adult', alone: true });
  assert.deepEqual(man.droppedFeatures, []);
  assert.equal(man.count, 186);
});

test('improvement only suggests changes a traveller can make, and only when they help', () => {
  const tip = bestImprovement(clean, { sex: 'male', pclass: 3, ageGroup: 'adult', alone: true });
  assert.equal(tip.feature, 'pclass');
  assert.equal(tip.value, 1);
  assert.equal(bestImprovement(clean, { sex: 'female', pclass: 1, ageGroup: 'adult', alone: false }), null);
});

test('grid cells fit inside their rectangle', () => {
  const rect = { x: 10, y: 20, w: 300, h: 200 };
  const cell = fitCell(891, rect.w, rect.h);
  const { slots } = gridSlots(891, rect, { cell });
  for (const slot of slots) {
    assert.ok(slot.x >= rect.x && slot.x <= rect.x + rect.w && slot.y >= rect.y && slot.y <= rect.y + rect.h);
  }
});

test('layout stacks the panel under the plot on narrow canvases', () => {
  assert.equal(screenLayout(1000, 560).wide, true);
  const narrow = screenLayout(380, 560);
  assert.equal(narrow.wide, false);
  assert.ok(narrow.panel.y > narrow.plot.y + narrow.plot.h);
  const tree = treeGeometry(narrow.plot, [83, 74, 102, 101, 99, 253]);
  assert.equal(tree.leaves.length, 6);
  assert.ok(tree.cell >= 1);
});

/** A canvas whose 2D context accepts every drawing call. */
function fakeCanvas(width) {
  const listeners = {};
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'measureText') return (text) => ({ width: String(text).length * 7 });
      if (key === 'createLinearGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  const canvas = {
    width: 0, height: 0, style: {}, listeners,
    addEventListener(type, handler) { listeners[type] = handler; },
    removeEventListener(type, handler) { if (listeners[type] === handler) delete listeners[type]; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width }),
  };
  return { canvas, ctx };
}

function runLevel(width, height) {
  globalThis.window = { devicePixelRatio: 2 };
  const { canvas, ctx } = fakeCanvas(width);
  const level = new GameLevelTitanic({ canvas, ctx, innerWidth: width, innerHeight: height });
  level.initialize();
  const frames = (count) => { for (let i = 0; i < count; i++) level.update(); };
  const click = (label) => {
    const button = level.buttons.find((b) => b.label === label);
    assert.ok(button, `button "${label}" is drawn`);
    canvas.listeners.pointerdown({ clientX: button.x + button.w / 2, clientY: button.y + button.h / 2 });
    frames(90);
  };
  return { level, canvas, frames, click };
}

for (const [name, width] of [['wide', 960], ['narrow', 380]]) {
  test(`level steps through every stage on a ${name} canvas`, () => {
    const { level, canvas, frames, click } = runLevel(width, 560);
    frames(120);
    assert.equal(canvas.width, width * 2, 'canvas draws at the device pixel ratio');
    click('Next ▶');
    assert.equal(level.stage, 1);
    click(width >= 720 ? '3 Train' : 'Train');
    assert.equal(level.stage, 2);
    click('Next ▶');
    assert.equal(level.stage, 3);

    click('1st');
    assert.equal(level.profile.pclass, 1);
    assert.equal(level.prediction.count, 54);
    click('Restart');
    assert.equal(level.stage, 0);

    level.destroy();
    assert.deepEqual(Object.keys(canvas.listeners), []);
  });
}
