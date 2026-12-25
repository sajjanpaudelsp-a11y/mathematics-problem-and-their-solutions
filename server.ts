import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

const app = express();
app.use(express.json({ limit: '10mb' }));

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 500,
      message: 'API key is not configured. Please check the Secrets panel in Settings.',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 401,
      message: 'The Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'Unable to process the math request right now.',
  };
}

function parseJsonSafe<T>(text: string | undefined, fallbackMsg: string): T {
  const cleaned = (text ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  if (!cleaned) {
    throw new Error(fallbackMsg);
  }
  return JSON.parse(cleaned) as T;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

const SOLVE_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Short, descriptive title for the math problem (3-7 words).',
    },
    normalizedProblemLatex: {
      type: 'string',
      description: 'Clean LaTeX expression representing the exact problem statement (equations, fractions, integrals, etc.). No surrounding $$ delimiters.',
    },
    topic: {
      type: 'string',
      description: 'Primary math branch: Algebra, Calculus, Geometry, Trigonometry, Linear Algebra, Probability, Statistics, or Number Theory.',
    },
    difficulty: {
      type: 'string',
      enum: ['Foundational', 'Intermediate', 'Advanced'],
    },
    finalAnswerLatex: {
      type: 'string',
      description: 'Clean LaTeX string for the exact final answer (without surrounding $$ delimiters).',
    },
    finalAnswerPlain: {
      type: 'string',
      description: 'Readable plain-text version of the final answer.',
    },
    verificationNote: {
      type: 'string',
      description: 'One concise sentence showing how the student can double-check this answer (e.g., substitute back, check boundary values, or verify units).',
    },
    steps: {
      type: 'array',
      description: 'Ordered, pedagogical step-by-step derivation (3 to 7 crisp steps).',
      items: {
        type: 'object',
        properties: {
          stepNumber: { type: 'integer' },
          heading: { type: 'string', description: 'Short action heading for this step (e.g., Move constant terms).' },
          explanation: { type: 'string', description: 'Clear plain-English explanation of why we take this step.' },
          latex: { type: 'string', description: 'Valid KaTeX LaTeX showing the math state after this step (no surrounding $$ delimiters).' },
          hint: { type: 'string', description: 'A gentle nudge a student could read BEFORE seeing this step.' },
          commonMistake: { type: 'string', description: 'One frequent pitfall students make at this step.' },
        },
        required: ['stepNumber', 'heading', 'explanation', 'latex', 'hint', 'commonMistake'],
      },
    },
    keyConcepts: {
      type: 'array',
      description: '1 to 3 foundational theorems, rules, or identities used.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          formulaLatex: { type: 'string', description: 'Clean LaTeX formula without $$ delimiters.' },
          summary: { type: 'string', description: 'One short sentence explaining how it applies here.' },
        },
        required: ['name', 'formulaLatex', 'summary'],
      },
    },
    graph: {
      type: 'object',
      description: 'Set plottable=true if this problem involves single-variable function(s) of x that can be plotted on an xy-plane (polynomials, trig, exp, log, rational, equations rearranged as y=f(x), derivatives/integrals).',
      properties: {
        plottable: { type: 'boolean' },
        domainMinX: { type: 'number' },
        domainMaxX: { type: 'number' },
        functions: {
          type: 'array',
          description: 'Up to 3 functions expressed in plain calculator syntax using variable x, +, -, *, /, ^, sin(), cos(), tan(), sqrt(), abs(), ln(), log(), exp(), pi, e.',
          items: {
            type: 'object',
            properties: {
              expression: { type: 'string' },
              label: { type: 'string' },
            },
            required: ['expression', 'label'],
          },
        },
        keyPoints: {
          type: 'array',
          description: 'Up to 5 notable points such as roots, intercepts, vertices, or intersections.',
          items: {
            type: 'object',
            properties: {
              x: { type: 'number' },
              y: { type: 'number' },
              label: { type: 'string' },
            },
            required: ['x', 'y', 'label'],
          },
        },
      },
      required: ['plottable', 'domainMinX', 'domainMaxX', 'functions', 'keyPoints'],
    },
  },
  required: [
    'title',
    'normalizedProblemLatex',
    'topic',
    'difficulty',
    'finalAnswerLatex',
    'finalAnswerPlain',
    'verificationNote',
    'steps',
    'keyConcepts',
    'graph',
  ],
};

