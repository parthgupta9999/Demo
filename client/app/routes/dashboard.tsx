import {
  Card,
  Container,
  Text,
  Tabs,
  Stack,
  Group,
  Button,
  TextInput,
  Divider,
  Loader,
  SegmentedControl,
  ActionIcon,
} from "@mantine/core";
import type { LoaderFunctionArgs } from "@remix-run/node";
import { useLoaderData, useNavigate, useRevalidator } from "@remix-run/react";
import type { RowData } from "~/components/PipelineLists/PipelineLists";
import { HeroSubTitle, HeroTitle } from "~/components/HeroTitle/HeroTitle";
import { IndexAppShell } from "~/components/IndexAppShell";
import { PipelineLists } from "~/components/PipelineLists/PipelineLists";
import { fetchAndReturnData, getC, getBaseURL, SubmitData } from "~/utils/utils";
import axios from "axios";
import { useState, useMemo, useEffect } from "react";
import { useCookies } from "react-cookie";
import {
  IconPlus,
  IconEdit,
  IconPlayerPlay,
  IconUser,
  IconUsers,
  IconCopy,
  IconAlertTriangle,
  IconRefresh,
} from "@tabler/icons-react";

import {
  StandaloneTools,
  WorkflowSelector,
  PipelinePreview,
} from "~/components/Dashboard";
import type { Workflow, WorkflowSourceTab } from "~/components/Dashboard";

type LoaderResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

interface DashboardLoaderData {
  pipelines: RowData[];
  ownWorkflowsResult: LoaderResult<Workflow[]>;
  sharedWorkflowsResult: LoaderResult<Workflow[]>;
}

