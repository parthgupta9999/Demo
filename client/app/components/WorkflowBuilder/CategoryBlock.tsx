import React, { useCallback, useState, memo } from 'react';
import { Text, Group, ActionIcon, Tooltip, Modal, Button, Stack } from '@mantine/core';
import { IconGripVertical, IconTrash } from '@tabler/icons-react';
import { useWorkflow } from './useWorkflowStore';
import { getCategoryById, getStepDef, BLOCK_WIDTH, HEADER_HEIGHT } from './types';
import type { CategoryBlock as CategoryBlockType, StepInstance } from './types';
import { getStepIcon, getCategoryIcon } from './icons';
import classes from './WorkflowBuilder.module.css';

interface CategoryBlockProps {
  block: CategoryBlockType;
}

export const CategoryBlock = memo(function CategoryBlock({ block }: CategoryBlockProps) {
  const { deleteBlock, reorderStep, selectBlock, state } = useWorkflow();
  const cat = getCategoryById(block.categoryId);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const isSelected = state.selectedBlockId === block.id;

  const handleDeleteClick = useCallback(() => {
    if (block.steps.length > 1) {
      setConfirmDeleteOpen(true);
    } else {
      deleteBlock(block.id);
    }
  }, [block.id, block.steps.length, deleteBlock]);

  if (!cat) return null;

  return (
    <>
      <div
        className={classes.categoryBlock}
        data-selected={isSelected || undefined}
        role="group"
        aria-label={`${cat.name} block with ${block.steps.length} steps`}
        style={{
          transform: `translate(${block.position.x}px, ${block.position.y}px)`,
          width: BLOCK_WIDTH,
          '--cat-color': cat.color,
        } as React.CSSProperties}
        onClick={(e) => {
          e.stopPropagation();
          selectBlock(block.id);
        }}
      >
        {/* Header */}
        <div
          className={classes.blockHeader}
          style={{ background: cat.color, height: HEADER_HEIGHT }}
        >
          <Group gap={8} wrap="nowrap" style={{ flex: 1 }}>
            {getCategoryIcon(cat.icon, 16, '#fff')}
            <Text size="sm" fw={700} c="white" truncate>
              {cat.name}
            </Text>
          </Group>
          <Group gap={4} wrap="nowrap">
            <Text size="xs" c="white" opacity={0.8}>
              {block.steps.length}
            </Text>
            <Tooltip label="Delete block">
              <ActionIcon
                data-no-drag
                variant="subtle"
                color="white"
                size="sm"
                onClick={handleDeleteClick}
                aria-label={`Delete ${cat.name} block`}
              >
                <IconTrash size={14} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </div>

        {/* Steps */}
        <div className={classes.blockBody}>
          {block.steps.map((step, index) => (
            <StepBox
              key={step.instanceId}
              step={step}
              block={block}
              index={index}
              isLast={index === block.steps.length - 1}
              catColor={cat.color}
            />
          ))}
        </div>
      </div>

      {/* Confirm delete modal */}
      <Modal
        opened={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Delete Block"
        centered
        size="sm"
      >
        <Stack gap="md">
          <Text size="sm">
            This will remove the <strong>{cat.name}</strong> block and all its {block.steps.length} step(s),
            including any connections. This action can be undone.
          </Text>
          <Group justify="flex-end" gap="sm">
            <Button variant="default" onClick={() => setConfirmDeleteOpen(false)}>Cancel</Button>
            <Button
              color="red"
              onClick={() => {
                deleteBlock(block.id);
                setConfirmDeleteOpen(false);
              }}
            >
              Delete
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
});

interface StepBoxProps {
  step: StepInstance;
  block: CategoryBlockType;
  index: number;
  isLast: boolean;
  catColor: string;
}

const StepBox = memo(function StepBox({ step, block, index, isLast, catColor }: StepBoxProps) {
  const { reorderStep } = useWorkflow();
  const stepDef = getStepDef(step.categoryId, step.stepId);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Drag reorder within block
  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      e.dataTransfer.setData('text/plain', JSON.stringify({ blockId: block.id, index }));
      e.dataTransfer.effectAllowed = 'move';
    },
    [block.id, index],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setDragOverIndex(index);
    },
    [index],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOverIndex(null);
      try {
        const data = JSON.parse(e.dataTransfer.getData('text/plain'));
        if (data.blockId === block.id && data.index !== index) {
          reorderStep(block.id, data.index, index);
        }
      } catch {
        /* ignore */
      }
    },
    [block.id, index, reorderStep],
  );

  const handleDragLeave = useCallback(() => setDragOverIndex(null), []);

  if (!stepDef) return null;

  return (
    <>
      <Tooltip
        label={stepDef.description}
        position="right"
        withArrow
        multiline
        w={200}
        openDelay={600}
      >
        <div
          className={classes.stepBox}
          style={{ '--cat-color': catColor } as React.CSSProperties}
          data-drag-over={dragOverIndex === index || undefined}
          role="listitem"
          aria-label={`${stepDef.name} step`}
          draggable
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onDragLeave={handleDragLeave}
        >
          {/* Drag handle */}
          <div className={classes.dragHandle}>
            <IconGripVertical size={14} color="#94A3B8" />
          </div>

          {/* Step content */}
          <Group gap={8} wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
            {getStepIcon(stepDef.icon, 16, '#64748B')}
            <div style={{ flex: 1, minWidth: 0 }}>
              <Text size="sm" truncate>
                {stepDef.name}
              </Text>
              <Text size="xs" c="dimmed" lineClamp={1}>
                {stepDef.description}
              </Text>
            </div>
          </Group>
        </div>
      </Tooltip>

      {/* Arrow between steps within block */}
      {!isLast && (
        <div className={classes.internalArrow}>
          <svg width="16" height="16" viewBox="0 0 16 16">
            <path
              d="M8 2 L8 12 M4 9 L8 13 L12 9"
              stroke="#CBD5E1"
              strokeWidth="1.5"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
    </>
  );
});
