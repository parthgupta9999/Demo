// ── Types ──────────────────────────────────────────────────────────────────

export interface StepDefinition {
  id: string;        // unique within category, doubles as step_key for backend
  name: string;
  description: string;
  icon: string;      // @tabler/icons-react icon name (without "Icon" prefix)
}

export interface CategoryDefinition {
  id: string;
  name: string;
  color: string;
  icon: string;
  steps: StepDefinition[];
}

export interface StepInstance {
  instanceId: string;   // unique per canvas instance
  stepId: string;       // references StepDefinition.id
  categoryId: string;
  order: number;
}

export interface CategoryBlock {
  id: string;           // unique block ID
  categoryId: string;
  position: { x: number; y: number };
  steps: StepInstance[];
}

export interface Connection {
  id: string;
  sourceBlockId: string;
  sourceStepId: string;  // instanceId
  targetBlockId: string;
  targetStepId: string;  // instanceId
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface WorkflowMeta {
  name: string;
  description: string;
}

export interface WorkflowState {
  meta: WorkflowMeta;
  blocks: CategoryBlock[];
  connections: Connection[];
  viewport: Viewport;
  expandedCategory: string | null;
  checkedSteps: Record<string, Set<string>>;  // categoryId → set of stepIds
  activeConnection: {
    sourceBlockId: string;
    sourceStepId: string;
    mousePos: { x: number; y: number };
  } | null;
  selectedConnectionId: string | null;
  selectedBlockId: string | null;
  cleanSnapshot: string;  // Serialized state snapshot for dirty tracking
  history: { blocks: CategoryBlock[]; connections: Connection[] }[];
  historyIndex: number;
}

// ── Category definitions aligned with backend step_keys ────────────────────

export const CATEGORIES: CategoryDefinition[] = [
  {
    id: 'data-watch',
    name: 'Data Watch',
    color: '#EC4899',
    icon: 'IconEye',
    steps: [
      { id: 'user_watch', name: 'User Data Watch', description: 'Watch for new user data and trigger pipeline execution', icon: 'IconEye' },
    ],
  },
  {
    id: 'data-collection',
    name: 'Data Collection',
    color: '#3B82F6',
    icon: 'IconDatabase',
    steps: [
      { id: 'dataC', name: 'OpenPass', description: 'Access and collect data using OpenPass system (was Preprocessing Data Collection checkbox in old Harvest UI)', icon: 'IconKey' },
      { id: 'extractframe', name: 'Extract Frames', description: 'Extract frames from video data for analysis (was Data Movement checkbox in old Harvest UI)', icon: 'IconMovie' },
    ],
  },
  {
    id: 'data-preprocessing',
    name: 'Data Preprocessing',
    color: '#8B5CF6',
    icon: 'IconSettings',
    steps: [
      { id: 'preprocess', name: 'Preprocess Dataset', description: 'Filter dataset by geographic region (shapefile), apply labels (CSV), and prepare for model training (was Data Preprocessing checkbox in old Harvest UI)', icon: 'IconUpload' },
      { id: 'imgcrop', name: 'Crop Images', description: 'Crop and resize images to prepare them for model input (was Preprocessing Crop Images checkbox in old Harvest UI)', icon: 'IconCrop' },
    ],
  },
  {
    id: 'training',
    name: 'Training',
    color: '#F59E0B',
    icon: 'IconBrain',
    steps: [
      { id: 'training', name: 'Model Training', description: 'Train machine-learning models on your agricultural data', icon: 'IconRocket' },
    ],
  },
  {
    id: 'inference',
    name: 'Inference',
    color: '#10B981',
    icon: 'IconWand',
    steps: [
      { id: 'inference', name: 'Model Inference', description: 'Run predictions on new data using a trained model', icon: 'IconPlayerPlay' },
    ],
  },
  {
    id: 'visualization',
    name: 'Visualization',
    color: '#06B6D4',
    icon: 'IconChartBar',
    steps: [
      { id: 'visualization', name: 'Visualize Results', description: 'Display results in a visual gallery and charts', icon: 'IconPhoto' },
    ],
  },
  {
    id: 'detection',
    name: 'Detection',
    color: '#EF4444',
    icon: 'IconFocus2',
    steps: [
      { id: 'object_detector', name: 'Object Detection', description: 'Detect objects with configurable classes', icon: 'IconScan' },
    ],
  },
  {
    id: 'classification',
    name: 'Classification',
    color: '#6366F1',
    icon: 'IconTags',
    steps: [
      { id: 'classifier', name: 'Object Classification', description: 'Classify images into categories with similarity scoring', icon: 'IconCategory' },
    ],
  },
  {
    id: 'shapefile',
    name: 'Shapefile Generation',
    color: '#84CC16',
    icon: 'IconMap',
    steps: [
      { id: 'shapefile', name: 'Shapefile Generation', description: 'Generate heatmaps and shapefiles from inference results', icon: 'IconMap' },
    ],
  },
];

// ── Constants ──────────────────────────────────────────────────────────────

export const BLOCK_WIDTH = 280;
export const STEP_HEIGHT = 56;
export const HEADER_HEIGHT = 52;
export const PORT_SIZE = 12;
export const GRID_SIZE = 20;
export const ARROW_GAP = 20;
export const BODY_PADDING = 8;
export const BLOCK_GAP = 40;
export const LAYOUT_OFFSET_X = 60;
export const LAYOUT_Y = 60;

export function getCategoryById(id: string): CategoryDefinition | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

export function getStepDef(categoryId: string, stepId: string): StepDefinition | undefined {
  return getCategoryById(categoryId)?.steps.find((s) => s.id === stepId);
}

/** Given a step_key (e.g. 'preprocess'), return the categoryId it belongs to. */
export function getCategoryForStep(stepKey: string): string | undefined {
  for (const cat of CATEGORIES) {
    if (cat.steps.some((s) => s.id === stepKey)) return cat.id;
  }
  return undefined;
}

export function uid(): string {
  return crypto.randomUUID();
}

/** Serialize workflow state for dirty checking. Returns a stable string representation. */
export function serializeForDirtyCheck(state: Pick<WorkflowState, 'meta' | 'blocks' | 'connections'>): string {
  // Sort blocks by categoryId for stable serialization
  const sortedBlocks = [...state.blocks].sort((a, b) => a.categoryId.localeCompare(b.categoryId));
  // Sort steps within each block by order
  const normalizedBlocks = sortedBlocks.map((block) => ({
    categoryId: block.categoryId,
    steps: [...block.steps].sort((a, b) => a.order - b.order),
  }));
  // Sort connections by id for stability
  const sortedConnections = [...state.connections].sort((a, b) => a.id.localeCompare(b.id));
  return JSON.stringify({
    meta: state.meta,
    blocks: normalizedBlocks,
    connections: sortedConnections,
  });
}
