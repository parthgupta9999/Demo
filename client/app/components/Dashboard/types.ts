export interface WorkflowStep {
  id: number;
  workflowid: number;
  step_key: string;
  step_order: number;
  step_type: string;
  display_name: string;
  description: string;
}

export interface Workflow {
  id: number;
  name: string;
  description: string;
  category: string;
  owner: number | null;
  owner_name?: string;
  is_shared: boolean;
  created_at: string | null;
  updated_at: string | null;
  steps: WorkflowStep[];
}

export type WorkflowSourceTab = 'own' | 'shared';
