export type CodeStylePref = 'compact' | 'modular' | 'experimental';
export type CommentLevelPref = 'minimal' | 'standard' | 'tutorial';
export type PreferredRuntimePref = 'auto' | 'canvas2d' | 'svg' | 'dom';
export type CanvasThemePref = 'follow_ui' | 'dark' | 'light';
export type EnhanceStrengthPref = 'standard' | 'minimal' | 'teaching';
export type MentorTonePref = 'concise' | 'socratic' | 'explanatory';
export type UiDensityPref = 'compact' | 'normal' | 'comfortable';
export type UiThemePref = 'dark' | 'light';

export interface UserAgentSettings {
  creation: {
    codeStyle: CodeStylePref;
    commentLevel: CommentLevelPref;
    preferredRuntime: PreferredRuntimePref;
    canvasTheme: CanvasThemePref;
  };
  sandbox: {
    autoPlaySfx: boolean;
    enhancedTouch: boolean;
    autoPreviewOnFinish: boolean;
    autoCaptureScreenshots: boolean;
  };
  promptMode: {
    enhanceStrength: EnhanceStrengthPref;
    mentorTone: MentorTonePref;
    autoFixHints: boolean;
    autoFixLoop: boolean;
  };
  skills: {
    defaultSkillIds: string[];
    pinnedSkillIds: string[];
  };
  appearance: {
    theme: UiThemePref;
    uiDensity: UiDensityPref;
  };
}

export const DEFAULT_USER_AGENT_SETTINGS: UserAgentSettings = {
  creation: {
    codeStyle: 'compact',
    commentLevel: 'standard',
    preferredRuntime: 'auto',
    canvasTheme: 'dark',
  },
  sandbox: {
    autoPlaySfx: true,
    enhancedTouch: true,
    autoPreviewOnFinish: true,
    autoCaptureScreenshots: true,
  },
  promptMode: {
    enhanceStrength: 'standard',
    mentorTone: 'concise',
    autoFixHints: true,
    autoFixLoop: false,
  },
  skills: {
    defaultSkillIds: [],
    pinnedSkillIds: [],
  },
  appearance: {
    theme: 'dark',
    uiDensity: 'normal',
  },
};

const CODE_STYLES = new Set<CodeStylePref>(['compact', 'modular', 'experimental']);
const COMMENT_LEVELS = new Set<CommentLevelPref>(['minimal', 'standard', 'tutorial']);
const RUNTIMES = new Set<PreferredRuntimePref>(['auto', 'canvas2d', 'svg', 'dom']);
const CANVAS_THEMES = new Set<CanvasThemePref>(['follow_ui', 'dark', 'light']);
const ENHANCE_STRENGTHS = new Set<EnhanceStrengthPref>(['standard', 'minimal', 'teaching']);
const MENTOR_TONES = new Set<MentorTonePref>(['concise', 'socratic', 'explanatory']);
const UI_DENSITIES = new Set<UiDensityPref>(['compact', 'normal', 'comfortable']);
const UI_THEMES = new Set<UiThemePref>(['dark', 'light']);

function sanitizeIdArray(raw: unknown, max = 20): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!/^[a-zA-Z0-9_-]{3,64}$/.test(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= max) break;
  }
  return out;
}

export function sanitizeUserAgentSettings(
  raw: unknown,
  fallback: UserAgentSettings = DEFAULT_USER_AGENT_SETTINGS
): UserAgentSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const creation = obj.creation && typeof obj.creation === 'object' ? (obj.creation as Record<string, unknown>) : {};
  const sandbox = obj.sandbox && typeof obj.sandbox === 'object' ? (obj.sandbox as Record<string, unknown>) : {};
  const promptMode = obj.promptMode && typeof obj.promptMode === 'object' ? (obj.promptMode as Record<string, unknown>) : {};
  const skills = obj.skills && typeof obj.skills === 'object' ? (obj.skills as Record<string, unknown>) : {};
  const appearance = obj.appearance && typeof obj.appearance === 'object' ? (obj.appearance as Record<string, unknown>) : {};

  return {
    creation: {
      codeStyle: CODE_STYLES.has(creation.codeStyle as CodeStylePref)
        ? (creation.codeStyle as CodeStylePref)
        : fallback.creation.codeStyle,
      commentLevel: COMMENT_LEVELS.has(creation.commentLevel as CommentLevelPref)
        ? (creation.commentLevel as CommentLevelPref)
        : fallback.creation.commentLevel,
      preferredRuntime: RUNTIMES.has(creation.preferredRuntime as PreferredRuntimePref)
        ? (creation.preferredRuntime as PreferredRuntimePref)
        : fallback.creation.preferredRuntime,
      canvasTheme: CANVAS_THEMES.has(creation.canvasTheme as CanvasThemePref)
        ? (creation.canvasTheme as CanvasThemePref)
        : fallback.creation.canvasTheme,
    },
    sandbox: {
      autoPlaySfx:
        typeof sandbox.autoPlaySfx === 'boolean' ? sandbox.autoPlaySfx : fallback.sandbox.autoPlaySfx,
      enhancedTouch:
        typeof sandbox.enhancedTouch === 'boolean' ? sandbox.enhancedTouch : fallback.sandbox.enhancedTouch,
      autoPreviewOnFinish:
        typeof sandbox.autoPreviewOnFinish === 'boolean'
          ? sandbox.autoPreviewOnFinish
          : fallback.sandbox.autoPreviewOnFinish,
      autoCaptureScreenshots:
        typeof sandbox.autoCaptureScreenshots === 'boolean'
          ? sandbox.autoCaptureScreenshots
          : fallback.sandbox.autoCaptureScreenshots,
    },
    promptMode: {
      enhanceStrength: ENHANCE_STRENGTHS.has(promptMode.enhanceStrength as EnhanceStrengthPref)
        ? (promptMode.enhanceStrength as EnhanceStrengthPref)
        : fallback.promptMode.enhanceStrength,
      mentorTone: MENTOR_TONES.has(promptMode.mentorTone as MentorTonePref)
        ? (promptMode.mentorTone as MentorTonePref)
        : fallback.promptMode.mentorTone,
      autoFixHints:
        typeof promptMode.autoFixHints === 'boolean'
          ? promptMode.autoFixHints
          : fallback.promptMode.autoFixHints,
      autoFixLoop:
        typeof promptMode.autoFixLoop === 'boolean'
          ? promptMode.autoFixLoop
          : fallback.promptMode.autoFixLoop,
    },
    skills: {
      defaultSkillIds:
        'defaultSkillIds' in skills ? sanitizeIdArray(skills.defaultSkillIds) : [...fallback.skills.defaultSkillIds],
      pinnedSkillIds:
        'pinnedSkillIds' in skills ? sanitizeIdArray(skills.pinnedSkillIds) : [...fallback.skills.pinnedSkillIds],
    },
    appearance: {
      theme: UI_THEMES.has(appearance.theme as UiThemePref)
        ? (appearance.theme as UiThemePref)
        : fallback.appearance.theme,
      uiDensity: UI_DENSITIES.has(appearance.uiDensity as UiDensityPref)
        ? (appearance.uiDensity as UiDensityPref)
        : fallback.appearance.uiDensity,
    },
  };
}
