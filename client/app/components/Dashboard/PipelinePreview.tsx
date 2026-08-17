import { Group, Text, Box, Tooltip, Paper } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { WorkflowStep } from './types';
import classes from './PipelinePreview.module.css';

interface PipelinePreviewProps {
  steps: WorkflowStep[];
  emptyMessage?: string;
}

export function PipelinePreview({
  steps,
  emptyMessage = 'No steps configured',
}: PipelinePreviewProps) {
  if (steps.length === 0) {
    return (
      <Paper withBorder p="md" bg="gray.0" ta="center">
        <Text c="dimmed" size="sm">
          {emptyMessage}
        </Text>
      </Paper>
    );
  }

  return (
    <Group gap="xs" wrap="wrap" className={classes.pipelineContainer}>
      {steps.map((step, index) => (
        <Group key={step.id} gap="xs" wrap="nowrap">
          <Tooltip
            label={
              <Box>
                <Text size="xs" fw={500}>{step.display_name}</Text>
                <Text size="xs">{step.description}</Text>
                <Text size="xs" c="dimmed">Type: {step.step_key}</Text>
              </Box>
            }
            position="top"
            withArrow
            multiline
            w={200}
          >
            <Paper
              className={classes.stepBox}
              data-type={step.step_type}
              withBorder
              p="xs"
            >
              <Text size="xs" fw={500} truncate>
                {step.display_name}
              </Text>
            </Paper>
          </Tooltip>
          {index < steps.length - 1 && (
            <IconChevronRight size={16} className={classes.arrow} />
          )}
        </Group>
      ))}
    </Group>
  );
}
