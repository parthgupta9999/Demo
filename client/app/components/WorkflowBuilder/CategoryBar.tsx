import { Group, Text, UnstyledButton, Badge, Checkbox, Stack, Box, ScrollArea, Tooltip, Button } from '@mantine/core';
import { IconChevronDown, IconChecks, IconX } from '@tabler/icons-react';
import { CATEGORIES } from './types';
import { useWorkflow } from './useWorkflowStore';
import { getCategoryIcon, getStepIcon } from './icons';
import classes from './WorkflowBuilder.module.css';

export function CategoryBar() {
  const { state, toggleCategory, toggleStep } = useWorkflow();

  return (
    <div className={classes.categoryBar}>
      {/* Category tabs row */}
      <ScrollArea type="never" offsetScrollbars={false}>
        <Group gap={0} wrap="nowrap" className={classes.categoryTabs}>
          {CATEGORIES.map((cat) => {
            const isExpanded = state.expandedCategory === cat.id;
            const checkedCount = state.checkedSteps[cat.id]?.size ?? 0;

            return (
              <UnstyledButton
                key={cat.id}
                className={classes.categoryTab}
                data-expanded={isExpanded || undefined}
                onClick={() => toggleCategory(cat.id)}
                aria-expanded={isExpanded}
                aria-label={`${cat.name} category, ${checkedCount} steps selected`}
                role="tab"
                style={{
                  '--cat-color': cat.color,
                } as React.CSSProperties}
              >
                <Group gap={8} wrap="nowrap">
                  {getCategoryIcon(cat.icon, 16, cat.color)}
                  <Text size="sm" fw={500}>
                    {cat.name}
                  </Text>
                  {checkedCount > 0 && (
                    <Badge
                      size="xs"
                      circle
                      variant="filled"
                      color={cat.color}
                    >
                      {checkedCount}
                    </Badge>
                  )}
                  <IconChevronDown
                    size={14}
                    style={{
                      transform: isExpanded ? 'rotate(180deg)' : 'rotate(0)',
                      transition: 'transform 150ms ease',
                      color: '#9CA3AF',
                    }}
                  />
                </Group>
              </UnstyledButton>
            );
          })}
        </Group>
      </ScrollArea>

      {/* Expanded category panel */}
      {state.expandedCategory && (
        <ExpandedPanel categoryId={state.expandedCategory} />
      )}
    </div>
  );
}

function ExpandedPanel({ categoryId }: { categoryId: string }) {
  const cat = CATEGORIES.find((c) => c.id === categoryId);
  const { state, toggleStep } = useWorkflow();

  if (!cat) return null;

  const checked = state.checkedSteps[categoryId] ?? new Set();
  const allChecked = cat.steps.every((s) => checked.has(s.id));
  const noneChecked = cat.steps.every((s) => !checked.has(s.id));

  const handleToggleAll = () => {
    // If all are checked, deselect all; otherwise select all
    for (const step of cat.steps) {
      const isChecked = checked.has(step.id);
      if (allChecked && isChecked) {
        toggleStep(categoryId, step.id);
      } else if (!allChecked && !isChecked) {
        toggleStep(categoryId, step.id);
      }
    }
  };

  return (
    <div
      className={classes.expandedPanel}
      style={{ '--cat-color': cat.color } as React.CSSProperties}
      role="tabpanel"
      aria-label={`${cat.name} steps panel`}
    >
      <Group justify="space-between" mb="sm">
        <Group gap={8}>
          {getCategoryIcon(cat.icon, 18, cat.color)}
          <Text size="sm" fw={600} style={{ color: cat.color }}>
            {cat.name} Steps
          </Text>
        </Group>
        <Group gap="sm">
          <Button
            variant="subtle"
            size="compact-xs"
            color={cat.color}
            leftSection={allChecked ? <IconX size={12} /> : <IconChecks size={12} />}
            onClick={handleToggleAll}
          >
            {allChecked ? 'Deselect All' : 'Select All'}
          </Button>
          <Text size="xs" c="dimmed">
            Select steps to add to canvas
          </Text>
        </Group>
      </Group>

      <Group gap="md" wrap="wrap">
        {cat.steps.map((step) => {
          const isChecked = checked.has(step.id);
          return (
            <Tooltip
              key={step.id}
              label={step.description}
              position="bottom"
              withArrow
              multiline
              w={220}
              openDelay={400}
            >
              <UnstyledButton
                className={classes.stepCheckItem}
                data-checked={isChecked || undefined}
                onClick={() => toggleStep(categoryId, step.id)}
                aria-label={`${step.name}: ${step.description}`}
                aria-pressed={isChecked}
                style={{ '--cat-color': cat.color } as React.CSSProperties}
              >
                <Group gap={10} wrap="nowrap">
                  <Checkbox
                    checked={isChecked}
                    onChange={() => {/* handled by parent button */}}
                    color={cat.color}
                    size="sm"
                    styles={{ input: { cursor: 'pointer' } }}
                    tabIndex={-1}
                    readOnly
                  />
                  {getStepIcon(step.icon, 16, isChecked ? cat.color : '#6B7280')}
                  <Text size="sm">{step.name}</Text>
                </Group>
              </UnstyledButton>
            </Tooltip>
          );
        })}
      </Group>
    </div>
  );
}