export default function DashBoardPage() {
  const { pipelines, ownWorkflowsResult, sharedWorkflowsResult } =
    useLoaderData<DashboardLoaderData>();
  const [cookie] = useCookies(["token"]);
  const navigate = useNavigate();
  const revalidator = useRevalidator();

  const [ownWorkflows, setOwnWorkflows] = useState(ownWorkflowsResult.ok ? ownWorkflowsResult.data : []);
  const [sharedWorkflows, setSharedWorkflows] = useState(sharedWorkflowsResult.ok ? sharedWorkflowsResult.data : []);
  const [ownWorkflowsError, setOwnWorkflowsError] = useState<string | null>(ownWorkflowsResult.ok ? null : ownWorkflowsResult.error);
  const [sharedWorkflowsError, setSharedWorkflowsError] = useState<string | null>(sharedWorkflowsResult.ok ? null : sharedWorkflowsResult.error);

  const [activeWorkflowTab, setActiveWorkflowTab] =
    useState<WorkflowSourceTab>("own");

  // Auto-select most recent own workflow on mount
  const mostRecentOwnWorkflow = useMemo(() => {
    if (ownWorkflows.length === 0) return null;
    return [...ownWorkflows].sort((a, b) =>
      new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime()
    )[0];
  }, [ownWorkflows]);

  // Try to restore selection from sessionStorage, fall back to most recent
  const getInitialSelection = (): Workflow | null => {
    try {
      const stored = sessionStorage.getItem('harvest-selected-workflow-id');
      if (stored) {
        const workflow = ownWorkflows.find(w => String(w.id) === stored);
        if (workflow) {
          sessionStorage.setItem('harvest-selected-workflow-source', 'own');
          return workflow;
        }
      }
    } catch {
      // sessionStorage unavailable (private mode, etc.)
    }
    return mostRecentOwnWorkflow;
  };

  const [selectedWorkflow, setSelectedWorkflow] = useState<Workflow | null>(getInitialSelection());
  const [selectedWorkflowSource, setSelectedWorkflowSource] =
    useState<WorkflowSourceTab>("own");
  const [pipelineType, setPipelineType] = useState<"classification" | "detection">("classification");

  // Pipeline execution form state
  const [pipelineName, setPipelineName] = useState("");
  const [slurmAccount, setSlurmAccount] = useState("default");
  const [isExecuting, setIsExecuting] = useState(false);
  const [isForking, setIsForking] = useState(false);

  // Sync local state when loader re-runs (e.g., after retry)
  useEffect(() => {
    if (ownWorkflowsResult.ok) {
      setOwnWorkflows(ownWorkflowsResult.data);
      setOwnWorkflowsError(null);
    } else {
      setOwnWorkflowsError(ownWorkflowsResult.error);
    }
  }, [ownWorkflowsResult]);

  useEffect(() => {
    if (sharedWorkflowsResult.ok) {
      setSharedWorkflows(sharedWorkflowsResult.data);
      setSharedWorkflowsError(null);
    } else {
      setSharedWorkflowsError(sharedWorkflowsResult.error);
    }
  }, [sharedWorkflowsResult]);

  // If the currently-selected workflow disappears from its source list (e.g.
  // deleted from another tab, or unpublished while viewed on the Public tab),
  // fall back to most-recent-own so the Execute form doesn't target a ghost.
  useEffect(() => {
    if (!selectedWorkflow) return;
    const list = selectedWorkflowSource === 'own' ? ownWorkflows : sharedWorkflows;
    const stillExists = list.some((w) => w.id === selectedWorkflow.id);
    if (!stillExists) {
      setSelectedWorkflow(mostRecentOwnWorkflow);
      setSelectedWorkflowSource('own');
      try {
        sessionStorage.removeItem('harvest-selected-workflow-id');
        sessionStorage.removeItem('harvest-selected-workflow-source');
      } catch {
        // sessionStorage unavailable
      }
    }
  }, [ownWorkflows, sharedWorkflows, selectedWorkflow, selectedWorkflowSource, mostRecentOwnWorkflow]);

  const getToken = (): string => {
    return cookie["token"] || (cookie as Record<string, any>)["tapis-token"]?.["access_token"] || "";
  };

  // Maps workflow step_key to the first route the user should land on
  const STEP_KEY_TO_ROUTE: Record<string, string> = {
    dataC: "openpass",
    preprocess: "preprocessing/data-col",
    imgcrop: "preprocessing/img-crop",
    extractframe: "data-mov/extract-frames",
    training: "training/model-sel",
    inference: "inference/model-sel",
    // visualization: "visualization/heatmap",  // Old-harvest does not navigate to visualization after creation, falls through to overview
    object_detector: "object_detector/configure",
    classifier: "classifier/setup",
    user_watch: "watch/data-col",
    shapefile: "shapefile/generate",
  };

  const getFirstRoute = (stepKeys: string[]): string => {
    for (const key of stepKeys) {
      const route = STEP_KEY_TO_ROUTE[key];
      if (route) return route;
    }
    return "overview";
  };

  const handleExecutePipeline = async () => {
    if (!selectedWorkflow) return;
    if (!pipelineName.trim()) {
      alert("Please enter a pipeline name");
      return;
    }
    if (!slurmAccount.trim()) {
      alert("Please enter a Slurm account");
      return;
    }

    setIsExecuting(true);
    try {
      const res = await SubmitData(
        `/workflows/${selectedWorkflow.id}/execute`,
        { name: pipelineName, slurm: slurmAccount },
        getToken()
      );
      const { pipeid, step_keys } = res.data;
      if (pipeid) {
        const firstRoute = getFirstRoute(step_keys || []);
        navigate(`/pipeline/${pipeid}/${firstRoute}`);
      }
    } catch (err) {
      console.error("Failed to execute workflow:", err);
      // 403 on execute typically means the workflow is no longer accessible:
      // the owner unpublished it or deleted it since our list was loaded.
      // Give the user a clear explanation and refresh their workflow lists
      // so the stale entry is removed.
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 403) {
        alert(
          "This workflow is no longer available. Its owner may have unpublished or deleted it. Your workflow list will refresh now."
        );
        revalidator.revalidate();
      } else {
        alert("Failed to create job. Check console for details.");
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const handleForkWorkflow = async () => {
    if (!selectedWorkflow) return;
    const name = window.prompt(
      `Enter a name for your private copy of "${selectedWorkflow.name}":`,
      `${selectedWorkflow.name} (Copy)`
    );
    if (!name?.trim()) return;

    setIsForking(true);
    try {
      const res = await SubmitData(
        "/workflows",
        {
          name: name.trim(),
          description: selectedWorkflow.description,
          category: selectedWorkflow.category,
          is_shared: false,
          steps: selectedWorkflow.steps.map((s) => ({
            step_key: s.step_key,
            step_order: s.step_order,
            step_type: s.step_type,
            display_name: s.display_name,
            description: s.description,
          })),
        },
        getToken()
      );
      const newWorkflow = res.data;
      setOwnWorkflows((prev) => [newWorkflow, ...prev]);
      navigate(`/workflow-builder?id=${newWorkflow.id}`);
    } catch (err) {
      console.error("Failed to fork workflow:", err);
      alert("Failed to create a copy. Check console for details.");
    } finally {
      setIsForking(false);
    }
  };

  const handleCreateNew = () => {
    navigate("/workflow-builder");
  };

  const renderWorkflowDetails = (source: WorkflowSourceTab) => {
    if (!selectedWorkflow || selectedWorkflowSource !== source) {
      return null;
    }

    return (
      <>
        <Divider />

        <div>
          <Text size="sm" fw={500} mb="xs">
            Pipeline Steps
          </Text>
          <PipelinePreview steps={selectedWorkflow.steps} />
        </div>

        {source === "own" ? (
          <Card withBorder p="sm" bg="blue.0">
            <Group justify="space-between">
              <Text size="sm">
                Viewing: <strong>{selectedWorkflow.name}</strong>
              </Text>
              <Button
                size="xs"
                variant="light"
                color="blue"
                leftSection={<IconEdit size={14} />}
                onClick={() => navigate(`/workflow-builder?id=${selectedWorkflow.id}`)}
              >
                Edit
              </Button>
            </Group>
          </Card>
        ) : (
          <Card withBorder p="sm" bg="green.0">
            <Group justify="space-between">
              <Text size="sm">
                Viewing: <strong>{selectedWorkflow.name}</strong>
                {selectedWorkflow.owner_name && (
                  <Text span c="dimmed" size="xs"> by {selectedWorkflow.owner_name}</Text>
                )}
              </Text>
              <Button
                size="xs"
                variant="light"
                color="green"
                leftSection={<IconCopy size={14} />}
                onClick={handleForkWorkflow}
                loading={isForking}
              >
                Edit (Create Copy)
              </Button>
            </Group>
          </Card>
        )}


        <Divider />

        <div>
          <Text size="sm" fw={500} mb="xs">
            Execute Pipeline
          </Text>
          <Stack gap="sm">
            <TextInput
              label="Pipeline Name"
              placeholder="Enter pipeline name"
              required
              value={pipelineName}
              onChange={(e) => setPipelineName(e.currentTarget.value)}
            />
            <TextInput
              label="Slurm Account"
              placeholder="Enter Slurm account"
              required
              value={slurmAccount}
              onChange={(e) => setSlurmAccount(e.currentTarget.value)}
            />
            <Group justify="flex-end">
              <Button
                leftSection={
                  isExecuting ? <Loader size={14} /> : <IconPlayerPlay size={14} />
                }
                onClick={handleExecutePipeline}
                loading={isExecuting}
              >
                Create New Job
              </Button>
            </Group>
          </Stack>
        </div>
      </>
    );
  };



  return (
    <IndexAppShell>
      <div style={{ fontFamily: "system-ui, sans-serif", lineHeight: "1.8" }}>
        <Container size="md" mt="lg">
          <HeroTitle title="Dashboard" />

          {/* Standalone Tools Section */}
          <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
            <HeroSubTitle title="Standalone Tools" />
            <Text c="dimmed" mb="md">
              Quick access to individual utilities
            </Text>
            <StandaloneTools />
          </Card>

          {/* Workflow Builder Section */}
          <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
            <HeroSubTitle title="Workflow Builder" />
            <Text c="dimmed" mb="md">
              Load an existing workflow or create a new one
            </Text>
            <Button
              size="lg"
              color="blue"
              radius="md"
              fullWidth
              leftSection={<IconPlus size={20} />}
              mb="lg"
              onClick={handleCreateNew}
            >
              Create New
            </Button>

            <Tabs
              value={activeWorkflowTab}
              onChange={(value) => {
                // Just switch the visible tab; don't wipe the selected workflow.
                // Selection persists across tab switches so users can peek at
                // Shared and come back to their own selection intact.
                setActiveWorkflowTab(value as WorkflowSourceTab);
              }}
            >
              <Tabs.List grow>
                <Tabs.Tab value="own" leftSection={<IconUser size={16} />}>
                  Your Workflows
                </Tabs.Tab>
                <Tabs.Tab value="shared" leftSection={<IconUsers size={16} />}>
                  Public Workflows
                </Tabs.Tab>
              </Tabs.List>

              <Tabs.Panel value="own" pt="md">
                <Stack gap="md">
                  {ownWorkflowsError ? (
                    <Card withBorder p="md" bg="red.0">
                      <Group gap="sm" align="center">
                        <IconAlertTriangle size={20} color="#DC2626" />
                        <Text size="sm" c="red.9">
                          Couldn't load your workflows: {ownWorkflowsError}
                        </Text>
                        <ActionIcon
                          variant="light"
                          color="red"
                          size="sm"
                          onClick={() => revalidator.revalidate()}
                          loading={revalidator.state === 'loading'}
                        >
                          <IconRefresh size={16} />
                        </ActionIcon>
                      </Group>
                    </Card>
                  ) : (
                    <WorkflowSelector
                    ownWorkflows={ownWorkflows}
                    sharedWorkflows={sharedWorkflows}
                    selectedWorkflow={
                      selectedWorkflowSource === "own" ? selectedWorkflow : null
                    }
                    onSelectWorkflow={(workflow) => {
                      setSelectedWorkflow(workflow);
                      setSelectedWorkflowSource("own");
                      try {
                        sessionStorage.setItem('harvest-selected-workflow-id', String(workflow.id));
                        sessionStorage.setItem('harvest-selected-workflow-source', 'own');
                      } catch {
                        // sessionStorage unavailable
                      }
                    }}
                    onEditWorkflow={(workflow) => navigate(`/workflow-builder?id=${workflow.id}`)}
                    initialSource="own"
                    showSourceTabs={false}
                    onWorkflowUpdated={(newWorkflow) => {
                      setSharedWorkflows((prev) =>
                        prev.some((w) => w.id === newWorkflow.id)
                          ? prev
                          : [...prev, newWorkflow]
                      );
                      // Also add to ownWorkflows since the user owns the published copy
                      // This ensures the unpublish button appears immediately
                      setOwnWorkflows((prev) =>
                        prev.some((w) => w.id === newWorkflow.id)
                          ? prev
                          : [...prev, newWorkflow]
                      );
                    }}
                    onWorkflowDeleted={(deletedId) => {
                      setOwnWorkflows((prev) => prev.filter((w) => w.id !== deletedId));
                      if (selectedWorkflow?.id === deletedId) {
                        setSelectedWorkflow(null);
                        try {
                          const stored = sessionStorage.getItem('harvest-selected-workflow-id');
                          if (stored === String(deletedId)) {
                            sessionStorage.removeItem('harvest-selected-workflow-id');
                            sessionStorage.removeItem('harvest-selected-workflow-source');
                          }
                        } catch {
                          // sessionStorage unavailable
                        }
                      }
                      revalidator.revalidate();
                    }}
                    onWorkflowUnpublished={(unpublishedId) => {
                      // Workflow stays in the user's own list (still owned),
                      // but flips is_shared=false and disappears from the
                      // Public list.
                      setOwnWorkflows((prev) =>
                        prev.map((w) =>
                          w.id === unpublishedId ? { ...w, is_shared: false } : w,
                        ),
                      );
                      setSharedWorkflows((prev) =>
                        prev.filter((w) => w.id !== unpublishedId),
                      );
                      if (selectedWorkflow?.id === unpublishedId) {
                        setSelectedWorkflow((prev) =>
                          prev ? { ...prev, is_shared: false } : prev,
                        );
                      }
                      revalidator.revalidate();
                    }}
                  />
                  )}

                  {renderWorkflowDetails("own")}
                </Stack>
              </Tabs.Panel>

              <Tabs.Panel value="shared" pt="md">
                <Stack gap="md">
                  {sharedWorkflowsError ? (
                    <Card withBorder p="md" bg="red.0">
                      <Group gap="sm" align="center">
                        <IconAlertTriangle size={20} color="#DC2626" />
                        <Text size="sm" c="red.9">
                          Couldn't load shared workflows: {sharedWorkflowsError}
                        </Text>
                        <ActionIcon
                          variant="light"
                          color="red"
                          size="sm"
                          onClick={() => revalidator.revalidate()}
                          loading={revalidator.state === 'loading'}
                        >
                          <IconRefresh size={16} />
                        </ActionIcon>
                      </Group>
                    </Card>
                  ) : (
                    <WorkflowSelector
                    ownWorkflows={ownWorkflows}
                    sharedWorkflows={sharedWorkflows}
                    selectedWorkflow={
                      selectedWorkflowSource === "shared" ? selectedWorkflow : null
                    }
                    onSelectWorkflow={(workflow) => {
                      setSelectedWorkflow(workflow);
                      setSelectedWorkflowSource("shared");
                    }}
                    initialSource="shared"
                    showSourceTabs={false}
                    onWorkflowUnpublished={(unpublishedId) => {
                      // Same handling as own tab: flip is_shared on ownWorkflows,
                      // remove from sharedWorkflows. Selection ghost-guard
                      // effect above will fall back if this was selected.
                      setOwnWorkflows((prev) =>
                        prev.map((w) =>
                          w.id === unpublishedId ? { ...w, is_shared: false } : w,
                        ),
                      );
                      setSharedWorkflows((prev) =>
                        prev.filter((w) => w.id !== unpublishedId),
                      );
                      revalidator.revalidate();
                    }}
                  />
                  )}

                  {renderWorkflowDetails("shared")}
                </Stack>
              </Tabs.Panel>
            </Tabs>
          </Card>

          {/* Existing Job List */}
          <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
            <HeroSubTitle title="Job List" />
            <Text c="dimmed" mb="md">
              View and manage your existing jobs
            </Text>
            <SegmentedControl
              value={pipelineType}
              onChange={(v) => setPipelineType(v as "classification" | "detection")}
              data={[
                { value: "classification", label: "Harvest" },
                { value: "detection", label: "Smart Labeler" },
              ]}
              fullWidth
              mb="md"
            />
            <PipelineLists pipes={pipelines} objectDetection={pipelineType === "detection"} />
          </Card>
        </Container>
      </div>
    </IndexAppShell>
  );
}

export async function loader({ request }: LoaderFunctionArgs) {
  const token = getC(request.headers.get("Cookie"));
  console.log('DEBUG: Dashboard loader called with token:', token ? 'present' : 'missing');

  const toOk = <T,>(data: T): LoaderResult<T> => ({ ok: true as const, data });
  const toErr = (err: unknown): LoaderResult<never> => ({ ok: false, error: String(err) });

  const [pipelines, ownWorkflowsResult, sharedWorkflowsResult] = await Promise.all([
    fetchAndReturnData("/pipelines", token),
    fetchAndReturnData("/workflows", token).then(toOk).catch(toErr),
    fetchAndReturnData("/workflows/shared", token).then(toOk).catch(toErr),
  ]);

  console.log('DEBUG: Dashboard loader results:');
  console.log('  - pipelines count:', pipelines?.length || 0);
  console.log('  - ownWorkflowsResult:', ownWorkflowsResult.ok ? `${ownWorkflowsResult.data.length} items` : `error: ${ownWorkflowsResult.error}`);
  console.log('  - sharedWorkflowsResult:', sharedWorkflowsResult.ok ? `${sharedWorkflowsResult.data.length} items` : `error: ${sharedWorkflowsResult.error}`);
  console.log('  - ownWorkflows:', ownWorkflowsResult.ok ? ownWorkflowsResult.data : 'error');

  return { pipelines, ownWorkflowsResult, sharedWorkflowsResult };
}
