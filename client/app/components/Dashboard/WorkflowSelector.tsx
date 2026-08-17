import { useState, useMemo } from 'react';
import {
  Card,
  Text,
  TextInput,
  Stack,
  Group,
  Badge,
  SegmentedControl,
  ScrollArea,
  UnstyledButton,
  Box,
  ActionIcon,
  Tooltip,
  Modal,
  Button,
  Checkbox,
  Loader,
} from '@mantine/core';
import {
  IconSearch,
  IconUser,
  IconUsers,
  IconFileCode,
  IconWorld,
  IconWorldOff,
  IconEdit,
  IconTrash,
  IconAlertTriangle,
  IconFilter,
} from '@tabler/icons-react';
import { useCookies } from 'react-cookie';
import type { Workflow, WorkflowSourceTab } from './types';
import { getBaseURL } from '../../utils/utils';
import classes from './WorkflowSelector.module.css';

interface WorkflowSelectorProps {
  ownWorkflows: Workflow[];
  sharedWorkflows: Workflow[];
  selectedWorkflow: Workflow | null;
  onSelectWorkflow: (workflow: Workflow) => void;
  onWorkflowUpdated?: (newWorkflow: Workflow) => void;
  onWorkflowDeleted?: (workflowId: number | string) => void;
  onWorkflowUnpublished?: (workflowId: number | string) => void;
  onEditWorkflow?: (workflow: Workflow) => void;
  initialSource?: WorkflowSourceTab;
  showSourceTabs?: boolean;
}

