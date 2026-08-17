import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams, useBlocker } from '@remix-run/react';
import { useCookies } from 'react-cookie';
import { Modal, Text, Group, Button, Stack, TextInput, Loader } from '@mantine/core';
import { IconCheck, IconAlertTriangle, IconX } from '@tabler/icons-react';
import { WorkflowProvider, useWorkflow } from './useWorkflowStore';
import { getStepDef, getCategoryForStep, uid } from './types';
import type { CategoryBlock } from './types';
import { getBaseURL, SubmitData } from '~/utils/utils';
import axios from 'axios';
import { EditorToolbar } from './EditorToolbar';
import { CategoryBar } from './CategoryBar';
import { Canvas } from './Canvas';
import classes from './WorkflowBuilder.module.css';

type ToastKind = 'success' | 'error';

/** Convert flat server steps into CategoryBlock[] for the canvas. */
function serverStepsToBlocks(
  steps: { step_key: string; step_order: number; step_type: string }[],
): CategoryBlock[] {
  const blockMap = new Map<string, CategoryBlock>();
  for (const s of steps) {
    const catId = getCategoryForStep(s.step_key) ?? s.step_type;
    if (!blockMap.has(catId)) {
      blockMap.set(catId, {
        id: uid(),
        categoryId: catId,
        position: { x: 0, y: 0 },
        steps: [],
      });
    }
    const block = blockMap.get(catId)!;
    block.steps.push({
      instanceId: uid(),
      stepId: s.step_key,
      categoryId: catId,
      order: block.steps.length,
    });
  }
  return Array.from(blockMap.values());
}