app.post('/api/solve', async (req: Request, res: Response) => {
  try {
    const { problem, imageData, imageMimeType } = req.body ?? {};
    const problemText = typeof problem === 'string' ? problem.trim() : '';
    const hasImage = typeof imageData === 'string' && imageData.length > 0;

    if (!problemText && !hasImage) {
      res.status(400).json({ error: 'Please enter a math problem or attach an image.' });
      return;
    }

    if (problemText.length > 4000) {
      res.status(400).json({ error: 'Problem text is too long. Please keep it under 4,000 characters.' });
      return;
    }

    if (hasImage) {
      if (typeof imageMimeType !== 'string' || !ALLOWED_IMAGE_TYPES.has(imageMimeType)) {
        res.status(400).json({ error: 'Unsupported image type. Use PNG, JPEG, WebP, or GIF.' });
        return;
      }
      if (imageData.length > 7_500_000) {
        res.status(400).json({ error: 'Image is too large. Please upload an image smaller than 5 MB.' });
        return;
      }
    }

    const ai = getAiClient();
    const systemInstruction = `You are a patient, mathematically rigorous tutor helping a student learn how to solve a mathematics problem.
Always double-check every arithmetic operation, sign, factor, derivative, integral, and boundary condition before outputting your final JSON.
Write clean KaTeX-compatible LaTeX without wrapping strings in $ or $$. Use \\text{...} for short words inside LaTeX.
For graph.functions[].expression, use ONLY safe calculator notation in variable x (e.g. "x^2 - 4*x + 3", "sin(x)", "2*x + 1", "exp(-x)"). Never include "y=" or "f(x)=" inside expression. If the problem is not naturally plottable on a 2D xy-plane (like pure combinatorics or word-only logic), set graph.plottable to false and functions to [].
Always break solutions into clear, well-paced steps that build genuine understanding.`;

    const input = hasImage
      ? [
          {
            type: 'image' as const,
            mime_type: imageMimeType as string,
            data: imageData as string,
          },
          {
            type: 'text' as const,
            text: problemText
              ? `Read the math problem from this image and also follow this student note: ${problemText}`
              : 'Carefully transcribe and solve the mathematics problem shown in this image.',
          },
        ]
      : `Solve this mathematics problem step-by-step:\n\n${problemText}`;

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: systemInstruction,
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: SOLVE_SCHEMA,
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown>>(
      interaction.output_text,
      'The solver returned an empty response. Please try again.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

const CHECK_ATTEMPT_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['correct', 'partial', 'incorrect'] },
    headline: { type: 'string', description: 'Short supportive verdict (3-7 words).' },
    feedback: { type: 'string', description: 'Clear, specific feedback explaining what the student got right and where to adjust.' },
    firstIssueStep: { type: 'string', description: 'If not fully correct, briefly name the first step or concept that needs review. Empty string if correct.' },
    nudgeLatex: { type: 'string', description: 'Optional small LaTeX hint or identity (no $$ delimiters). Empty string if unnecessary.' },
    correctedNextStepLatex: { type: 'string', description: 'Optional LaTeX showing the corrected step without spoiling the entire problem when partial (no $$ delimiters).' },
  },
  required: ['status', 'headline', 'feedback', 'firstIssueStep', 'nudgeLatex', 'correctedNextStepLatex'],
};

app.post('/api/check-attempt', async (req: Request, res: Response) => {
  try {
    const { problem, expectedAnswer, studentAttempt } = req.body ?? {};
    const attemptStr = typeof studentAttempt === 'string' ? studentAttempt.trim() : '';
    const problemStr = typeof problem === 'string' ? problem.trim() : '';
    const answerStr = typeof expectedAnswer === 'string' ? expectedAnswer.trim() : '';

    if (!problemStr || !attemptStr) {
      res.status(400).json({ error: 'Both the problem and your attempt are required.' });
      return;
    }

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: `You are an encouraging math tutor grading a student's work or answer.
Recognize mathematically equivalent forms (e.g. 0.5 == 1/2, x=3 or x=-2 == {-2, 3}, factored vs expanded when equivalent, missing "+ C" in indefinite integrals should be marked partial).
Never shame the student. Give concrete, accurate feedback. Write clean KaTeX LaTeX without $$ delimiters.`,
      input: `Problem: ${problemStr}\nReference Final Answer: ${answerStr || '(compute it yourself)'}\nStudent's Attempt/Answer: ${attemptStr}\n\nEvaluate the student's attempt.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CHECK_ATTEMPT_SCHEMA,
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown>>(
      interaction.output_text,
      'Could not evaluate your attempt. Please try again.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

const PRACTICE_SCHEMA = {
  type: 'object',
  properties: {
    topic: { type: 'string' },
    difficulty: { type: 'string', enum: ['Foundational', 'Intermediate', 'Advanced'] },
    problemText: { type: 'string', description: 'Clean natural-language problem prompt.' },
    problemLatex: { type: 'string', description: 'Core mathematical expression or equation in LaTeX (no $$ delimiters). Empty string if purely verbal.' },
    hint: { type: 'string', description: 'A helpful starting hint without giving away the answer.' },
    finalAnswerLatex: { type: 'string', description: 'Verified exact answer in KaTeX LaTeX (no $$ delimiters).' },
    finalAnswerPlain: { type: 'string', description: 'Readable plain-text answer.' },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          stepNumber: { type: 'integer' },
          heading: { type: 'string' },
          explanation: { type: 'string' },
          latex: { type: 'string' },
          hint: { type: 'string' },
          commonMistake: { type: 'string' },
        },
        required: ['stepNumber', 'heading', 'explanation', 'latex', 'hint', 'commonMistake'],
      },
    },
  },
  required: ['topic', 'difficulty', 'problemText', 'problemLatex', 'hint', 'finalAnswerLatex', 'finalAnswerPlain', 'steps'],
};

app.post('/api/practice', async (req: Request, res: Response) => {
  try {
    const { topic, difficulty, referenceProblem } = req.body ?? {};
    const safeTopic = typeof topic === 'string' && topic.trim() ? topic.trim() : 'Algebra';
    const safeDiff =
      difficulty === 'Foundational' || difficulty === 'Intermediate' || difficulty === 'Advanced'
        ? difficulty
        : 'Intermediate';
    const refText = typeof referenceProblem === 'string' ? referenceProblem.trim().slice(0, 500) : '';

    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: `You are a math curriculum designer crafting crisp, original practice problems with verified exact answers and clean step-by-step solutions.
Pick nice clean numbers when possible so students can solve by hand. Double-check every step and verify the final answer by plugging back in. Output clean KaTeX LaTeX without $$ delimiters.`,
      input: refText
        ? `Generate a brand-new ${safeDiff} ${safeTopic} practice problem with a similar structure (but different numbers/functions) to: "${refText}".`
        : `Generate a fresh, engaging ${safeDiff} ${safeTopic} practice problem suitable for a high school or early college student.`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: PRACTICE_SCHEMA,
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown>>(
      interaction.output_text,
      'Could not generate a practice problem. Please try again.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

const FOLLOWUP_SCHEMA = {
  type: 'object',
  properties: {
    explanation: { type: 'string', description: 'Direct, friendly tutoring answer to the student question (2-4 crisp sentences).' },
    latex: { type: 'string', description: 'Optional clean LaTeX expression illustrating the answer (no $$ delimiters). Empty string if none.' },
  },
  required: ['explanation', 'latex'],
};

app.post('/api/followup', async (req: Request, res: Response) => {
  try {
    const { problem, question, stepHeading, stepLatex, stepExplanation } = req.body ?? {};
    const q = typeof question === 'string' ? question.trim() : '';
    const p = typeof problem === 'string' ? problem.trim() : '';

    if (!q || !p) {
      res.status(400).json({ error: 'Please type a follow-up question.' });
      return;
    }

    const ai = getAiClient();
    const context = stepHeading
      ? `\nFocused Step: ${stepHeading}\nStep Math: ${stepLatex || ''}\nStep Explanation: ${stepExplanation || ''}`
      : '';

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: `You are a clear, supportive mathematics tutor answering a student's follow-up question about a step in a solution. Keep the answer concise, intuitive, and mathematically exact. Output clean KaTeX LaTeX without $$ delimiters.`,
      input: `Problem: ${p}${context}\n\nStudent asks: ${q}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: FOLLOWUP_SCHEMA,
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown>>(
      interaction.output_text,
      'Could not answer your question right now.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ProofDesk server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
