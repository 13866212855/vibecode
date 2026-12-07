export interface SkillFileEntry {
  path: string;
  size: number;
}

export interface AgentSkillSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  isBuiltIn?: boolean;
  instructionLength: number;
  fileCount: number;
  files: SkillFileEntry[];
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface AgentSkillDetail extends AgentSkillSummary {
  instructions: string;
  references: Array<{ path: string; content: string }>;
}

export interface ParsedSkillDraft {
  slug: string;
  name: string;
  description: string;
  category: string;
  instructions: string;
  references: Array<{ path: string; content: string }>;
  files: SkillFileEntry[];
  skippedFiles: string[];
  warnings: string[];
}
