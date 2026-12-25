import type {
  AttemptFeedback,
  MathDifficulty,
  MathSolution,
  PracticeProblem,
} from '../types';

const HISTORY_KEY = 'proofdesk_history_v1';
const PRACTICE_STATS_KEY = 'proofdesk_practice_stats_v1';

export interface PracticeStats {
  solvedCount: number;
  streak: number;
  lastSolvedAt: string | null;
}

export function loadHistory(): MathSolution[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(items: MathSolution[]): void {
  try {
    // Strip large image data URLs before persisting to keep localStorage fast and within quota
    const compact = items.slice(0, 40).map(({ imagePreview, ...rest }) => ({
      ...rest,
      hasImage: Boolean(rest.hasImage || imagePreview),
    }));
    localStorage.setItem(HISTORY_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadPracticeStats(): PracticeStats {
  try {
    const raw = localStorage.getItem(PRACTICE_STATS_KEY);
    if (!raw) return { solvedCount: 0, streak: 0, lastSolvedAt: null };
    const parsed = JSON.parse(raw);
    return {
      solvedCount: Number(parsed.solvedCount) || 0,
      streak: Number(parsed.streak) || 0,
      lastSolvedAt: typeof parsed.lastSolvedAt === 'string' ? parsed.lastSolvedAt : null,
    };
  } catch {
    return { solvedCount: 0, streak: 0, lastSolvedAt: null };
  }
}

export function savePracticeStats(stats: PracticeStats): void {
  try {
    localStorage.setItem(PRACTICE_STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${response.status})`);
  }
  return data as T;
}

export async function solveMathProblem(payload: {
  problem: string;
  imageData?: string;
  imageMimeType?: string;
  imagePreview?: string;
}): Promise<MathSolution> {
  const raw = await postJson<Omit<MathSolution, 'id' | 'createdAt' | 'originalInput'>>('/api/solve', {
    problem: payload.problem,
    imageData: payload.imageData,
    imageMimeType: payload.imageMimeType,
  });

  return {
    ...raw,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    originalInput: payload.problem.trim() || 'Image problem',
    hasImage: Boolean(payload.imageData),
    imagePreview: payload.imagePreview,
  };
}

export async function checkStudentAttempt(payload: {
  problem: string;
  expectedAnswer: string;
  studentAttempt: string;
}): Promise<AttemptFeedback> {
  return postJson<AttemptFeedback>('/api/check-attempt', payload);
}

export async function generatePracticeProblem(payload: {
  topic: string;
  difficulty: MathDifficulty;
  referenceProblem?: string;
}): Promise<PracticeProblem> {
  const raw = await postJson<Omit<PracticeProblem, 'id'>>('/api/practice', payload);
  return {
    ...raw,
    id: crypto.randomUUID(),
  };
}

export async function askFollowUpQuestion(payload: {
  problem: string;
  question: string;
  stepHeading?: string;
  stepLatex?: string;
  stepExplanation?: string;
}): Promise<{ explanation: string; latex: string }> {
  return postJson<{ explanation: string; latex: string }>('/api/followup', payload);
}
