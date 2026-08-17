import React, { createContext, useContext, useReducer, useCallback, useMemo } from 'react';
import type {
  WorkflowState,
  CategoryBlock,
  Connection,
} from './types';
import { CATEGORIES, getCategoryById, uid, BLOCK_WIDTH, BLOCK_GAP, LAYOUT_OFFSET_X, LAYOUT_Y, serializeForDirtyCheck } from './types';

// ── Hardcoded step order matching old-harvest navigation priority ─────────
// This order ensures steps always appear in a consistent sequence regardless of toggle order
const HARDCODED_STEP_ORDER: string[] = [
  'user_watch',
  'dataC',
  'preprocess',
  'imgcrop',
  'extractframe',
  'training',
  'inference',
  'object_detector',
  'classifier',
  'shapefile',
  'visualization',
];

// ── Actions ────────────────────────────────────────────────────────────────

type Action =
  | { type: 'SET_META'; name?: string; description?: string }
  | { type: 'TOGGLE_CATEGORY'; categoryId: string }
  | { type: 'TOGGLE_STEP'; categoryId: string; stepId: string }
  | { type: 'REORDER_STEP'; blockId: string; oldIndex: number; newIndex: number }
  | { type: 'DELETE_BLOCK'; blockId: string }
  | { type: 'SELECT_BLOCK'; blockId: string | null }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'RESET' }
  | { type: 'MARK_CLEAN' }
  | { type: 'LOAD_STATE'; blocks: CategoryBlock[]; connections: Connection[] };

// ── Initial state ──────────────────────────────────────────────────────────