export function WorkflowSelector({
  ownWorkflows,
  sharedWorkflows,
  selectedWorkflow,
  onSelectWorkflow,
  onWorkflowUpdated,
  onWorkflowDeleted,
  onWorkflowUnpublished,
  onEditWorkflow,
  initialSource = 'own',
  showSourceTabs = true,
}: WorkflowSelectorProps) {
  const [activeTab, setActiveTab] = useState<WorkflowSourceTab>(initialSource);
  const [searchQuery, setSearchQuery] = useState('');
  const [cookie] = useCookies(['tapis-token']);
  const [workflowToDelete, setWorkflowToDelete] = useState<Workflow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [workflowToUnpublish, setWorkflowToUnpublish] = useState<Workflow | null>(null);
  const [isUnpublishing, setIsUnpublishing] = useState(false);
  const [unpublishError, setUnpublishError] = useState<string | null>(null);
  const [showOnlyMyShared, setShowOnlyMyShared] = useState(false);
  const [publishingWorkflowId, setPublishingWorkflowId] = useState<number | string | null>(null);

  // On the Public tab we only show unpublish for workflows the current user
  // owns. Since ownWorkflows is the list of workflows owned by the signed-in
  // user, membership there is a reliable ownership check without plumbing uid.
  const ownWorkflowIds = useMemo(
    () => new Set(ownWorkflows.map((w) => w.id)),
    [ownWorkflows],
  );
  const isOwnedByUser = (w: Workflow) => ownWorkflowIds.has(w.id);

  // Heuristic: when deleting a private workflow, try to detect if the user has
  // a likely public COPY of it (Path A creates a separate workflow with
  // `"{name} (Public)"` by default). We match on exact name, the default
  // `(Public)` suffix, or a prefix fallback for renamed copies. Used only to
  // show a warning — false positives are fine (shown warning is informational).
  const findLikelyPublicCopy = (wf: Workflow): Workflow | null => {
    if (wf.is_shared) return null;
    const exact = `${wf.name} (Public)`;
    const match = ownWorkflows.find(
      (o) =>
        o.id !== wf.id &&
        o.is_shared &&
        (o.name === wf.name ||
          o.name === exact ||
          o.name.startsWith(wf.name)),
    );
    return match ?? null;
  };


  const currentSource = showSourceTabs ? activeTab : initialSource;
  const workflows = currentSource === 'own' ? ownWorkflows.filter(w => !w.is_shared) : sharedWorkflows;

  const filteredWorkflows = useMemo(() => {
    let filtered = workflows;
    
    // Filter by ownership on shared tab when checkbox is checked
    if (currentSource === 'shared' && showOnlyMyShared) {
      filtered = filtered.filter((w) => isOwnedByUser(w));
    }
    
    // Filter by search query
    if (!searchQuery.trim()) return filtered;
    const query = searchQuery.toLowerCase();
    return filtered.filter(
      (w) =>
        w.name.toLowerCase().includes(query) ||
        w.description.toLowerCase().includes(query) ||
        (w.owner_name && w.owner_name.toLowerCase().includes(query))
    );
  }, [workflows, searchQuery, currentSource, showOnlyMyShared, isOwnedByUser]);

  const handleConfirmUnpublish = async () => {
    if (!workflowToUnpublish) return;
    const token = cookie['tapis-token']?.['access_token'] ?? '';
    if (!token) {
      setUnpublishError('You must be logged in to unpublish workflows.');
      return;
    }
    setIsUnpublishing(true);
    setUnpublishError(null);
    try {
      const res = await fetch(`${getBaseURL()}/workflows/${workflowToUnpublish.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Tapis-Token': token,
        },
        body: JSON.stringify({ is_shared: false }),
      });
      if (!res.ok) {
        const msg = res.status === 403
          ? 'You do not have permission to unpublish this workflow.'
          : `Server returned ${res.status}`;
        throw new Error(msg);
      }
      onWorkflowUnpublished?.(workflowToUnpublish.id);
      setWorkflowToUnpublish(null);
    } catch (err) {
      setUnpublishError(err instanceof Error ? err.message : 'Failed to unpublish workflow.');
    } finally {
      setIsUnpublishing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!workflowToDelete) return;
    const token = cookie['tapis-token']?.['access_token'] ?? '';
    if (!token) {
      setDeleteError('You must be logged in to delete workflows.');
      return;
    }
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`${getBaseURL()}/workflows/${workflowToDelete.id}`, {
        method: 'DELETE',
        headers: { 'Tapis-Token': token },
      });
      if (!res.ok) {
        const msg = res.status === 403
          ? 'You do not have permission to delete this workflow.'
          : `Server returned ${res.status}`;
        throw new Error(msg);
      }
      onWorkflowDeleted?.(workflowToDelete.id);
      setWorkflowToDelete(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete workflow.');
    } finally {
      setIsDeleting(false);
    }
  };

  // ────────────────────────────────────────────────────────────────────────────────
  // Making a workflow public: TWO mechanisms exist in the codebase.
  //
  // PATH A (in use by this component — handleMakePublic below):
  //   The user clicks the globe icon on one of their private workflows.
  //   We POST /workflows with is_shared:true, copying name/description/steps.
  //   Result: a BRAND NEW public workflow owned by the current user. The
  //   original private workflow is left untouched. No admin approval step.
  //
  // PATH B (implemented backend-side, NOT wired into any UI today):
  //   POST /workflows/<id>/publish-request creates a row in
  //   workflow_publish_requests with status='pending'. An admin later calls
  //   POST /workflows/publish-requests/<request_id>/resolve with
  //   decision='approved' | 'denied'. On approval, is_shared is flipped to
  //   true ON THE ORIGINAL workflow (no copy made). See flask_server.py
  //   routes /workflows/<wid>/publish-request and
  //   /workflows/publish-requests/<request_id>/resolve.
  //
  // If/when we add an admin moderation UI, switch this component to Path B.
  // ────────────────────────────────────────────────────────────────────────────────
  const handleMakePublic = async (workflow: Workflow) => {
    const name = window.prompt(
      `This will create a SEPARATE public copy of "${workflow.name}" that is no longer connected to this private workflow.\n\nFuture edits to this private workflow will NOT affect the public copy, and vice versa.\n\nEnter a name for the public copy:`,
      `${workflow.name} (Public)`
    );
    if (!name?.trim()) return;

    const token = cookie["tapis-token"]?.["access_token"] ?? '';
    if (!token) {
      alert('You must be logged in to publish workflows.');
      return;
    }
    
    setPublishingWorkflowId(workflow.id);
    try {
      const res = await fetch(`${getBaseURL()}/workflows`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Tapis-Token': token,
        },
        body: JSON.stringify({
          name: name.trim(),
          description: workflow.description,
          category: workflow.category,
          is_shared: true,
          steps: workflow.steps.map((s) => ({
            step_key: s.step_key,
            step_order: s.step_order,
            step_type: s.step_type,
            display_name: s.display_name,
            description: s.description,
          })),
        }),
      });
      
      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }
      
      const newWorkflow: Workflow = await res.json();
      alert(`"${name.trim()}" is now public and visible to your organization.`);
      onWorkflowUpdated?.(newWorkflow);
    } catch (err) {
      alert(`Failed to publish workflow: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setPublishingWorkflowId(null);
    }
  };


  return (
    <Stack gap="md">
      {showSourceTabs && (
        <SegmentedControl
          value={activeTab}
          onChange={(value) => setActiveTab(value as WorkflowSourceTab)}
          data={[
            {
              value: 'own',
              label: (
                <Group gap="xs" wrap="nowrap">
                  <IconUser size={16} />
                  <span>Your Workflows</span>
                </Group>
              ),
            },
            {
              value: 'shared',
              label: (
                <Group gap="xs" wrap="nowrap">
                  <IconUsers size={16} />
                  <span>Shared Workflows</span>
                </Group>
              ),
            },
          ]}
          fullWidth
        />
      )}

      <Group gap="sm">
        <TextInput
          placeholder="Search workflows..."
          leftSection={<IconSearch size={16} />}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.currentTarget.value)}
          style={{ flex: 1 }}
        />
        {currentSource === 'shared' && (
          <Tooltip label="Show only public workflows you own">
            <Group gap="xs" align="center">
              <IconFilter size={14} color="var(--mantine-color-dimmed)" />
              <Checkbox
                label="My workflows"
                checked={showOnlyMyShared}
                onChange={(e) => setShowOnlyMyShared(e.currentTarget.checked)}
                size="sm"
              />
            </Group>
          </Tooltip>
        )}
      </Group>

      <ScrollArea h={300} type="auto">
        <Stack gap="xs">
          {filteredWorkflows.length === 0 ? (
            <Text c="dimmed" ta="center" py="xl">
              {searchQuery.trim()
                ? 'No matching workflows found'
                : currentSource === 'own'
                  ? 'No private workflows found'
                  : showOnlyMyShared
                    ? 'No public workflows you own found'
                    : 'No shared workflows found'}
            </Text>
          ) : (
            filteredWorkflows.map((workflow) => (
              <UnstyledButton
                key={workflow.id}
                onClick={() => onSelectWorkflow(workflow)}
                className={classes.workflowItem}
                data-selected={selectedWorkflow?.id === workflow.id || undefined}
              >
                <Group gap="sm" wrap="nowrap">
                  <IconFileCode size={20} className={classes.workflowIcon} />
                  <Box style={{ flex: 1, minWidth: 0 }}>
                    <Text size="sm" fw={500} truncate>
                      {workflow.name}
                    </Text>
                    <Group gap="xs">
                      <Text size="xs" c="dimmed">
                        {workflow.owner_name || 'You'}
                      </Text>
                      <Text size="xs" c="dimmed">•</Text>
                      <Text size="xs" c="dimmed">
                        {workflow.updated_at
                          ? new Date(workflow.updated_at).toLocaleDateString()
                          : ''}
                      </Text>
                    </Group>
                    {workflow.description && (
                      <Text size="xs" c="dimmed" lineClamp={1}>
                        {workflow.description}
                      </Text>
                    )}
                  </Box>
                  {currentSource === 'own' && onEditWorkflow && (
                    <Tooltip label="Edit this workflow">
                      <ActionIcon
                        size="sm"
                        variant="light"
                        color="blue"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditWorkflow(workflow);
                        }}
                      >
                        <IconEdit size={18} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                  {currentSource === 'own' && !workflow.is_shared && (
                    <Tooltip label="Make this workflow available to all users in your organization">
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="gray"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMakePublic(workflow);
                        }}
                        disabled={publishingWorkflowId !== null}
                      >
                        {publishingWorkflowId === workflow.id ? <Loader size={14} /> : <IconWorld size={18} />}
                      </ActionIcon>
                    </Tooltip>
                  )}
                  {/* Unpublish: only shows on the shared tab for public workflows the
                      user owns. Reversible — flips is_shared back to false. */}
                  {currentSource === 'shared' && workflow.is_shared && isOwnedByUser(workflow) && (
                    <Tooltip label="Unpublish this workflow (make private again)">
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="gray"
                        onClick={(e) => {
                          e.stopPropagation();
                          setUnpublishError(null);
                          setWorkflowToUnpublish(workflow);
                        }}
                        aria-label={`Unpublish workflow ${workflow.name}`}
                      >
                        <IconWorldOff size={18} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                  {currentSource === 'own' && !workflow.is_shared && (
                    <Tooltip label="Delete this workflow">
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="red"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteError(null);
                          setWorkflowToDelete(workflow);
                        }}
                        aria-label={`Delete workflow ${workflow.name}`}
                      >
                        <IconTrash size={18} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                  <Badge size="xs" variant="outline" color="gray">
                    {workflow.steps.length} steps
                  </Badge>
                </Group>
              </UnstyledButton>
            ))
          )}
        </Stack>
      </ScrollArea>

      {selectedWorkflow && (
        <Card withBorder p="sm" bg="gray.0">
          <Group gap="xs">
            <Text size="sm" fw={500}>
              Selected:
            </Text>
            <Badge
              variant="light"
              color={currentSource === 'own' ? 'blue' : 'green'}
            >
              {selectedWorkflow.name}
            </Badge>
          </Group>
        </Card>
      )}

      {/* Unpublish confirmation modal (simple, no type-to-confirm — reversible) */}
      <Modal
        opened={workflowToUnpublish !== null}
        onClose={() => {
          if (!isUnpublishing) {
            setWorkflowToUnpublish(null);
            setUnpublishError(null);
          }
        }}
        title={
          <Group gap="xs">
            <IconWorldOff size={20} color="var(--mantine-color-gray-7)" />
            <Text fw={600}>Unpublish workflow?</Text>
          </Group>
        }
        centered
        size="md"
      >
        <Stack gap="md">
          <Text size="sm">
            "<Text span fw={600}>{workflowToUnpublish?.name}</Text>" will be
            removed from Public Workflows and become visible only to you.
          </Text>
          <Text size="xs" c="dimmed">
            This is a separate public copy created when you published your workflow.
            Unpublishing will NOT delete it - it will just change from being visible
            to everyone in your organization to being visible only to you. Your original
            private workflow is unaffected. Any pipelines already running or completed
            from this copy are unaffected. You can republish it at any time.
          </Text>
          {unpublishError && (
            <Text size="sm" c="red">
              {unpublishError}
            </Text>
          )}
          <Group justify="flex-end" gap="sm">
            <Button
              variant="default"
              onClick={() => {
                setWorkflowToUnpublish(null);
                setUnpublishError(null);
              }}
              disabled={isUnpublishing}
            >
              Cancel
            </Button>
            <Button
              color="gray"
              onClick={handleConfirmUnpublish}
              loading={isUnpublishing}
              leftSection={<IconWorldOff size={16} />}
            >
              Unpublish
            </Button>
          </Group>
        </Stack>
      </Modal>


      {/* Delete confirmation modal */}
      <Modal
        opened={workflowToDelete !== null}
        onClose={() => {
          if (!isDeleting) {
            setWorkflowToDelete(null);
            setDeleteError(null);
          }
        }}
        title={
          <Group gap="xs">
            <IconAlertTriangle size={20} color="var(--mantine-color-red-6)" />
            <Text fw={600}>Delete workflow?</Text>
          </Group>
        }
        centered
        size="md"
      >
        <Stack gap="md">
          <Text size="sm">
            Are you sure you want to delete{' '}
            <Text span fw={600}>
              “{workflowToDelete?.name}”
            </Text>
            ? This action cannot be undone.
          </Text>
          {workflowToDelete && (() => {
            const publicCopy = findLikelyPublicCopy(workflowToDelete);
            if (!publicCopy) return null;
            return (
              <Card withBorder p="sm" bg="yellow.0" style={{ borderColor: 'var(--mantine-color-yellow-4)' }}>
                <Group gap="xs" wrap="nowrap" align="flex-start">
                  <IconAlertTriangle size={18} color="var(--mantine-color-yellow-7)" style={{ flexShrink: 0, marginTop: 2 }} />
                  <Stack gap={4}>
                    <Text size="sm" fw={600}>
                      A public copy exists and will NOT be removed.
                    </Text>
                    <Text size="xs">
                      You also own a public workflow named{' '}
                      <Text span fw={600}>“{publicCopy.name}”</Text>, which
                      appears to be a copy of this one. Public copies are
                      separate workflows — deleting this private version will
                      <Text span fw={600}> not </Text>
                      remove it from the Public Workflows list.
                    </Text>
                    <Text size="xs">
                      To remove it from Public Workflows, open{' '}
                      <Text span fw={600}>“{publicCopy.name}”</Text> and
                      click the unpublish button (globe-off icon) first.
                    </Text>
                  </Stack>
                </Group>
              </Card>
            );
          })()}
          {deleteError && (
            <Text size="sm" c="red">
              {deleteError}
            </Text>
          )}
          <Group justify="flex-end" gap="sm">
            <Button
              variant="default"
              onClick={() => {
                setWorkflowToDelete(null);
                setDeleteError(null);
              }}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              color="red"
              onClick={handleConfirmDelete}
              loading={isDeleting}
              leftSection={<IconTrash size={16} />}
            >
              Delete
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