function WorkflowBuilderInner() {
  const {
    state, dispatch, undo, redo,
    isDirty, markClean, resetWorkflow, totalSteps, setMeta,
  } = useWorkflow();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editWorkflowId = searchParams.get('id');
  const [cookie] = useCookies(['token']);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    kind: ToastKind;
    action?: { label: string; onClick: () => void };
  } | null>(null);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveWorkflowName, setSaveWorkflowName] = useState('');
  const [saveWorkflowDesc, setSaveWorkflowDesc] = useState('');
  const [isSavingBeforeLeave, setIsSavingBeforeLeave] = useState(false);
  const [savedWorkflowId, setSavedWorkflowId] = useState<string | null>(null);

  const getToken = (): string => {
    return cookie['token'] || (cookie as Record<string, any>)["tapis-token"]?.["access_token"] || '';
  };
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  // ── Toast auto-dismiss (longer when action present so user can click it) ──
  useEffect(() => {
    if (!toast) return;
    const ms = toast.action ? 8000 : 4000;
    const t = setTimeout(() => setToast(null), ms);
    return () => clearTimeout(t);
  }, [toast]);

  // ── Load existing workflow when ?id= is present ─────────────────────────
  useEffect(() => {
    if (!editWorkflowId) return;
    const token = getToken();
    if (!token) return;

    let cancelled = false;
    setIsLoading(true);

    axios
      .get(`${getBaseURL()}/workflows/${editWorkflowId}`, {
        headers: { 'Tapis-Token': token },
      })
      .then((res) => {
        if (cancelled) return;
        const wf = res.data;
        const blocks = serverStepsToBlocks(wf.steps ?? []);
        dispatch({ type: 'LOAD_STATE', blocks, connections: [] });
        dispatch({ type: 'SET_META', name: wf.name, description: wf.description ?? '' });
        dispatch({ type: 'MARK_CLEAN' });
        setSavedWorkflowId(editWorkflowId);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load workflow:', err);
        setToast({ message: 'Failed to load workflow. Starting blank.', kind: 'error' });
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => { cancelled = true };
  }, [editWorkflowId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Warn on unsaved changes before leaving (full page unload) ─────────────
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // ── Block client-side navigation when dirty ───────────────────────────────
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && currentLocation.pathname !== nextLocation.pathname
  );

  // ── Ref to avoid stale closure in keyboard shortcuts ──────────────────
  const handleQuickSaveRef = useRef<() => void>(() => {});

  // ── Keyboard shortcuts ──────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const isMod = e.ctrlKey || e.metaKey;

      if (isMod && !e.shiftKey && e.key === 'z') {
        e.preventDefault();
        undo();
      }
      if (isMod && e.shiftKey && e.key === 'z') {
        e.preventDefault();
        redo();
      }
      if (isMod && e.key === 's') {
        e.preventDefault();
        handleQuickSaveRef.current();
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undo, redo]);

  // ── Build steps payload helper ────────────────────────────────────────
  const buildStepsPayload = useCallback(() => {
    const steps: { step_key: string; step_order: number; step_type: string; display_name: string; description: string }[] = [];
    let order = 1;
    for (const block of state.blocks) {
      for (const s of block.steps) {
        const def = getStepDef(block.categoryId, s.stepId);
        steps.push({
          step_key: s.stepId,
          step_order: order++,
          step_type: block.categoryId,
          display_name: def?.name ?? s.stepId,
          description: def?.description ?? '',
        });
      }
    }
    return steps;
  }, [totalSteps, state.meta]);

  // ── Save click → open name modal ──────────────────────────────────────
  const handleSaveClick = useCallback(() => {
    if (totalSteps === 0) {
      setToast({ message: 'Add at least one step before saving', kind: 'error' });
      return;
    }
    setSaveWorkflowName(state.meta.name === 'Untitled Workflow' ? '' : state.meta.name);
    setSaveWorkflowDesc(state.meta.description);
    setSaveModalOpen(true);
  }, [totalSteps, state.meta]);

  // ── Generic save function ───────────────────────────────────────────────
  const handleSaveOnly = useCallback(async () => {
    const name = saveWorkflowName.trim();
    if (!name) return;
    const token = getTokenRef.current();
    if (!token) {
      setToast({ message: 'Please log in to save workflows', kind: 'error' });
      return;
    }
    if (isSaving) return;

    setIsSaving(true);
    setSaveModalOpen(false);

    try {
      const payload = {
        name,
        description: saveWorkflowDesc,
        category: 'Custom',
        is_shared: false,
        steps: buildStepsPayload(),
      };

      let savedId: string | number | null = null;
      const workflowIdToUse = savedWorkflowId || editWorkflowId;
      if (workflowIdToUse) {
        await axios.put(
          `${getBaseURL()}/workflows/${workflowIdToUse}`,
          payload,
          { headers: { 'Tapis-Token': token } },
        );
        savedId = workflowIdToUse;
      } else {
        const res = await SubmitData('/workflows', payload, token);
        savedId = res?.data?.id ?? null;
        // Update state with the saved name and ID for new workflows
        if (savedId !== null) {
          setSavedWorkflowId(String(savedId));
          setMeta(name, saveWorkflowDesc);
        }
      }
      markClean();

      // If saving before leaving, proceed with navigation
      if (isSavingBeforeLeave && blocker) {
        blocker.proceed?.();
        setIsSavingBeforeLeave(false);
      }

      // Always set sessionStorage so dashboard preselects this workflow
      try {
        if (savedId !== null) {
          sessionStorage.setItem('harvest-selected-workflow-id', String(savedId));
          sessionStorage.setItem('harvest-selected-workflow-source', 'own');
        }
      } catch {
        // sessionStorage unavailable; dashboard will fall back to most-recent
      }

      // Toast with 'Go to Dashboard' action
      const goToDashboard = () => {
        navigate('/dashboard');
      };
      setToast({
        message: `Workflow "${name}" saved!`,
        kind: 'success',
        action: { label: 'Go to Dashboard', onClick: goToDashboard },
      });
      return true;
    } catch (err) {
      console.error('Failed to save workflow:', err);
      setToast({ message: 'Failed to save workflow. Check console for details.', kind: 'error' });
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [saveWorkflowName, saveWorkflowDesc, isSaving, buildStepsPayload, markClean, editWorkflowId, savedWorkflowId, navigate, isSavingBeforeLeave, blocker, setMeta]);

  // ── Quick save (Ctrl+S) ───────────────────────────────────────────────────
  const handleQuickSave = useCallback(() => {
    if (totalSteps === 0) {
      setToast({ message: 'Add at least one step before saving', kind: 'error' });
      return;
    }
    if (state.meta.name !== 'Untitled Workflow') {
      setSaveWorkflowName(state.meta.name);
      setSaveWorkflowDesc(state.meta.description);
      handleSaveOnly();
    } else {
      setSaveWorkflowName('');
      setSaveWorkflowDesc(state.meta.description);
      setSaveModalOpen(true);
    }
  }, [totalSteps, state.meta.name, state.meta.description, handleSaveOnly]);

  handleQuickSaveRef.current = handleQuickSave;

  // ── Save and leave (for navigation blocker) ───────────────────────────────
  const handleSaveAndLeave = useCallback(async () => {
    if (totalSteps === 0) {
      setToast({ message: 'Add at least one step before saving', kind: 'error' });
      return;
    }
    
    setIsSavingBeforeLeave(true);
    try {
      if (state.meta.name === 'Untitled Workflow') {
        // Need to prompt for name first
        setSaveWorkflowName('');
        setSaveWorkflowDesc(state.meta.description);
        setSaveModalOpen(true);
        // Don't reset isSavingBeforeLeave - we'll handle it after modal save
        return;
      }
      
      setSaveWorkflowName(state.meta.name);
      setSaveWorkflowDesc(state.meta.description);
      const saved = await handleSaveOnly();
      if (saved && blocker) {
        blocker.proceed?.();
      }
    } catch (err) {
      setToast({ message: 'Failed to save workflow', kind: 'error' });
    } finally {
      setIsSavingBeforeLeave(false);
    }
  }, [totalSteps, state.meta, handleSaveOnly, blocker]);

  // ── New Workflow ────────────────────────────────────────────────────────
  const handleNew = useCallback(() => {
    if (isDirty) {
      setConfirmNewOpen(true);
    } else {
      resetWorkflow();
      setSavedWorkflowId(null);
    }
  }, [isDirty, resetWorkflow]);

  const confirmNew = useCallback(() => {
    resetWorkflow();
    setSavedWorkflowId(null);
    setConfirmNewOpen(false);
  }, [resetWorkflow]);

  // ── Export ──────────────────────────────────────────────────────────────
  const handleExport = useCallback(() => {
    const data = {
      name: state.meta.name,
      description: state.meta.description,
      blocks: state.blocks,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.meta.name.replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setToast({ message: 'Workflow exported as JSON', kind: 'success' });
  }, [state]);

  // ── Demo: create complete pipeline & save ──────────────────────────────
  const handleDemoCreate = useCallback(async () => {
    const token = getTokenRef.current();
    if (!token) {
      setToast({ message: 'Please log in first', kind: 'error' });
      return;
    }
    setIsSaving(true);

    const demoSteps = [
      { step_key: 'user_watch',      step_order: 1, step_type: 'data-watch',         display_name: 'User Data Watch',       description: 'Watch for new user data and trigger pipeline execution' },
      { step_key: 'dataC',            step_order: 2, step_type: 'data-collection',    display_name: 'OpenPass',               description: 'Access and collect data using OpenPass system' },
      { step_key: 'preprocess',       step_order: 3, step_type: 'data-preprocessing', display_name: 'Preprocess Dataset',     description: 'Filter dataset by geographic region, apply labels, and prepare for model training' },
      { step_key: 'imgcrop',          step_order: 4, step_type: 'data-preprocessing', display_name: 'Crop Images',            description: 'Crop images to region of interest' },
      { step_key: 'extractframe',     step_order: 5, step_type: 'data-collection',    display_name: 'Extract Frames',         description: 'Extract frames from video data' },
      { step_key: 'training',         step_order: 6, step_type: 'training',            display_name: 'Model Training',         description: 'Train a model on preprocessed data' },
      { step_key: 'inference',        step_order: 7, step_type: 'inference',           display_name: 'Model Inference',        description: 'Run inference with the trained model' },
      { step_key: 'object_detector',  step_order: 8, step_type: 'detection',           display_name: 'Object Detection',      description: 'Detect objects with configurable classes' },
      { step_key: 'classifier',       step_order: 9, step_type: 'classification',      display_name: 'Object Classification',  description: 'Classify images into categories with similarity scoring' },
      { step_key: 'shapefile',        step_order: 10, step_type: 'shapefile',          display_name: 'Shapefile Generation',   description: 'Generate heatmaps and shapefiles from inference results' },
    ];

    try {
      const res = await SubmitData(
        '/workflows',
        {
          name: 'Complete Pipeline',
          description: 'A comprehensive workflow with every available step type for testing.',
          category: 'Demo',
          is_shared: false,
          steps: demoSteps,
        },
        token,
      );
      const demoWorkflowId = res?.data?.id ?? null;
      setToast({ message: 'Demo workflow created!', kind: 'success' });

      // Set sessionStorage so dashboard preselects the demo workflow
      if (demoWorkflowId !== null) {
        try {
          sessionStorage.setItem('harvest-selected-workflow-id', String(demoWorkflowId));
          sessionStorage.setItem('harvest-selected-workflow-source', 'own');
        } catch {
          // sessionStorage unavailable; dashboard will fall back to most-recent
        }
      }

      // Brief delay so the toast is visible, then navigate
      setTimeout(() => navigate('/dashboard'), 600);
    } catch (err) {
      console.error('Failed to create demo workflow:', err);
      setToast({ message: 'Failed to create demo workflow', kind: 'error' });
    } finally {
      setIsSaving(false);
    }
  }, [navigate]);

  return (
    <div className={classes.builderRoot}>
      <EditorToolbar
        onSave={handleQuickSave}
        onExport={handleExport}
        onNew={handleNew}
        onDemoCreate={handleDemoCreate}
        isSaving={isSaving}
      />

      {/* Loading overlay */}
      {isLoading && (
        <div className={classes.loadingOverlay}>
          <Loader size="lg" color="blue" />
          <Text size="sm" c="dimmed" mt="md">Loading workflow data…</Text>
        </div>
      )}
      <CategoryBar />
      <Canvas />

      {/* Toast notification */}
      {toast && (
        <div
          className={classes.toast}
          data-kind={toast.kind}
          role="status"
          aria-live="polite"
        >
          {toast.kind === 'success' ? (
            <IconCheck size={20} />
          ) : (
            <IconAlertTriangle size={20} />
          )}
          <Text size="md">{toast.message}</Text>
          {toast.action && (
            <Button
              size="sm"
              variant="white"
              color="dark"
              onClick={() => {
                toast.action!.onClick();
                setToast(null);
              }}
            >
              {toast.action.label}
            </Button>
          )}
          <button className={classes.toastClose} onClick={() => setToast(null)} aria-label="Dismiss">
            <IconX size={18} />
          </button>
        </div>
      )}

      {/* Save Workflow modal */}
      <Modal
        opened={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title="Save Workflow"
        centered
        size="md"
      >
        <Stack gap="md">
          <TextInput
            label="Workflow Name"
            placeholder="My ML Pipeline"
            value={saveWorkflowName}
            onChange={(e) => setSaveWorkflowName(e.currentTarget.value)}
            autoFocus
          />
          <TextInput
            label="Description (optional)"
            placeholder="What does this workflow do?"
            value={saveWorkflowDesc}
            onChange={(e) => setSaveWorkflowDesc(e.currentTarget.value)}
          />
          <Text size="xs" c="dimmed">
            {totalSteps} step(s) across {state.blocks.length} categories will be saved.
          </Text>
          <Group justify="flex-end" gap="sm">
            <Button variant="default" onClick={() => setSaveModalOpen(false)}>
              Cancel
            </Button>
            <Button
              color="green"
              onClick={handleSaveOnly}
              disabled={!saveWorkflowName.trim() || isSaving}
              loading={isSaving}
            >
              Save
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Confirm New Workflow modal */}
      <Modal
        opened={confirmNewOpen}
        onClose={() => setConfirmNewOpen(false)}
        title="Unsaved Changes"
        centered
        size="sm"
      >
        <Stack gap="md">
          <Text size="sm">
            You have unsaved changes. Starting a new workflow will discard them. Continue?
          </Text>
          <Group justify="flex-end" gap="sm">
            <Button variant="default" onClick={() => setConfirmNewOpen(false)}>
              Cancel
            </Button>
            <Button color="red" onClick={confirmNew}>
              Discard & Create New
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Leave confirmation modal for client-side navigation */}
      {blocker && (
        <Modal
          opened={blocker.state === 'blocked'}
          onClose={() => blocker.reset?.()}
          title="Unsaved Changes"
          centered
          size="lg"
        >
          <Stack gap="md">
            <Text size="sm">
              You have unsaved changes. What would you like to do?
            </Text>
            <Group justify="flex-end" gap="sm" wrap="nowrap">
              <Button
                variant="default"
                onClick={() => blocker.reset?.()}
                disabled={isSavingBeforeLeave}
              >
                Cancel
              </Button>
              <Button
                color="green"
                onClick={handleSaveAndLeave}
                loading={isSavingBeforeLeave}
                disabled={isSavingBeforeLeave}
              >
                Save and Leave
              </Button>
              <Button
                color="red"
                onClick={() => {
                  markClean();
                  blocker.proceed?.();
                }}
                disabled={isSavingBeforeLeave}
              >
                Discard Changes and Leave
              </Button>
            </Group>
          </Stack>
        </Modal>
      )}
    </div>
  );
}

export function WorkflowBuilder() {
  return (
    <WorkflowProvider>
      <WorkflowBuilderInner />
    </WorkflowProvider>
  );
}
