import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  HelpCircle,
  ImagePlus,
  Lightbulb,
  LineChart,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import type {
  AttemptFeedback,
  FollowUpMessage,
  GraphConfig,
  MathSolution,
  SolutionStep,
} from '../types';
import { MATH_SYMBOLS, STARTER_EXAMPLES } from '../lib/examples';
import { askFollowUpQuestion, checkStudentAttempt } from '../lib/api';
import { MathFormula } from './MathFormula';

interface SolverViewProps {
  activeSolution: MathSolution | null;
  isSolving: boolean;
  error: string | null;
  onSolve: (payload: {
    problem: string;
    imageData?: string;
    imageMimeType?: string;
    imagePreview?: string;
  }) => Promise<void>;
  onPlotGraph: (graph: GraphConfig) => void;
  onPracticeSimilar: (solution: MathSolution) => void;
  onClearError: () => void;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export function SolverView({
  activeSolution,
  isSolving,
  error,
  onSolve,
  onPlotGraph,
  onPracticeSimilar,
  onClearError,
}: SolverViewProps) {
  const [problemInput, setProblemInput] = useState('');
  const [showSymbols, setShowSymbols] = useState(true);
  const [imageFile, setImageFile] = useState<{
    data: string;
    mimeType: string;
    preview: string;
    name: string;
  } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Solution interaction states
  const [tutorMode, setTutorMode] = useState<'guided' | 'full'>('guided');
  const [revealedCount, setRevealedCount] = useState(1);
  const [openHints, setOpenHints] = useState<Record<number, boolean>>({});
  const [openMistakes, setOpenMistakes] = useState<Record<number, boolean>>({});
  const [copiedLatex, setCopiedLatex] = useState(false);

  // Check my attempt state
  const [attemptText, setAttemptText] = useState('');
  const [isCheckingAttempt, setIsCheckingAttempt] = useState(false);
  const [attemptFeedback, setAttemptFeedback] = useState<AttemptFeedback | null>(null);
  const [attemptError, setAttemptError] = useState<string | null>(null);

  // Follow-up tutor Q&A state
  const [focusedStep, setFocusedStep] = useState<SolutionStep | null>(null);
  const [followUpInput, setFollowUpInput] = useState('');
  const [isAskingFollowUp, setIsAskingFollowUp] = useState(false);
  const [followUpMessages, setFollowUpMessages] = useState<FollowUpMessage[]>([]);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const followUpInputRef = useRef<HTMLInputElement>(null);

  // Reset per-solution interactive state whenever a new solution loads
  useEffect(() => {
    if (!activeSolution) return;
    setRevealedCount(tutorMode === 'full' ? activeSolution.steps.length : 1);
    setOpenHints({});
    setOpenMistakes({});
    setAttemptText('');
    setAttemptFeedback(null);
    setAttemptError(null);
    setFocusedStep(null);
    setFollowUpInput('');
    setFollowUpMessages([]);
    setFollowUpError(null);
  }, [activeSolution?.id]);

  function handleModeChange(mode: 'guided' | 'full') {
    setTutorMode(mode);
    if (!activeSolution) return;
    if (mode === 'full') {
      setRevealedCount(activeSolution.steps.length);
    } else {
      setRevealedCount((prev) => Math.max(1, Math.min(prev, activeSolution.steps.length)));
    }
  }

  function insertSymbol(snippet: string) {
    const el = textareaRef.current;
    if (!el) {
      setProblemInput((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart ?? problemInput.length;
    const end = el.selectionEnd ?? problemInput.length;
    const next = problemInput.slice(0, start) + snippet + problemInput.slice(end);
    setProblemInput(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = snippet.endsWith('()')
        ? start + snippet.length - 1
        : start + snippet.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  }

  function processFile(file: File) {
    setLocalError(null);
    if (!ALLOWED_MIME.has(file.type)) {
      setLocalError('Please upload a PNG, JPEG, WebP, or GIF image of your math problem.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setLocalError('Image file must be smaller than 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) return;
      const base64 = result.slice(commaIdx + 1);
      setImageFile({
        data: base64,
        mimeType: file.type,
        preview: result,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    setLocalError(null);
    onClearError();
    if (!problemInput.trim() && !imageFile) {
      setLocalError('Enter a math problem or attach a photo to begin.');
      return;
    }
    await onSolve({
      problem: problemInput.trim(),
      imageData: imageFile?.data,
      imageMimeType: imageFile?.mimeType,
      imagePreview: imageFile?.preview,
    });
  }

  async function handleStarterClick(expr: string) {
    setProblemInput(expr);
    setImageFile(null);
    setLocalError(null);
    onClearError();
    await onSolve({ problem: expr });
  }

  async function handleCopyAnswer() {
    if (!activeSolution) return;
    try {
      await navigator.clipboard.writeText(activeSolution.finalAnswerLatex);
      setCopiedLatex(true);
      setTimeout(() => setCopiedLatex(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe fallback
    }
  }

  async function handleCheckAttempt(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSolution || !attemptText.trim()) return;
    setIsCheckingAttempt(true);
    setAttemptError(null);
    try {
      const result = await checkStudentAttempt({
        problem: activeSolution.originalInput !== 'Image problem'
          ? activeSolution.originalInput
          : activeSolution.normalizedProblemLatex,
        expectedAnswer: activeSolution.finalAnswerLatex,
        studentAttempt: attemptText.trim(),
      });
      setAttemptFeedback(result);
    } catch (err) {
      setAttemptError(err instanceof Error ? err.message : 'Unable to check your attempt.');
    } finally {
      setIsCheckingAttempt(false);
    }
  }

  async function handleAskFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSolution || !followUpInput.trim()) return;
    const question = followUpInput.trim();
    const studentMsg: FollowUpMessage = {
      id: crypto.randomUUID(),
      role: 'student',
      text: question,
      stepContext: focusedStep?.stepNumber,
    };
    setFollowUpMessages((prev) => [...prev, studentMsg]);
    setFollowUpInput('');
    setFollowUpError(null);
    setIsAskingFollowUp(true);
    try {
      const reply = await askFollowUpQuestion({
        problem: activeSolution.normalizedProblemLatex || activeSolution.originalInput,
        question,
        stepHeading: focusedStep?.heading,
        stepLatex: focusedStep?.latex,
        stepExplanation: focusedStep?.explanation,
      });
      setFollowUpMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'tutor',
          text: reply.explanation,
          latex: reply.latex || undefined,
          stepContext: focusedStep?.stepNumber,
        },
      ]);
    } catch (err) {
      setFollowUpError(err instanceof Error ? err.message : 'Could not answer right now.');
    } finally {
      setIsAskingFollowUp(false);
    }
  }

  function focusStepForQuestion(step: SolutionStep) {
    setFocusedStep(step);
    requestAnimationFrame(() => {
      followUpInputRef.current?.focus();
    });
  }

  const displayError = localError || error;

  // Empty / composer landing state
  if (!activeSolution && !isSolving) {
    return (
      <div className="math-grid-bg min-h-[calc(100vh-4rem)]">
        <div className="mx-auto max-w-[1040px] px-4 py-12 sm:px-8 sm:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#131820] sm:text-[44px] sm:leading-[1.12]">
              Work through any math problem step by step.
            </h1>
            <p className="mt-3 text-base leading-relaxed text-[#525B6B]">
              Type an equation, describe a word problem, or upload a photo of your homework. Get guided hints, verified steps, and live graphs.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) processFile(file);
            }}
            className={`mx-auto mt-9 max-w-3xl overflow-hidden rounded-2xl border bg-white transition-colors ${
              isDragging
                ? 'border-[#1D4ED8] bg-[#EFF4FF]/40'
                : 'border-[#DCE2EB]'
            } shadow-[0_8px_30px_rgba(19,24,32,0.05)]`}
          >
            <div className="p-5 sm:p-6">
              <label htmlFor="math-problem-input" className="sr-only">
                Math problem input
              </label>
              <textarea
                ref={textareaRef}
                id="math-problem-input"
                rows={4}
                value={problemInput}
                onChange={(e) => {
                  setProblemInput(e.target.value);
                  if (localError) setLocalError(null);
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
                placeholder="Type an equation or word problem — for example: Solve 2x^2 - 7x + 3 = 0, or Evaluate the integral of sin(x) from 0 to pi"
                className="w-full resize-none border-0 bg-transparent text-base leading-relaxed text-[#131820] placeholder:text-[#8C96A6] focus:outline-none"
              />

              {imageFile && (
                <div className="mt-3 flex items-center gap-3 rounded-xl border border-[#E2E6EC] bg-[#FAFBFD] p-2.5">
                  <img
                    src={imageFile.preview}
                    alt="Uploaded math problem preview"
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 rounded-lg border border-[#E2E6EC] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#131820]">{imageFile.name}</p>
                    <p className="text-xs text-[#6E7787]">Ready to read and solve</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setImageFile(null)}
                    aria-label="Remove attached image"
                    className="cursor-pointer rounded-md p-1.5 text-[#6E7787] hover:bg-[#EEF1F5] hover:text-[#131820]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {showSymbols && (
                <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[#EEF1F5] pt-4">
                  {MATH_SYMBOLS.map((sym) => (
                    <button
                      key={sym.display}
                      type="button"
                      title={sym.title}
                      onClick={() => insertSymbol(sym.insert)}
                      className="cursor-pointer rounded-md border border-[#E2E6EC] bg-[#FAFBFD] px-2.5 py-1.5 font-mono text-xs font-medium text-[#131820] transition-colors hover:border-[#1D4ED8] hover:bg-[#EFF4FF] hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
                    >
                      {sym.display}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF1F5] bg-[#FAFBFD] px-5 py-3.5 sm:px-6">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) processFile(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E6EC] bg-white px-3 py-2 text-xs font-medium text-[#131820] transition-colors hover:border-[#CBD2DC] hover:bg-[#F7F8FA] whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="h-4 w-4 text-[#525B6B]" aria-hidden="true" />
                  <span>Upload photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSymbols((v) => !v)}
                  className="cursor-pointer rounded-lg px-3 py-2 text-xs font-medium text-[#525B6B] transition-colors hover:bg-[#EEF1F5] hover:text-[#131820] whitespace-nowrap shrink-0"
                >
                  {showSymbols ? 'Hide symbols' : 'Math symbols'}
                </button>
              </div>

              <button
                type="submit"
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
              >
                <span>Solve Problem</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>

          {displayError && (
            <div
              role="alert"
              className="mx-auto mt-4 flex max-w-3xl items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{displayError}</span>
            </div>
          )}

          {/* Editorial starter examples grid */}
          <section className="mx-auto mt-12 max-w-3xl">
            <h2 className="mb-3 text-xs font-medium text-[#6E7787]">
              Try an example problem
            </h2>
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[#E2E6EC] bg-[#E2E6EC] sm:grid-cols-2 md:grid-cols-3">
              {STARTER_EXAMPLES.map((example) => (
                <button
                  key={example.label}
                  type="button"
                  onClick={() => void handleStarterClick(example.expression)}
                  className="flex cursor-pointer flex-col items-start justify-between gap-2 bg-white p-4 text-left transition-colors hover:bg-[#FAFBFD]"
                >
                  <span className="text-xs text-[#6E7787]">{example.topic}</span>
                  <span className="font-display text-sm font-semibold text-[#131820]">
                    {example.label}
                  </span>
                  <span className="line-clamp-2 text-xs leading-relaxed text-[#525B6B]">
                    {example.expression}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // Loading state while solving
  if (isSolving) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-xl flex-col items-center justify-center px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EFF4FF] text-[#1D4ED8]">
          <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
        </div>
        <h2 className="mt-5 font-display text-xl font-semibold text-[#131820]">
          Working through the problem…
        </h2>
        <p className="mt-2 max-w-md text-sm text-[#525B6B]">
          Breaking down each algebraic and conceptual step, generating hints, and checking the final answer.
        </p>
      </div>
    );
  }

  if (!activeSolution) return null;

  const totalSteps = activeSolution.steps.length;
  const visibleSteps =
    tutorMode === 'full'
      ? activeSolution.steps
      : activeSolution.steps.slice(0, revealedCount);
  const allRevealed = tutorMode === 'full' || revealedCount >= totalSteps;
  const progressPct = totalSteps > 0 ? Math.round((visibleSteps.length / totalSteps) * 100) : 100;

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-8 sm:px-8">
      {/* Problem Header Bar */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E6EC] pb-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E7787]">
            <span>{activeSolution.topic}</span>
            <span aria-hidden="true">·</span>
            <span>{activeSolution.difficulty}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{totalSteps} steps</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#131820] sm:text-3xl">
            {activeSolution.title}
          </h1>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#EEF1F5] p-1">
          <button
            type="button"
            onClick={() => handleModeChange('guided')}
            className={`cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tutorMode === 'guided'
                ? 'bg-white text-[#131820] shadow-xs'
                : 'text-[#525B6B] hover:text-[#131820]'
            }`}
          >
            Guided Tutor
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('full')}
            className={`cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tutorMode === 'full'
                ? 'bg-white text-[#131820] shadow-xs'
                : 'text-[#525B6B] hover:text-[#131820]'
            }`}
          >
            Full Solution
          </button>
        </div>
      </div>

      {displayError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{displayError}</span>
        </div>
      )}

      {/* Two-zone balanced solver & tutor workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.62fr)_minmax(340px,1fr)] lg:items-start">
        {/* Left: Working Stage */}
        <div className="space-y-6">
          {/* Normalized Problem Card */}
          <section className="rounded-xl border border-[#E2E6EC] bg-white p-6">
            <p className="text-xs font-medium text-[#6E7787]">Problem statement</p>
            <div className="mt-2 overflow-x-auto text-lg text-[#131820]">
              <MathFormula latex={activeSolution.normalizedProblemLatex} display />
            </div>
            {activeSolution.originalInput !== 'Image problem' && (
              <p className="mt-2 text-sm text-[#525B6B]">{activeSolution.originalInput}</p>
            )}
            {activeSolution.imagePreview && (
              <img
                src={activeSolution.imagePreview}
                alt="Uploaded problem source"
                referrerPolicy="no-referrer"
                className="mt-4 max-h-48 rounded-lg border border-[#E2E6EC] object-contain"
              />
            )}
          </section>

          {/* Step-by-step Derivation */}
          <section className="overflow-hidden rounded-xl border border-[#E2E6EC] bg-white">
            <div className="flex items-center justify-between border-b border-[#EEF1F5] px-6 py-4">
              <h2 className="font-display text-base font-semibold text-[#131820]">
                Step-by-step derivation
              </h2>
              <span className="font-mono text-xs text-[#6E7787] tabular-nums">
                Showing {visibleSteps.length} of {totalSteps}
              </span>
            </div>

            <ol className="divide-y divide-[#EEF1F5]">
              {visibleSteps.map((step) => {
                const isHintOpen = Boolean(openHints[step.stepNumber]);
                const isMistakeOpen = Boolean(openMistakes[step.stepNumber]);
                const isFocused = focusedStep?.stepNumber === step.stepNumber;
                return (
                  <li
                    key={step.stepNumber}
                    className={`px-6 py-5 transition-colors ${isFocused ? 'bg-[#FAFBFD]' : 'bg-white'}`}
                  >
                    <div className="flex items-start gap-4">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EFF4FF] font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                        {step.stepNumber}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-base font-semibold text-[#131820]">
                          {step.heading}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-[#525B6B]">
                          {step.explanation}
                        </p>

                        <div className="mt-3 overflow-x-auto rounded-lg bg-[#FAFBFD] px-4 py-3 text-[#131820]">
                          <MathFormula latex={step.latex} display />
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
                          {step.hint && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenHints((prev) => ({
                                  ...prev,
                                  [step.stepNumber]: !prev[step.stepNumber],
                                }))
                              }
                              className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#525B6B] hover:text-[#B45309] whitespace-nowrap shrink-0"
                            >
                              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{isHintOpen ? 'Hide hint' : 'Hint'}</span>
                            </button>
                          )}
                          {step.commonMistake && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMistakes((prev) => ({
                                  ...prev,
                                  [step.stepNumber]: !prev[step.stepNumber],
                                }))
                              }
                              className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#525B6B] hover:text-[#B91C1C] whitespace-nowrap shrink-0"
                            >
                              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{isMistakeOpen ? 'Hide pitfall' : 'Watch out'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => focusStepForQuestion(step)}
                            className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
                          >
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Ask about this step</span>
                          </button>
                        </div>

                        {isHintOpen && (
                          <div className="mt-3 rounded-lg border border-[#F59E0B]/30 bg-[#FFFBEB] px-3.5 py-2.5 text-xs leading-relaxed text-[#78350F]">
                            <strong className="font-semibold">Hint:</strong> {step.hint}
                          </div>
                        )}
                        {isMistakeOpen && (
                          <div className="mt-3 rounded-lg border border-[#FCA5A5]/60 bg-[#FEF2F2] px-3.5 py-2.5 text-xs leading-relaxed text-[#7F1D1D]">
                            <strong className="font-semibold">Common mistake:</strong>{' '}
                            {step.commonMistake}
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* Next Step Prompt in Guided Mode */}
            {!allRevealed && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF1F5] bg-[#FAFBFD] px-6 py-4">
                <p className="text-xs text-[#525B6B]">
                  Try working out the next line on paper before revealing it.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRevealedCount(totalSteps)}
                    className="cursor-pointer rounded-lg px-3 py-2 text-xs font-medium text-[#525B6B] hover:bg-[#EEF1F5] hover:text-[#131820] whitespace-nowrap shrink-0"
                  >
                    Reveal all
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedCount((prev) => Math.min(totalSteps, prev + 1))
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
                  >
                    <span>Next Step</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Final Answer Panel */}
          {allRevealed ? (
            <section className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Final answer</span>
                  </div>
                  <div className="mt-2 overflow-x-auto text-xl text-[#131820]">
                    <MathFormula latex={activeSolution.finalAnswerLatex} display />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyAnswer()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#A7F3D0] bg-white px-3 py-1.5 text-xs font-medium text-[#047857] hover:bg-[#ECFDF5] whitespace-nowrap shrink-0"
                >
                  {copiedLatex ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied LaTeX</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy LaTeX</span>
                    </>
                  )}
                </button>
              </div>

              {activeSolution.verificationNote && (
                <p className="mt-4 border-t border-[#A7F3D0]/70 pt-3.5 text-sm leading-relaxed text-[#065F46]">
                  <strong className="font-semibold">Check it yourself:</strong>{' '}
                  {activeSolution.verificationNote}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                {activeSolution.graph?.plottable &&
                  activeSolution.graph.functions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onPlotGraph(activeSolution.graph!)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
                    >
                      <LineChart className="h-4 w-4" aria-hidden="true" />
                      <span>Plot in Grapher</span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => onPracticeSimilar(activeSolution)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E6EC] bg-white px-4 py-2 text-xs font-medium text-[#131820] transition-colors hover:border-[#1D4ED8] hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
                >
                  <span>Practice Similar Problem</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </section>
          ) : (
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-[#CBD2DC] bg-white px-6 py-5">
              <div>
                <p className="font-display text-sm font-semibold text-[#131820]">
                  Final answer hidden in Guided Tutor mode
                </p>
                <p className="mt-0.5 text-xs text-[#6E7787]">
                  Step through the solution or submit your own attempt on the right to check it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleModeChange('full')}
                className="cursor-pointer rounded-lg border border-[#E2E6EC] bg-white px-3.5 py-2 text-xs font-medium text-[#131820] hover:border-[#CBD2DC] whitespace-nowrap shrink-0"
              >
                Show Final Answer
              </button>
            </section>
          )}
        </div>

        {/* Right: Tutor & Control Deck */}
        <aside className="space-y-5 lg:sticky lg:top-20">
          {/* Step Playback Deck */}
          <div className="rounded-xl border border-[#E2E6EC] bg-white p-5">
            <div className="flex items-center justify-between text-xs text-[#525B6B]">
              <span className="font-medium text-[#131820]">Lesson progress</span>
              <span className="font-mono tabular-nums">{progressPct}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EEF1F5]">
              <div
                className="h-full rounded-full bg-[#1D4ED8] transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${progressPct / 100})` }}
              />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={visibleSteps.length <= 1}
                onClick={() => {
                  setTutorMode('guided');
                  setRevealedCount((prev) => Math.max(1, prev - 1));
                }}
                className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#E2E6EC] px-2 py-2 text-xs font-medium text-[#131820] transition-colors hover:bg-[#FAFBFD] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
              <button
                type="button"
                disabled={allRevealed}
                onClick={() =>
                  setRevealedCount((prev) => Math.min(totalSteps, prev + 1))
                }
                className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#1D4ED8] px-2 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setTutorMode('guided');
                  setRevealedCount(1);
                }}
                className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#E2E6EC] px-2 py-2 text-xs font-medium text-[#525B6B] transition-colors hover:bg-[#FAFBFD] hover:text-[#131820] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Check My Work */}
          <div className="rounded-xl border border-[#E2E6EC] bg-white p-5">
            <h2 className="font-display text-base font-semibold text-[#131820]">
              Check my work
            </h2>
            <p className="mt-0.5 text-xs text-[#6E7787]">
              Enter your own answer or intermediate step for tailored feedback.
            </p>
            <form onSubmit={handleCheckAttempt} className="mt-3 space-y-2.5">
              <textarea
                rows={2}
                value={attemptText}
                onChange={(e) => setAttemptText(e.target.value)}
                placeholder="e.g. x = 3 and x = 1/2"
                className="w-full resize-none rounded-lg border border-[#E2E6EC] bg-[#FAFBFD] px-3 py-2 text-sm text-[#131820] placeholder:text-[#8C96A6] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={isCheckingAttempt || !attemptText.trim()}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#E2E6EC] bg-[#131820] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#27303F] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isCheckingAttempt ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Checking…</span>
                  </>
                ) : (
                  <span>Check Attempt</span>
                )}
              </button>
            </form>

            {attemptError && (
              <p className="mt-2.5 text-xs text-[#B91C1C]">{attemptError}</p>
            )}

            {attemptFeedback && (
              <div
                className={`mt-3 rounded-lg border p-3.5 text-xs leading-relaxed ${
                  attemptFeedback.status === 'correct'
                    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                    : attemptFeedback.status === 'partial'
                    ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#78350F]'
                    : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#7F1D1D]'
                }`}
              >
                <p className="font-semibold">
                  {attemptFeedback.status === 'correct'
                    ? 'Correct · '
                    : attemptFeedback.status === 'partial'
                    ? 'Almost there · '
                    : 'Needs review · '}
                  {attemptFeedback.headline}
                </p>
                <p className="mt-1">{attemptFeedback.feedback}</p>
                {attemptFeedback.nudgeLatex && (
                  <div className="mt-2 overflow-x-auto rounded bg-white/80 px-2.5 py-1.5 text-[#131820]">
                    <MathFormula latex={attemptFeedback.nudgeLatex} />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Contextual Follow-up Tutor */}
          <div className="rounded-xl border border-[#E2E6EC] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#131820]">
                Ask a follow-up
              </h2>
              {focusedStep && (
                <button
                  type="button"
                  onClick={() => setFocusedStep(null)}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
                >
                  <span>Step {focusedStep.stepNumber}</span>
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            {followUpMessages.length > 0 && (
              <div className="mt-3 max-h-56 space-y-2.5 overflow-y-auto pr-1">
                {followUpMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                      msg.role === 'student'
                        ? 'bg-[#F1F3F6] text-[#131820]'
                        : 'bg-[#EFF4FF] text-[#1E3A8A]'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {msg.latex && (
                      <div className="mt-1.5 overflow-x-auto text-[#131820]">
                        <MathFormula latex={msg.latex} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAskFollowUp} className="mt-3 flex items-center gap-2">
              <input
                ref={followUpInputRef}
                type="text"
                value={followUpInput}
                onChange={(e) => setFollowUpInput(e.target.value)}
                placeholder={
                  focusedStep
                    ? `Ask about step ${focusedStep.stepNumber}…`
                    : 'Why did we factor this way?'
                }
                className="min-w-0 flex-1 rounded-lg border border-[#E2E6EC] bg-[#FAFBFD] px-3 py-2 text-sm text-[#131820] placeholder:text-[#8C96A6] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={isAskingFollowUp || !followUpInput.trim()}
                aria-label="Send question"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#1D4ED8] text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isAskingFollowUp ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </form>
            {followUpError && (
              <p className="mt-2 text-xs text-[#B91C1C]">{followUpError}</p>
            )}
          </div>

          {/* Key Concepts & Formulas */}
          {activeSolution.keyConcepts.length > 0 && (
            <div className="rounded-xl border border-[#E2E6EC] bg-white p-5">
              <h2 className="flex items-center gap-1.5 font-display text-base font-semibold text-[#131820]">
                <HelpCircle className="h-4 w-4 text-[#6E7787]" aria-hidden="true" />
                <span>Key concepts</span>
              </h2>
              <ul className="mt-3 divide-y divide-[#EEF1F5]">
                {activeSolution.keyConcepts.map((concept, idx) => (
                  <li key={`${concept.name}-${idx}`} className="py-3 first:pt-1 last:pb-0">
                    <p className="text-sm font-medium text-[#131820]">{concept.name}</p>
                    <div className="mt-1 overflow-x-auto text-sm text-[#1D4ED8]">
                      <MathFormula latex={concept.formulaLatex} />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#525B6B]">
                      {concept.summary}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