export function createInitialState(): WorkflowState {
  const checkedSteps: Record<string, Set<string>> = {};
  CATEGORIES.forEach((c) => {
    checkedSteps[c.id] = new Set();
  });
  const initialState = {
    meta: { name: 'Untitled Workflow', description: '' },
    blocks: [],
    connections: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    expandedCategory: null,
    checkedSteps,
    activeConnection: null,
    selectedConnectionId: null,
    selectedBlockId: null,
    history: [{ blocks: [], connections: [] }],
    historyIndex: 0,
  };
  return {
    ...initialState,
    cleanSnapshot: serializeForDirtyCheck(initialState),
  };
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function pushHistory(state: WorkflowState): WorkflowState {
  const newHistory = state.history.slice(0, state.historyIndex + 1);
  newHistory.push({
    blocks: structuredClone(state.blocks),
    connections: structuredClone(state.connections),
  });
  // Keep max 50 history entries
  if (newHistory.length > 50) newHistory.shift();
  return { ...state, history: newHistory, historyIndex: newHistory.length - 1 };
}

function recomputeBlockPositions(blocks: CategoryBlock[]): CategoryBlock[] {
  const categoryOrder = CATEGORIES.map((c) => c.id);
  const sorted = [...blocks].sort(
    (a, b) => categoryOrder.indexOf(a.categoryId) - categoryOrder.indexOf(b.categoryId),
  );
  return sorted.map((block, i) => {
    // Sort steps within each block according to hardcoded order
    const sortedSteps = [...block.steps].sort((a, b) => {
      const aIndex = HARDCODED_STEP_ORDER.indexOf(a.stepId);
      const bIndex = HARDCODED_STEP_ORDER.indexOf(b.stepId);
      // If step not in hardcoded order, put it at the end
      const aOrder = aIndex === -1 ? 999 : aIndex;
      const bOrder = bIndex === -1 ? 999 : bIndex;
      return aOrder - bOrder;
    });
    // Recalculate order indices after sorting
    return {
      ...block,
      steps: sortedSteps.map((s, i) => ({ ...s, order: i })),
      position: { x: LAYOUT_OFFSET_X + i * (BLOCK_WIDTH + BLOCK_GAP), y: LAYOUT_Y },
    };
  });
}

// ── Reducer ─────────────────────────────────────────────────────────────────

export function reducer(state: WorkflowState, action: Action): WorkflowState {
  switch (action.type) {
    case 'SET_META':
      const newMeta = {
        ...state,
        meta: {
          name: action.name ?? state.meta.name,
          description: action.description ?? state.meta.description,
        },
      };
      return newMeta;

    case 'TOGGLE_CATEGORY': {
      return {
        ...state,
        expandedCategory:
          state.expandedCategory === action.categoryId ? null : action.categoryId,
      };
    }

    case 'TOGGLE_STEP': {
      const { categoryId, stepId } = action;
      const newChecked = { ...state.checkedSteps };
      const set = new Set(newChecked[categoryId]);
      let newBlocks = [...state.blocks];
      let newConnections = [...state.connections];

      if (set.has(stepId)) {
        // Remove step
        set.delete(stepId);
        const blockIdx = newBlocks.findIndex((b) => b.categoryId === categoryId);
        if (blockIdx >= 0) {
          const block = { ...newBlocks[blockIdx] };
          const stepToRemove = block.steps.find((s) => s.stepId === stepId);
          if (stepToRemove) {
            // Remove connections involving this step
            newConnections = newConnections.filter(
              (c) =>
                c.sourceStepId !== stepToRemove.instanceId &&
                c.targetStepId !== stepToRemove.instanceId
            );
          }
          block.steps = block.steps
            .filter((s) => s.stepId !== stepId)
            .map((s, i) => ({ ...s, order: i }));
          if (block.steps.length === 0) {
            // Remove entire block and its connections
            newConnections = newConnections.filter(
              (c) => c.sourceBlockId !== block.id && c.targetBlockId !== block.id
            );
            newBlocks.splice(blockIdx, 1);
          } else {
            newBlocks[blockIdx] = block;
          }
        }
      } else {
        // Add step
        set.add(stepId);
        let blockIdx = newBlocks.findIndex((b) => b.categoryId === categoryId);
        if (blockIdx < 0) {
          // Create new block (position will be computed by recomputeBlockPositions)
          newBlocks.push({
            id: uid(),
            categoryId,
            position: { x: 0, y: 0 },
            steps: [],
          });
          blockIdx = newBlocks.length - 1;
        }
        const block = { ...newBlocks[blockIdx] };
        block.steps = [
          ...block.steps,
          {
            instanceId: uid(),
            stepId,
            categoryId,
            order: block.steps.length,
          },
        ];
        newBlocks[blockIdx] = block;
      }

      newChecked[categoryId] = set;
      newBlocks = recomputeBlockPositions(newBlocks);
      const nextState = { ...state, blocks: newBlocks, connections: newConnections, checkedSteps: newChecked };
      return pushHistory(nextState);
    }

    case 'REORDER_STEP': {
      // Temporarily disabled: steps maintain hardcoded order matching old-harvest
      // To re-enable: remove this early return and restore original logic
      return state;
    }

    case 'DELETE_BLOCK': {
      const block = state.blocks.find((b) => b.id === action.blockId);
      if (!block) return state;
      const newChecked = { ...state.checkedSteps };
      newChecked[block.categoryId] = new Set();
      const newBlocks = recomputeBlockPositions(state.blocks.filter((b) => b.id !== action.blockId));
      const newConnections = state.connections.filter(
        (c) => c.sourceBlockId !== action.blockId && c.targetBlockId !== action.blockId
      );
      const nextState = { ...state, blocks: newBlocks, connections: newConnections, checkedSteps: newChecked };
      return pushHistory(nextState);
    }

    case 'SELECT_BLOCK':
      return { ...state, selectedBlockId: action.blockId };

    case 'UNDO': {
      if (state.historyIndex <= 0) return state;
      const idx = state.historyIndex - 1;
      const entry = state.history[idx];
      // Rebuild checkedSteps from blocks
      const newChecked: Record<string, Set<string>> = {};
      CATEGORIES.forEach((c) => { newChecked[c.id] = new Set(); });
      for (const b of entry.blocks) {
        for (const s of b.steps) {
          newChecked[b.categoryId]?.add(s.stepId);
        }
      }
      return {
        ...state,
        blocks: structuredClone(entry.blocks),
        connections: structuredClone(entry.connections),
        checkedSteps: newChecked,
        historyIndex: idx,
      };
    }

    case 'REDO': {
      if (state.historyIndex >= state.history.length - 1) return state;
      const idx = state.historyIndex + 1;
      const entry = state.history[idx];
      const newChecked: Record<string, Set<string>> = {};
      CATEGORIES.forEach((c) => { newChecked[c.id] = new Set(); });
      for (const b of entry.blocks) {
        for (const s of b.steps) {
          newChecked[b.categoryId]?.add(s.stepId);
        }
      }
      return {
        ...state,
        blocks: structuredClone(entry.blocks),
        connections: structuredClone(entry.connections),
        checkedSteps: newChecked,
        historyIndex: idx,
      };
    }

    case 'RESET': {
      return createInitialState();
    }

    case 'MARK_CLEAN': {
      return { ...state, cleanSnapshot: serializeForDirtyCheck(state) };
    }

    case 'LOAD_STATE': {
      const newChecked: Record<string, Set<string>> = {};
      CATEGORIES.forEach((c) => { newChecked[c.id] = new Set(); });
      for (const b of action.blocks) {
        for (const s of b.steps) {
          newChecked[b.categoryId]?.add(s.stepId);
        }
      }
      const positionedBlocks = recomputeBlockPositions(action.blocks);
      return {
        ...state,
        blocks: positionedBlocks,
        connections: action.connections,
        checkedSteps: newChecked,
        history: [{ blocks: structuredClone(positionedBlocks), connections: structuredClone(action.connections) }],
        historyIndex: 0,
      };
    }

    default:
      return state;
  }
}

// ── Context ─────────────────────────────────────────────────────────────────

interface WorkflowContextValue {
  state: WorkflowState;
  dispatch: React.Dispatch<Action>;
  // Convenience actions
  toggleCategory: (categoryId: string) => void;
  toggleStep: (categoryId: string, stepId: string) => void;
  reorderStep: (blockId: string, oldIndex: number, newIndex: number) => void;
  deleteBlock: (blockId: string) => void;
  selectBlock: (blockId: string | null) => void;
  setMeta: (name?: string, description?: string) => void;
  undo: () => void;
  redo: () => void;
  resetWorkflow: () => void;
  markClean: () => void;
  canUndo: boolean;
  canRedo: boolean;
  isDirty: boolean;
  selectedBlockId: string | null;
  totalSteps: number;
}

const WorkflowContext = createContext<WorkflowContextValue | null>(null);

export function WorkflowProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);

  const toggleCategory = useCallback((categoryId: string) => dispatch({ type: 'TOGGLE_CATEGORY', categoryId }), []);
  const toggleStep = useCallback((categoryId: string, stepId: string) => dispatch({ type: 'TOGGLE_STEP', categoryId, stepId }), []);
  const reorderStep = useCallback((blockId: string, oldIndex: number, newIndex: number) => dispatch({ type: 'REORDER_STEP', blockId, oldIndex, newIndex }), []);
  const deleteBlock = useCallback((blockId: string) => dispatch({ type: 'DELETE_BLOCK', blockId }), []);
  const selectBlock = useCallback((blockId: string | null) => dispatch({ type: 'SELECT_BLOCK', blockId }), []);
  const setMeta = useCallback((name?: string, description?: string) => dispatch({ type: 'SET_META', name, description }), []);
  const undo = useCallback(() => dispatch({ type: 'UNDO' }), []);
  const redo = useCallback(() => dispatch({ type: 'REDO' }), []);
  const resetWorkflow = useCallback(() => dispatch({ type: 'RESET' }), []);
  const markClean = useCallback(() => dispatch({ type: 'MARK_CLEAN' }), []);

  const canUndo = state.historyIndex > 0;
  const canRedo = state.historyIndex < state.history.length - 1;
  const { selectedBlockId, cleanSnapshot } = state;
  const isDirty = useMemo(
    () => serializeForDirtyCheck(state) !== cleanSnapshot,
    [state.blocks, state.meta, state.connections, cleanSnapshot],
  );
  const totalSteps = state.blocks.reduce((sum, b) => sum + b.steps.length, 0);

  const value = useMemo(
    () => ({
      state, dispatch,
      toggleCategory, toggleStep, reorderStep, deleteBlock, selectBlock,
      setMeta, undo, redo, resetWorkflow, markClean,
      canUndo, canRedo, isDirty, selectedBlockId, totalSteps,
    }),
    [state, canUndo, canRedo, isDirty, selectedBlockId, totalSteps]
  );

  return <WorkflowContext.Provider value={value}>{children}</WorkflowContext.Provider>;
}

export function useWorkflow(): WorkflowContextValue {
  const ctx = useContext(WorkflowContext);
  if (!ctx) throw new Error('useWorkflow must be used within WorkflowProvider');
  return ctx;
}
