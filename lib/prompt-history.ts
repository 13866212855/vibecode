export interface ProjectPromptStep {
  step: number;
  prompt: string;
  assistantNote?: string;
  screenshotFile?: string;
  createdAt: number;
  codeLength?: number;
}

export interface PromptStepCapture {
  id: string;
  step: number;
  prompt: string;
  assistantNote: string;
  screenshotDataUrl?: string;
  previewUrl?: string;
  existingScreenshotUrl?: string;
  existingScreenshotFile?: string;
  stepHtml?: string;
  codeLength?: number;
  createdAt: number;
}
