import { Group, ActionIcon, Tooltip, Text, Box, Button, Loader } from '@mantine/core';
import {
  IconDeviceFloppy,
  IconArrowBackUp,
  IconArrowForwardUp,
  IconDownload,
  IconArrowLeft,
  IconLeaf,
  IconFilePlus,
  IconWand,
} from '@tabler/icons-react';
import { useNavigate } from '@remix-run/react';
import { useWorkflow } from './useWorkflowStore';
import classes from './WorkflowBuilder.module.css';

interface EditorToolbarProps {
  onSave: () => void;
  onExport: () => void;
  onNew: () => void;
  onDemoCreate: () => void;
  isSaving: boolean;
}

export function EditorToolbar({
  onSave,
  onExport,
  onNew,
  onDemoCreate,
  isSaving,
}: EditorToolbarProps) {
  const { state, setMeta, undo, redo, canUndo, canRedo, isDirty, totalSteps } = useWorkflow();
  const navigate = useNavigate();

  const handleBackToDashboard = () => {
    // Relies on useBlocker modal in WorkflowBuilder for unsaved changes confirmation
    navigate("/dashboard");
  };

  return (
    <div className={classes.toolbar} role="toolbar" aria-label="Workflow editor toolbar">
      <Group gap="sm" wrap="nowrap" style={{ flex: 1 }}>
        <Tooltip label="Back to Dashboard" position="bottom">
          <ActionIcon
            variant="subtle"
            color="gray"
            onClick={handleBackToDashboard}
            aria-label="Back to Dashboard"
          >
            <IconArrowLeft size={20} />
          </ActionIcon>
        </Tooltip>

        <Group gap={6} wrap="nowrap">
          <IconLeaf size={22} color="#10B981" />
          <Text size="md" fw={600}>
            {state.meta.name || 'Untitled Workflow'}
          </Text>
          {isDirty && (
            <Tooltip label="Unsaved changes">
              <div className={classes.dirtyDot} />
            </Tooltip>
          )}
        </Group>

        <Text size="xs" c="dimmed">
          {totalSteps > 0 ? `${totalSteps} steps selected` : 'Select categories & steps to begin'}
        </Text>
      </Group>

      <Group gap={8} wrap="nowrap">
        <Tooltip label="New Workflow" position="bottom">
          <ActionIcon variant="subtle" color="gray" onClick={onNew} aria-label="New Workflow">
            <IconFilePlus size={20} />
          </ActionIcon>
        </Tooltip>

        <Box w={1} h={24} bg="gray.3" />

        <Tooltip label="Undo (Ctrl+Z)" position="bottom">
          <ActionIcon variant="subtle" color="gray" disabled={!canUndo} onClick={undo} aria-label="Undo">
            <IconArrowBackUp size={20} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Redo (Ctrl+Shift+Z)" position="bottom">
          <ActionIcon variant="subtle" color="gray" disabled={!canRedo} onClick={redo} aria-label="Redo">
            <IconArrowForwardUp size={20} />
          </ActionIcon>
        </Tooltip>

        <Box w={1} h={24} bg="gray.3" />

        <Tooltip label="Export as JSON" position="bottom">
          <ActionIcon variant="subtle" color="gray" onClick={onExport} aria-label="Export workflow as JSON">
            <IconDownload size={20} />
          </ActionIcon>
        </Tooltip>

        <Tooltip label={totalSteps === 0 ? 'Add steps before saving' : 'Save Workflow (Ctrl+S)'} position="bottom">
          <Button
            size="sm"
            color="green"
            leftSection={isSaving ? <Loader size={14} /> : <IconDeviceFloppy size={16} />}
            onClick={onSave}
            disabled={totalSteps === 0 || isSaving}
            aria-label="Save workflow"
          >
            {isSaving ? 'Saving…' : 'Save Workflow'}
          </Button>
        </Tooltip>

        {/* Demo button hidden as WIP */}
        {/* <Box w={1} h={24} bg="gray.3" />

        <Tooltip label="Create a complete demo pipeline & go to dashboard" position="bottom">
          <Button
            size="sm"
            variant="light"
            color="violet"
            leftSection={<IconWand size={16} />}
            onClick={onDemoCreate}
            disabled={isSaving}
          >
            Demo
          </Button>
        </Tooltip> */}
      </Group>
    </div>
  );
}
