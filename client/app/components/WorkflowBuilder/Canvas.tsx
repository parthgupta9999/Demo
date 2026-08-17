import React, { useCallback } from 'react';
import { Text } from '@mantine/core';
import { IconClick } from '@tabler/icons-react';
import { useWorkflow } from './useWorkflowStore';
import { CategoryBlock } from './CategoryBlock';
import { BLOCK_WIDTH, HEADER_HEIGHT } from './types';
import classes from './WorkflowBuilder.module.css';

export function Canvas() {
  const { state, selectBlock, totalSteps } = useWorkflow();

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest(`.${classes.categoryBlock}`)) return;
      selectBlock(null);
    },
    [selectBlock]
  );

  return (
    <div className={classes.canvasWrapper}>
      <div className={classes.canvasScroll}>
        <div
          className={classes.canvas}
          onClick={handleCanvasClick}
          style={{
            width: state.blocks.length > 0
              ? `${state.blocks[state.blocks.length - 1].position.x + BLOCK_WIDTH + 100}px`
              : 'fit-content'
          }}
        >
          {/* Grid pattern */}
          <svg className={classes.gridPattern} width="100%" height="100%">
            <defs>
              <pattern id="wf-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                <circle cx="10" cy="10" r="0.8" fill="#E5E7EB" opacity="0.5" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#wf-grid)" />
          </svg>

          {/* Pipeline arrows between adjacent blocks */}
          {state.blocks.length > 1 && (
            <svg className={classes.pipelineArrowSvg}>
              <defs>
                <marker id="pipeline-arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                  <path d="M 0 1 L 8 5 L 0 9" fill="none" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </marker>
              </defs>
              {state.blocks.map((block, i) => {
                if (i === state.blocks.length - 1) return null;
                const next = state.blocks[i + 1];
                const x1 = block.position.x + BLOCK_WIDTH + 4;
                const x2 = next.position.x - 4;
                const y = block.position.y + HEADER_HEIGHT / 2;
                return (
                  <line
                    key={`arrow-${block.id}`}
                    x1={x1} y1={y} x2={x2} y2={y}
                    stroke="#94A3B8"
                    strokeWidth="2"
                    strokeDasharray="6 4"
                    markerEnd="url(#pipeline-arrow)"
                  />
                );
              })}
            </svg>
          )}

          {/* Category blocks */}
          {state.blocks.map((block) => (
            <CategoryBlock key={block.id} block={block} />
          ))}

          {/* Empty state */}
          {state.blocks.length === 0 && (
            <div className={classes.emptyCanvas}>
              <IconClick size={48} color="#D1D5DB" stroke={1} />
              <Text size="lg" c="dimmed" fw={500} mt="md">
                Select categories above and check steps to build your pipeline
              </Text>
              <Text size="sm" c="dimmed">
                Blocks will appear here in pipeline order
              </Text>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
