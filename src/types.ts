export type AppView = 'solver' | 'grapher' | 'practice' | 'history';

export type MathDifficulty = 'Foundational' | 'Intermediate' | 'Advanced';

export type MathTopic =
  | 'Algebra'
  | 'Calculus'
  | 'Geometry'
  | 'Trigonometry'
  | 'Linear Algebra'
  | 'Probability'
  | 'Statistics'
  | 'Number Theory';

export interface SolutionStep {
  stepNumber: number;
  heading: string;
  explanation: string;
  latex: string;
  hint: string;
  commonMistake: string;
}

export interface KeyConcept {
  name: string;
  formulaLatex: string;
  summary: string;
}

export interface GraphKeyPoint {
  x: number;
  y: number;
  label: string;
}

export interface GraphFunctionSpec {
  expression: string;
  label: string;
  color?: string;
}

export interface GraphConfig {
  plottable: boolean;
  domainMinX: number;
  domainMaxX: number;
  functions: GraphFunctionSpec[];
  keyPoints: GraphKeyPoint[];
}

export interface MathSolution {
  id: string;
  createdAt: string;
  originalInput: string;
  hasImage?: boolean;
  imagePreview?: string;
  title: string;
  normalizedProblemLatex: string;
  topic: string;
  difficulty: MathDifficulty;
  finalAnswerLatex: string;
  finalAnswerPlain: string;
  steps: SolutionStep[];
  keyConcepts: KeyConcept[];
  verificationNote: string;
  graph?: GraphConfig;
}

export interface AttemptFeedback {
  status: 'correct' | 'partial' | 'incorrect';
  headline: string;
  feedback: string;
  firstIssueStep: string;
  nudgeLatex: string;
  correctedNextStepLatex: string;
}

export interface PracticeProblem {
  id: string;
  topic: string;
  difficulty: MathDifficulty;
  problemText: string;
  problemLatex: string;
  hint: string;
  finalAnswerLatex: string;
  finalAnswerPlain: string;
  steps: SolutionStep[];
}

export interface FollowUpMessage {
  id: string;
  role: 'student' | 'tutor';
  text: string;
  latex?: string;
  stepContext?: number;
}
