/**
 * Unit tests for the WorkflowBuilder reducer and helper functions.
 * No DOM or React rendering required — pure function tests.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { reducer, createInitialState } from './useWorkflowStore';
import type { WorkflowState } from './types';
import {
  CATEGORIES,
  LAYOUT_OFFSET_X,
  LAYOUT_Y,
  BLOCK_WIDTH,
  BLOCK_GAP,
  getCategoryForStep,
  serializeForDirtyCheck,
} from './types';

// First valid category / step in each group for test convenience
const CAT_TRAINING    = 'training';
const STEP_TRAINING   = 'training';
const CAT_INFERENCE   = 'inference';
const STEP_INFERENCE  = 'inference';
const CAT_PREPROCESS  = 'data-preprocessing';
const STEP_PREPROCESS = 'preprocess';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function addStep(state: WorkflowState, categoryId: string, stepId: string) {
  return reducer(state, { type: 'TOGGLE_STEP', categoryId, stepId });
}

function removeStep(state: WorkflowState, categoryId: string, stepId: string) {
  return reducer(state, { type: 'TOGGLE_STEP', categoryId, stepId });
}

// ─────────────────────────────────────────────────────────────────────────────
// createInitialState
// ─────────────────────────────────────────────────────────────────────────────

describe('createInitialState', () => {
  it('starts with no blocks', () => {
    expect(createInitialState().blocks).toHaveLength(0);
  });

  it('starts with no connections', () => {
    expect(createInitialState().connections).toHaveLength(0);
  });

  it('is not dirty', () => {
    const state = createInitialState();
    expect(serializeForDirtyCheck(state) === state.cleanSnapshot).toBe(true);
  });

  it('has a checkedSteps entry for every category', () => {
    const { checkedSteps } = createInitialState();
    CATEGORIES.forEach((c) => {
      expect(checkedSteps[c.id]).toBeDefined();
      expect(checkedSteps[c.id].size).toBe(0);
    });
  });

  it('history starts with one empty snapshot', () => {
    const state = createInitialState();
    expect(state.history).toHaveLength(1);
    expect(state.historyIndex).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SET_META
// ─────────────────────────────────────────────────────────────────────────────

describe('SET_META', () => {
  it('updates the workflow name', () => {
    const s = reducer(createInitialState(), { type: 'SET_META', name: 'My Pipeline' });
    expect(s.meta.name).toBe('My Pipeline');
  });

  it('updates the description independently', () => {
    const s = reducer(createInitialState(), { type: 'SET_META', description: 'A description' });
    expect(s.meta.description).toBe('A description');
  });

  it('leaves the other field unchanged when only one is provided', () => {
    let s = reducer(createInitialState(), { type: 'SET_META', name: 'Keep Me' });
    s = reducer(s, { type: 'SET_META', description: 'New Desc' });
    expect(s.meta.name).toBe('Keep Me');
    expect(s.meta.description).toBe('New Desc');
  });

  it('marks the state as dirty', () => {
    const s = reducer(createInitialState(), { type: 'SET_META', name: 'X' });
    expect(serializeForDirtyCheck(s) !== s.cleanSnapshot).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// MARK_CLEAN
// ─────────────────────────────────────────────────────────────────────────────

describe('MARK_CLEAN', () => {
  it('clears isDirty', () => {
    let s = reducer(createInitialState(), { type: 'SET_META', name: 'Dirty' });
    expect(serializeForDirtyCheck(s) !== s.cleanSnapshot).toBe(true);
    s = reducer(s, { type: 'MARK_CLEAN' });
    expect(serializeForDirtyCheck(s) === s.cleanSnapshot).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// TOGGLE_STEP — adding
// ─────────────────────────────────────────────────────────────────────────────

describe('TOGGLE_STEP — adding', () => {
  it('creates a block for the first step in a category', () => {
    const s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    expect(s.blocks).toHaveLength(1);
    expect(s.blocks[0].categoryId).toBe(CAT_TRAINING);
  });

  it('block contains the added step', () => {
    const s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    expect(s.blocks[0].steps).toHaveLength(1);
    expect(s.blocks[0].steps[0].stepId).toBe(STEP_TRAINING);
  });

  it('adds a second step to the same block (not a new block)', () => {
    let s = addStep(createInitialState(), CAT_PREPROCESS, STEP_PREPROCESS);
    s = addStep(s, CAT_PREPROCESS, 'imgcrop');
    expect(s.blocks).toHaveLength(1);
    expect(s.blocks[0].steps).toHaveLength(2);
  });

  it('marks the state as dirty', () => {
    const s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    expect(serializeForDirtyCheck(s) !== s.cleanSnapshot).toBe(true);
  });

  it('updates checkedSteps for the category', () => {
    const s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    expect(s.checkedSteps[CAT_TRAINING].has(STEP_TRAINING)).toBe(true);
  });

  it('pushes to undo history', () => {
    const s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    expect(s.historyIndex).toBe(1);
    expect(s.history).toHaveLength(2);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// TOGGLE_STEP — removing
// ─────────────────────────────────────────────────────────────────────────────

describe('TOGGLE_STEP — removing', () => {
  it('removes the entire block when last step is unchecked', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    s = removeStep(s, CAT_TRAINING, STEP_TRAINING);
    expect(s.blocks).toHaveLength(0);
  });

  it('removes only the step when the block has multiple steps', () => {
    let s = addStep(createInitialState(), CAT_PREPROCESS, STEP_PREPROCESS);
    s = addStep(s, CAT_PREPROCESS, 'imgcrop');
    s = removeStep(s, CAT_PREPROCESS, 'imgcrop');
    expect(s.blocks).toHaveLength(1);
    expect(s.blocks[0].steps).toHaveLength(1);
    expect(s.blocks[0].steps[0].stepId).toBe(STEP_PREPROCESS);
  });

  it('clears checkedSteps entry for the removed step', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    s = removeStep(s, CAT_TRAINING, STEP_TRAINING);
    expect(s.checkedSteps[CAT_TRAINING].has(STEP_TRAINING)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// recomputeBlockPositions (tested via TOGGLE_STEP behaviour)
// ─────────────────────────────────────────────────────────────────────────────

describe('recomputeBlockPositions', () => {
  it('places the first block at LAYOUT_OFFSET_X, LAYOUT_Y', () => {
    const s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    expect(s.blocks[0].position).toEqual({ x: LAYOUT_OFFSET_X, y: LAYOUT_Y });
  });

  it('orders blocks by CATEGORIES array index regardless of insertion order', () => {
    // Add inference first, then preprocessing (which comes first in CATEGORIES)
    let s = addStep(createInitialState(), CAT_INFERENCE, STEP_INFERENCE);
    s = addStep(s, CAT_PREPROCESS, STEP_PREPROCESS);

    const catOrder = CATEGORIES.map((c) => c.id);
    const preIdx = catOrder.indexOf(CAT_PREPROCESS);
    const infIdx = catOrder.indexOf(CAT_INFERENCE);
    expect(preIdx).toBeLessThan(infIdx); // sanity check on CATEGORIES array

    expect(s.blocks[0].categoryId).toBe(CAT_PREPROCESS);
    expect(s.blocks[1].categoryId).toBe(CAT_INFERENCE);
  });

  it('positions second block offset by BLOCK_WIDTH + BLOCK_GAP', () => {
    let s = addStep(createInitialState(), CAT_PREPROCESS, STEP_PREPROCESS);
    s = addStep(s, CAT_TRAINING, STEP_TRAINING);

    const secondBlock = s.blocks.find((b) => b.categoryId === CAT_TRAINING)!;
    expect(secondBlock.position.x).toBe(LAYOUT_OFFSET_X + BLOCK_WIDTH + BLOCK_GAP);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// REORDER_STEP
// ─────────────────────────────────────────────────────────────────────────────

describe('REORDER_STEP', () => {
  it('moves a step from one position to another', () => {
    let s = addStep(createInitialState(), CAT_PREPROCESS, STEP_PREPROCESS);
    s = addStep(s, CAT_PREPROCESS, 'imgcrop');
    const blockId = s.blocks[0].id;

    s = reducer(s, { type: 'REORDER_STEP', blockId, oldIndex: 0, newIndex: 1 });
    expect(s.blocks[0].steps[0].stepId).toBe('imgcrop');
    expect(s.blocks[0].steps[1].stepId).toBe(STEP_PREPROCESS);
  });

  it('reassigns sequential order values', () => {
    let s = addStep(createInitialState(), CAT_PREPROCESS, STEP_PREPROCESS);
    s = addStep(s, CAT_PREPROCESS, 'imgcrop');
    const blockId = s.blocks[0].id;

    s = reducer(s, { type: 'REORDER_STEP', blockId, oldIndex: 0, newIndex: 1 });
    expect(s.blocks[0].steps[0].order).toBe(0);
    expect(s.blocks[0].steps[1].order).toBe(1);
  });

  it('pushes to undo history', () => {
    let s = addStep(createInitialState(), CAT_PREPROCESS, STEP_PREPROCESS);
    s = addStep(s, CAT_PREPROCESS, 'imgcrop');
    const prevIndex = s.historyIndex;
    const blockId = s.blocks[0].id;

    s = reducer(s, { type: 'REORDER_STEP', blockId, oldIndex: 0, newIndex: 1 });
    expect(s.historyIndex).toBe(prevIndex + 1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE_BLOCK
// ─────────────────────────────────────────────────────────────────────────────

describe('DELETE_BLOCK', () => {
  it('removes the target block', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    const blockId = s.blocks[0].id;
    s = reducer(s, { type: 'DELETE_BLOCK', blockId });
    expect(s.blocks).toHaveLength(0);
  });

  it('clears all checkedSteps for that category', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    const blockId = s.blocks[0].id;
    s = reducer(s, { type: 'DELETE_BLOCK', blockId });
    expect(s.checkedSteps[CAT_TRAINING].size).toBe(0);
  });

  it('recomputes positions for remaining blocks', () => {
    let s = addStep(createInitialState(), CAT_PREPROCESS, STEP_PREPROCESS);
    s = addStep(s, CAT_TRAINING, STEP_TRAINING);
    s = addStep(s, CAT_INFERENCE, STEP_INFERENCE);

    const preprocessBlockId = s.blocks.find((b) => b.categoryId === CAT_PREPROCESS)!.id;
    s = reducer(s, { type: 'DELETE_BLOCK', blockId: preprocessBlockId });

    // After removing first block, remaining blocks slide to position 0 and 1
    expect(s.blocks[0].position.x).toBe(LAYOUT_OFFSET_X);
    expect(s.blocks[1].position.x).toBe(LAYOUT_OFFSET_X + BLOCK_WIDTH + BLOCK_GAP);
  });

  it('is a no-op if blockId does not exist', () => {
    const initial = createInitialState();
    const s = reducer(initial, { type: 'DELETE_BLOCK', blockId: 'nonexistent' });
    expect(s).toBe(initial);
  });

  it('pushes to undo history', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    const blockId = s.blocks[0].id;
    const prevIndex = s.historyIndex;
    s = reducer(s, { type: 'DELETE_BLOCK', blockId });
    expect(s.historyIndex).toBe(prevIndex + 1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SELECT_BLOCK
// ─────────────────────────────────────────────────────────────────────────────

describe('SELECT_BLOCK', () => {
  it('sets the selected block id', () => {
    const s = reducer(createInitialState(), { type: 'SELECT_BLOCK', blockId: 'abc' });
    expect(s.selectedBlockId).toBe('abc');
  });

  it('clears selection when blockId is null', () => {
    let s = reducer(createInitialState(), { type: 'SELECT_BLOCK', blockId: 'abc' });
    s = reducer(s, { type: 'SELECT_BLOCK', blockId: null });
    expect(s.selectedBlockId).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// TOGGLE_CATEGORY
// ─────────────────────────────────────────────────────────────────────────────

describe('TOGGLE_CATEGORY', () => {
  it('expands a collapsed category', () => {
    const s = reducer(createInitialState(), { type: 'TOGGLE_CATEGORY', categoryId: 'training' });
    expect(s.expandedCategory).toBe('training');
  });

  it('collapses an already-expanded category (toggle off)', () => {
    let s = reducer(createInitialState(), { type: 'TOGGLE_CATEGORY', categoryId: 'training' });
    s = reducer(s, { type: 'TOGGLE_CATEGORY', categoryId: 'training' });
    expect(s.expandedCategory).toBeNull();
  });

  it('switches to a different category', () => {
    let s = reducer(createInitialState(), { type: 'TOGGLE_CATEGORY', categoryId: 'training' });
    s = reducer(s, { type: 'TOGGLE_CATEGORY', categoryId: 'inference' });
    expect(s.expandedCategory).toBe('inference');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// UNDO / REDO
// ─────────────────────────────────────────────────────────────────────────────

describe('UNDO', () => {
  it('undoes a step addition', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    expect(s.blocks).toHaveLength(1);
    s = reducer(s, { type: 'UNDO' });
    expect(s.blocks).toHaveLength(0);
  });

  it('is a no-op at the beginning of history', () => {
    const initial = createInitialState();
    const s = reducer(initial, { type: 'UNDO' });
    expect(s).toBe(initial);
  });

  it('restores checkedSteps from the undo snapshot', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    s = reducer(s, { type: 'UNDO' });
    expect(s.checkedSteps[CAT_TRAINING].has(STEP_TRAINING)).toBe(false);
  });

  it('decrements historyIndex', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    expect(s.historyIndex).toBe(1);
    s = reducer(s, { type: 'UNDO' });
    expect(s.historyIndex).toBe(0);
  });
});

describe('REDO', () => {
  it('re-applies an undone action', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    s = reducer(s, { type: 'UNDO' });
    expect(s.blocks).toHaveLength(0);
    s = reducer(s, { type: 'REDO' });
    expect(s.blocks).toHaveLength(1);
  });

  it('is a no-op at the end of history', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    const before = s.historyIndex;
    s = reducer(s, { type: 'REDO' });
    expect(s.historyIndex).toBe(before);
  });

  it('redo is cleared after a new action is dispatched', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    s = reducer(s, { type: 'UNDO' });
    // New action branches history — redo should not go back to old future
    s = addStep(s, CAT_INFERENCE, STEP_INFERENCE);
    s = reducer(s, { type: 'UNDO' });
    s = reducer(s, { type: 'REDO' });
    // Should redo to the inference block, not the training block
    expect(s.blocks[0].categoryId).toBe(CAT_INFERENCE);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// RESET
// ─────────────────────────────────────────────────────────────────────────────

describe('RESET', () => {
  it('clears all blocks', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    s = reducer(s, { type: 'RESET' });
    expect(s.blocks).toHaveLength(0);
  });

  it('clears isDirty', () => {
    let s = reducer(createInitialState(), { type: 'SET_META', name: 'Dirty' });
    s = reducer(s, { type: 'RESET' });
    expect(serializeForDirtyCheck(s) === s.cleanSnapshot).toBe(true);
  });

  it('clears all checkedSteps', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    s = reducer(s, { type: 'RESET' });
    CATEGORIES.forEach((c) => {
      expect(s.checkedSteps[c.id].size).toBe(0);
    });
  });

  it('resets history to a single entry', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    s = addStep(s, CAT_INFERENCE, STEP_INFERENCE);
    s = reducer(s, { type: 'RESET' });
    expect(s.history).toHaveLength(1);
    expect(s.historyIndex).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// LOAD_STATE
// ─────────────────────────────────────────────────────────────────────────────

describe('LOAD_STATE', () => {
  it('replaces blocks and connections', () => {
    const block = {
      id: 'b1',
      categoryId: CAT_TRAINING,
      position: { x: 0, y: 0 },
      steps: [{ instanceId: 'i1', stepId: STEP_TRAINING, categoryId: CAT_TRAINING, order: 0 }],
    };
    let s = createInitialState();
    s = reducer(s, { type: 'LOAD_STATE', blocks: [block], connections: [] });
    expect(s.blocks).toHaveLength(1);
    expect(s.blocks[0].id).toBe('b1');
  });

  it('rebuilds checkedSteps from loaded blocks', () => {
    const block = {
      id: 'b1',
      categoryId: CAT_TRAINING,
      position: { x: 0, y: 0 },
      steps: [{ instanceId: 'i1', stepId: STEP_TRAINING, categoryId: CAT_TRAINING, order: 0 }],
    };
    let s = createInitialState();
    s = reducer(s, { type: 'LOAD_STATE', blocks: [block], connections: [] });
    expect(s.checkedSteps[CAT_TRAINING].has(STEP_TRAINING)).toBe(true);
  });

  it('resets history to a single snapshot', () => {
    let s = addStep(createInitialState(), CAT_TRAINING, STEP_TRAINING);
    s = reducer(s, { type: 'LOAD_STATE', blocks: [], connections: [] });
    expect(s.history).toHaveLength(1);
    expect(s.historyIndex).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// getCategoryForStep
// ─────────────────────────────────────────────────────────────────────────────

describe('getCategoryForStep', () => {
  it('returns the correct category for a known step_key', () => {
    expect(getCategoryForStep('preprocess')).toBe('preprocessing');
    expect(getCategoryForStep('imgcrop')).toBe('preprocessing');
    expect(getCategoryForStep('training')).toBe('training');
    expect(getCategoryForStep('inference')).toBe('inference');
    expect(getCategoryForStep('visualization')).toBe('visualization');
    expect(getCategoryForStep('heatmap')).toBe('visualization');
    expect(getCategoryForStep('object_detection')).toBe('detection');
    expect(getCategoryForStep('object_detector')).toBe('detection');
    expect(getCategoryForStep('classifier')).toBe('classification');
    expect(getCategoryForStep('user_watch')).toBe('data-watch');
    expect(getCategoryForStep('extractframe')).toBe('data-movement');
  });

  it('returns undefined for an unknown step_key', () => {
    expect(getCategoryForStep('nonexistent_step')).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// serverStepsToBlocks (imported from WorkflowBuilder)
// ─────────────────────────────────────────────────────────────────────────────

// Re-implement here since serverStepsToBlocks is a local function in WorkflowBuilder.tsx.
// We test the same logic via LOAD_STATE dispatching blocks built with the same algorithm.

describe('LOAD_STATE with server-shaped steps', () => {
  /** Simulate what serverStepsToBlocks does, building blocks from flat server steps. */
  function buildBlocksFromServerSteps(
    steps: { step_key: string; step_order: number; step_type: string }[],
  ) {
    const blockMap = new Map<string, { id: string; categoryId: string; position: { x: number; y: number }; steps: { instanceId: string; stepId: string; categoryId: string; order: number }[] }>();
    for (const s of steps) {
      const catId = getCategoryForStep(s.step_key) ?? s.step_type;
      if (!blockMap.has(catId)) {
        blockMap.set(catId, { id: `block-${catId}`, categoryId: catId, position: { x: 0, y: 0 }, steps: [] });
      }
      const block = blockMap.get(catId)!;
      block.steps.push({ instanceId: `inst-${s.step_key}`, stepId: s.step_key, categoryId: catId, order: block.steps.length });
    }
    return Array.from(blockMap.values());
  }

  it('groups steps from the same category into one block', () => {
    const serverSteps = [
      { step_key: 'preprocess', step_order: 1, step_type: 'preprocessing' },
      { step_key: 'imgcrop', step_order: 2, step_type: 'preprocessing' },
    ];
    const blocks = buildBlocksFromServerSteps(serverSteps);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].categoryId).toBe('preprocessing');
    expect(blocks[0].steps).toHaveLength(2);
  });

  it('creates separate blocks for different categories', () => {
    const serverSteps = [
      { step_key: 'preprocess', step_order: 1, step_type: 'preprocessing' },
      { step_key: 'training', step_order: 2, step_type: 'training' },
      { step_key: 'inference', step_order: 3, step_type: 'inference' },
    ];
    const blocks = buildBlocksFromServerSteps(serverSteps);
    expect(blocks).toHaveLength(3);
    expect(blocks.map((b) => b.categoryId)).toEqual(['preprocessing', 'training', 'inference']);
  });

  it('loads into reducer and rebuilds checkedSteps correctly', () => {
    const serverSteps = [
      { step_key: 'preprocess', step_order: 1, step_type: 'preprocessing' },
      { step_key: 'imgcrop', step_order: 2, step_type: 'preprocessing' },
      { step_key: 'training', step_order: 3, step_type: 'training' },
    ];
    const blocks = buildBlocksFromServerSteps(serverSteps);
    let s = createInitialState();
    s = reducer(s, { type: 'LOAD_STATE', blocks, connections: [] });

    expect(s.checkedSteps['preprocessing'].has('preprocess')).toBe(true);
    expect(s.checkedSteps['preprocessing'].has('imgcrop')).toBe(true);
    expect(s.checkedSteps['training'].has('training')).toBe(true);
    expect(s.checkedSteps['inference'].size).toBe(0);
  });

  it('handles the full "Complete Pipeline" sample workflow', () => {
    const serverSteps = [
      { step_key: 'preprocess',      step_order: 1, step_type: 'preprocessing' },
      { step_key: 'imgcrop',         step_order: 2, step_type: 'preprocessing' },
      { step_key: 'extractframe',    step_order: 3, step_type: 'data-movement' },
      { step_key: 'training',        step_order: 4, step_type: 'training' },
      { step_key: 'inference',       step_order: 5, step_type: 'inference' },
      { step_key: 'visualization',   step_order: 6, step_type: 'visualization' },
      { step_key: 'heatmap',         step_order: 7, step_type: 'visualization' },
      { step_key: 'object_detector', step_order: 8, step_type: 'detection' },
      { step_key: 'classifier',      step_order: 9, step_type: 'classification' },
    ];
    const blocks = buildBlocksFromServerSteps(serverSteps);
    let s = createInitialState();
    s = reducer(s, { type: 'LOAD_STATE', blocks, connections: [] });

    const totalSteps = s.blocks.reduce((sum, b) => sum + b.steps.length, 0);
    expect(totalSteps).toBe(9);
    // visualization category should have 2 steps grouped together
    const vizBlock = s.blocks.find((b) => b.categoryId === 'visualization');
    expect(vizBlock).toBeDefined();
    expect(vizBlock!.steps).toHaveLength(2);
  });

  it('handles empty steps array', () => {
    const blocks = buildBlocksFromServerSteps([]);
    expect(blocks).toHaveLength(0);
    let s = createInitialState();
    s = reducer(s, { type: 'LOAD_STATE', blocks, connections: [] });
    expect(s.blocks).toHaveLength(0);
  });

  it('falls back to step_type when step_key is unknown', () => {
    const serverSteps = [
      { step_key: 'unknown_step', step_order: 1, step_type: 'custom-category' },
    ];
    const blocks = buildBlocksFromServerSteps(serverSteps);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].categoryId).toBe('custom-category');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Multiple operations — integration-style
// ─────────────────────────────────────────────────────────────────────────────

describe('multi-step workflows', () => {
  it('correctly counts total steps across blocks', () => {
    let s = addStep(createInitialState(), CAT_PREPROCESS, STEP_PREPROCESS);
    s = addStep(s, CAT_PREPROCESS, 'imgcrop');
    s = addStep(s, CAT_TRAINING, STEP_TRAINING);
    const total = s.blocks.reduce((sum, b) => sum + b.steps.length, 0);
    expect(total).toBe(3);
  });

  it('full undo chain returns to empty state', () => {
    let s = addStep(createInitialState(), CAT_PREPROCESS, STEP_PREPROCESS);
    s = addStep(s, CAT_TRAINING, STEP_TRAINING);
    s = addStep(s, CAT_INFERENCE, STEP_INFERENCE);
    s = reducer(s, { type: 'UNDO' });
    s = reducer(s, { type: 'UNDO' });
    s = reducer(s, { type: 'UNDO' });
    expect(s.blocks).toHaveLength(0);
  });
});
