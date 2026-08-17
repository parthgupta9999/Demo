import React, { useMemo, memo } from 'react';
import { useWorkflow } from './useWorkflowStore';
import { getCategoryById, BLOCK_WIDTH, HEADER_HEIGHT, STEP_HEIGHT, PORT_SIZE, ARROW_GAP, BODY_PADDING } from './types';
import type { CategoryBlock, Connection } from './types';
import classes from './WorkflowBuilder.module.css';

function getPortPosition(
  blocks: CategoryBlock[],
  blockId: string,
  stepInstanceId: string,
  side: 'output' | 'input',
): { x: number; y: number } | null {
  const block = blocks.find((b) => b.id === blockId);
  if (!block) return null;
  const stepIndex = block.steps.findIndex((s) => s.instanceId === stepInstanceId);
  if (stepIndex < 0) return null;

  const x = side === 'output'
    ? block.position.x + BLOCK_WIDTH
    : block.position.x;
  const y = block.position.y + HEADER_HEIGHT + BODY_PADDING + stepIndex * (STEP_HEIGHT + ARROW_GAP) + STEP_HEIGHT / 2;

  return { x, y };
}

function bezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.abs(x2 - x1) * 0.5;
  const cp1x = x1 + dx;
  const cp2x = x2 - dx;
  return `M ${x1} ${y1} C ${cp1x} ${y1}, ${cp2x} ${y2}, ${x2} ${y2}`;
}

interface ConnectionLineProps {
  conn: Connection;
  blocks: CategoryBlock[];
  isSelected: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

const ConnectionLine = memo(function ConnectionLine({ conn, blocks, isSelected, onSelect, onDelete }: ConnectionLineProps) {
  const source = getPortPosition(blocks, conn.sourceBlockId, conn.sourceStepId, 'output');
  const target = getPortPosition(blocks, conn.targetBlockId, conn.targetStepId, 'input');
  if (!source || !target) return null;

  const sourceBlock = blocks.find((b) => b.id === conn.sourceBlockId);
  const cat = sourceBlock ? getCategoryById(sourceBlock.categoryId) : null;
  const color = isSelected ? (cat?.color ?? '#64748B') : '#64748B';

  const d = bezierPath(source.x, source.y, target.x, target.y);
  const midX = (source.x + target.x) / 2;
  const midY = (source.y + target.y) / 2;

  return (
    <g className={classes.connectionGroup}>
      {/* Invisible wider path for easier hover/click */}
      <path
        d={d}
        stroke="transparent"
        strokeWidth={12}
        fill="none"
        style={{ cursor: 'pointer' }}
        onClick={() => onSelect(conn.id)}
      />
      <path
        d={d}
        stroke={color}
        strokeWidth={isSelected ? 3 : 2}
        fill="none"
        markerEnd="url(#wf-arrowhead)"
        className={classes.connectionPath}
        onClick={() => onSelect(conn.id)}
      />
      {/* Delete button at midpoint on hover */}
      <g
        className={classes.connectionDeleteBtn}
        onClick={(e) => { e.stopPropagation(); onDelete(conn.id); }}
        transform={`translate(${midX - 10}, ${midY - 10})`}
      >
        <circle cx={10} cy={10} r={10} fill="white" stroke="#E5E7EB" strokeWidth={1} />
        <line x1={6} y1={6} x2={14} y2={14} stroke="#EF4444" strokeWidth={2} strokeLinecap="round" />
        <line x1={14} y1={6} x2={6} y2={14} stroke="#EF4444" strokeWidth={2} strokeLinecap="round" />
      </g>
    </g>
  );
});

export function ConnectionLayer() {
  const { state, selectConnection, deleteConnection } = useWorkflow();

  return (
    <svg className={classes.connectionSvg}>
      <defs>
        <marker
          id="wf-arrowhead"
          markerWidth="10"
          markerHeight="10"
          refX="9"
          refY="3"
          orient="auto"
        >
          <polygon points="0 0, 10 3, 0 6" fill="#64748B" />
        </marker>
        <marker
          id="wf-arrowhead-active"
          markerWidth="10"
          markerHeight="10"
          refX="9"
          refY="3"
          orient="auto"
        >
          <polygon points="0 0, 10 3, 0 6" fill="#3B82F6" />
        </marker>
      </defs>

      {state.connections.map((conn) => (
        <ConnectionLine
          key={conn.id}
          conn={conn}
          blocks={state.blocks}
          isSelected={state.selectedConnectionId === conn.id}
          onSelect={selectConnection}
          onDelete={deleteConnection}
        />
      ))}

      {/* Active connection being drawn */}
      {state.activeConnection && (
        <ActiveConnectionLine />
      )}
    </svg>
  );
}

function ActiveConnectionLine() {
  const { state } = useWorkflow();
  if (!state.activeConnection) return null;

  const source = getPortPosition(
    state.blocks,
    state.activeConnection.sourceBlockId,
    state.activeConnection.sourceStepId,
    'output',
  );
  if (!source) return null;

  const { mousePos } = state.activeConnection;
  const d = bezierPath(source.x, source.y, mousePos.x, mousePos.y);

  return (
    <path
      d={d}
      stroke="#3B82F6"
      strokeWidth={2}
      strokeDasharray="8 4"
      fill="none"
      markerEnd="url(#wf-arrowhead-active)"
      style={{ pointerEvents: 'none' }}
    />
  );
}
