import type { MathTopic } from '../types';

export interface StarterExample {
  label: string;
  topic: MathTopic;
  expression: string;
}

export const STARTER_EXAMPLES: StarterExample[] = [
  {
    label: 'Quadratic roots',
    topic: 'Algebra',
    expression: 'Solve 2x^2 - 7x + 3 = 0 by factoring and verify both roots.',
  },
  {
    label: 'Definite integral',
    topic: 'Calculus',
    expression: 'Evaluate the definite integral of (x^2 - 2x + 3) dx from x = 0 to x = 3.',
  },
  {
    label: 'Derivative & tangent',
    topic: 'Calculus',
    expression: 'Find the derivative of f(x) = x^3 - 3x + 2 and the equation of the tangent line at x = 2.',
  },
  {
    label: 'Trig identity',
    topic: 'Trigonometry',
    expression: 'Solve 2sin(x) - 1 = 0 for 0 <= x < 2pi.',
  },
  {
    label: 'Linear system',
    topic: 'Algebra',
    expression: 'Solve the system: 3x + 2y = 12 and x - y = 1.',
  },
  {
    label: 'Word problem',
    topic: 'Probability',
    expression: 'A bag has 4 red marbles, 5 blue marbles, and 3 green marbles. If two are drawn without replacement, what is the probability both are blue?',
  },
];

export const MATH_SYMBOLS: Array<{ display: string; insert: string; title: string }> = [
  { display: 'x²', insert: '^2', title: 'Squared' },
  { display: 'xⁿ', insert: '^', title: 'Exponent' },
  { display: '√', insert: 'sqrt()', title: 'Square root' },
  { display: 'π', insert: 'pi', title: 'Pi' },
  { display: '∫', insert: 'integral of ', title: 'Integral' },
  { display: 'd/dx', insert: 'd/dx of ', title: 'Derivative' },
  { display: 'lim', insert: 'lim x->0 of ', title: 'Limit' },
  { display: '∑', insert: 'sum from n=1 to 10 of ', title: 'Summation' },
  { display: '≤', insert: ' <= ', title: 'Less than or equal' },
  { display: '≥', insert: ' >= ', title: 'Greater than or equal' },
  { display: '∞', insert: 'infinity', title: 'Infinity' },
  { display: 'sin', insert: 'sin()', title: 'Sine' },
  { display: 'cos', insert: 'cos()', title: 'Cosine' },
  { display: 'ln', insert: 'ln()', title: 'Natural log' },
];

export const PRACTICE_TOPICS: MathTopic[] = [
  'Algebra',
  'Calculus',
  'Geometry',
  'Trigonometry',
  'Linear Algebra',
  'Probability',
  'Statistics',
  'Number Theory',
];

export const GRAPH_COLORS = ['#1D4ED8', '#047857', '#B45309', '#7C3AED'];

export interface GraphPreset {
  name: string;
  expressions: Array<{ expression: string; label: string }>;
  domainMinX: number;
  domainMaxX: number;
}

export const GRAPH_PRESETS: GraphPreset[] = [
  {
    name: 'Parabola & Line',
    expressions: [
      { expression: 'x^2 - 4*x + 3', label: 'f(x)' },
      { expression: 'x - 1', label: 'g(x)' },
    ],
    domainMinX: -2,
    domainMaxX: 6,
  },
  {
    name: 'Cubic Curve',
    expressions: [{ expression: 'x^3 - 3*x + 1', label: 'f(x)' }],
    domainMinX: -3.5,
    domainMaxX: 3.5,
  },
  {
    name: 'Sine & Cosine',
    expressions: [
      { expression: 'sin(x)', label: 'sin(x)' },
      { expression: 'cos(x)', label: 'cos(x)' },
    ],
    domainMinX: -7,
    domainMaxX: 7,
  },
  {
    name: 'Damped Wave',
    expressions: [{ expression: 'exp(-0.2*x)*sin(2*x)', label: 'f(x)' }],
    domainMinX: -1,
    domainMaxX: 10,
  },
];
