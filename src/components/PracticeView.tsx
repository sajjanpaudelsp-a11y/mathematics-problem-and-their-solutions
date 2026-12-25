import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Lightbulb,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type { AttemptFeedback, MathDifficulty, PracticeProblem } from '../types';
import { PRACTICE_TOPICS } from '../lib/examples';
import {
  checkStudentAttempt,
  generatePracticeProblem,
  type PracticeStats,
} from '../lib/api';
import { MathFormula } from './MathFormula';

interface PracticeViewProps {
  stats: PracticeStats;
  onRecordSolved: () => void;
  seedRequest?: { topic: string; difficulty: MathDifficulty; referenceProblem: string } | null;
  onClearSeedRequest?: () => void;
}

const DIFFICULTIES: MathDifficulty[] = ['Foundational', 'Intermediate', 'Advanced'];

export function PracticeView({
  stats,
  onRecordSolved,
  seedRequest,
  onClearSeedRequest,
}: PracticeViewProps) {
  const [topic, setTopic] = useState<string>('Algebra');
  const [difficulty, setDifficulty] = useState<MathDifficulty>('Intermediate');
  const [problem, setProblem] = useState<PracticeProblem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [answerInput, setAnswerInput] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [feedback, setFeedback] = useState<AttemptFeedback | null>(null);
  const [creditedId, setCreditedId] = useState<string | null>(null);

  async function loadNewProblem(
    nextTopic = topic,
    nextDiff = difficulty,
    referenceProblem?: string
  ) {
    setIsLoading(true);
    setError(null);
    setShowHint(false);
    setShowSolution(false);
    setAnswerInput('');
    setFeedback(null);
    try {
      const next = await generatePracticeProblem({
        topic: nextTopic,
        difficulty: nextDiff,
        referenceProblem,
      });
      setProblem(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate a practice problem.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (!seedRequest) return;
    setTopic(seedRequest.topic);
    setDifficulty(seedRequest.difficulty);
    void loadNewProblem(seedRequest.topic, seedRequest.difficulty, seedRequest.referenceProblem);
    onClearSeedRequest?.();
  }, [seedRequest, onClearSeedRequest]);

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    if (!problem || !answerInput.trim()) return;
    setIsChecking(true);
    setError(null);
    try {
      const result = await checkStudentAttempt({
        problem: `${problem.problemText} ${problem.problemLatex ? `(${problem.problemLatex})` : ''}`,
        expectedAnswer: problem.finalAnswerLatex,
        studentAttempt: answerInput.trim(),
      });
      setFeedback(result);
      if (result.status === 'correct' && creditedId !== problem.id) {
        setCreditedId(problem.id);
        onRecordSolved();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check your answer.');
    } finally {
      setIsChecking(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-8 sm:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#131820] sm:text-3xl">
            Practice Studio
          </h1>
          <p className="mt-1 text-sm text-[#525B6B]">
            Generate fresh problems by topic and level, then check your solution step by step.
          </p>
        </div>

        <div className="flex items-center gap-4 text-sm text-[#525B6B] tabular-nums">
          <span>
            Solved: <strong className="font-semibold text-[#131820]">{stats.solvedCount}</strong>
          </span>
          <span aria-hidden="true" className="text-[#CBD2DC]">·</span>
          <span>
            Streak: <strong className="font-semibold text-[#1D4ED8]">{stats.streak}</strong>
          </span>
        </div>
      </div>

      {/* Topic & Difficulty Controls */}
      <section className="mb-6 rounded-xl border border-[#E2E6EC] bg-white p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EEF1F5] p-1">
            {PRACTICE_TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(t)}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  topic === t
                    ? 'bg-white text-[#131820] shadow-xs'
                    : 'text-[#525B6B] hover:text-[#131820]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-[#EEF1F5] p-1">
              {DIFFICULTIES.map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setDifficulty(level)}
                  className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    difficulty === level
                      ? 'bg-white text-[#131820] shadow-xs'
                      : 'text-[#525B6B] hover:text-[#131820]'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => void loadNewProblem()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{problem ? 'Next Problem' : 'Generate Problem'}</span>
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[#E2E6EC] bg-white px-6 py-16 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#1D4ED8]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#131820]">
            Creating a {difficulty.toLowerCase()} {topic.toLowerCase()} problem…
          </p>
        </div>
      ) : !problem ? (
        <div className="rounded-xl border border-[#E2E6EC] bg-white px-6 py-16 text-center">
          <h2 className="font-display text-lg font-semibold text-[#131820]">
            Ready for a quick drill?
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#525B6B]">
            Choose a math topic and difficulty above, then generate a custom practice problem with hints and verified step-by-step solutions.
          </p>
          <button
            type="button"
            onClick={() => void loadNewProblem()}
            className="mt-6 cursor-pointer rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF]"
          >
            Generate Problem
          </button>
        </div>
      ) : (
        <article className="overflow-hidden rounded-xl border border-[#E2E6EC] bg-white">
          <div className="border-b border-[#EEF1F5] p-6">
            <div className="flex items-center gap-2 text-xs text-[#6E7787]">
              <span>{problem.topic}</span>
              <span aria-hidden="true">·</span>
              <span>{problem.difficulty}</span>
            </div>
            <p className="mt-2.5 text-base leading-relaxed text-[#131820]">
              {problem.problemText}
            </p>
            {problem.problemLatex && (
              <div className="mt-4 overflow-x-auto rounded-lg bg-[#FAFBFD] px-4 py-4 text-lg text-[#131820]">
                <MathFormula latex={problem.problemLatex} display />
              </div>
            )}
          </div>

          <div className="p-6">
            <form onSubmit={handleCheck} className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={answerInput}
                onChange={(e) => setAnswerInput(e.target.value)}
                placeholder="Type your answer (e.g. x = 4 or 3/5)"
                className="min-w-0 flex-1 rounded-lg border border-[#E2E6EC] bg-[#FAFBFD] px-3.5 py-2.5 text-sm text-[#131820] placeholder:text-[#8C96A6] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={isChecking || !answerInput.trim()}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#131820] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#27303F] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isChecking ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Checking…</span>
                  </>
                ) : (
                  <span>Check Answer</span>
                )}
              </button>
            </form>

            {feedback && (
              <div
                className={`mt-4 rounded-xl border p-4 text-sm leading-relaxed ${
                  feedback.status === 'correct'
                    ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                    : feedback.status === 'partial'
                    ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#78350F]'
                    : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#7F1D1D]'
                }`}
              >
                <p className="flex items-center gap-1.5 font-semibold">
                  {feedback.status === 'correct' && (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {feedback.status === 'correct'
                      ? 'Correct · '
                      : feedback.status === 'partial'
                      ? 'Almost there · '
                      : 'Not quite · '}
                    {feedback.headline}
                  </span>
                </p>
                <p className="mt-1">{feedback.feedback}</p>
                {feedback.nudgeLatex && (
                  <div className="mt-2 overflow-x-auto rounded bg-white/80 px-3 py-1.5 text-[#131820]">
                    <MathFormula latex={feedback.nudgeLatex} />
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-[#EEF1F5] pt-4 text-xs">
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#525B6B] hover:text-[#B45309] whitespace-nowrap shrink-0"
              >
                <Lightbulb className="h-4 w-4" aria-hidden="true" />
                <span>{showHint ? 'Hide hint' : 'Show hint'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSolution((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${showSolution ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
                <span>{showSolution ? 'Hide full solution' : 'Reveal full solution'}</span>
              </button>
            </div>

            {showHint && (
              <div className="mt-3 rounded-lg border border-[#F59E0B]/30 bg-[#FFFBEB] px-4 py-3 text-sm text-[#78350F]">
                <strong className="font-semibold">Hint:</strong> {problem.hint}
              </div>
            )}

            {showSolution && (
              <div className="mt-5 space-y-4 border-t border-[#EEF1F5] pt-5">
                <ol className="space-y-4">
                  {problem.steps.map((step) => (
                    <li key={step.stepNumber} className="flex items-start gap-3.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFF4FF] font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                        {step.stepNumber}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#131820]">{step.heading}</p>
                        <p className="mt-0.5 text-sm text-[#525B6B]">{step.explanation}</p>
                        <div className="mt-2 overflow-x-auto rounded-lg bg-[#FAFBFD] px-3 py-2 text-[#131820]">
                          <MathFormula latex={step.latex} display />
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>

                <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3">
                  <p className="text-xs font-semibold text-[#047857]">Final answer</p>
                  <div className="mt-1 overflow-x-auto text-base text-[#131820]">
                    <MathFormula latex={problem.finalAnswerLatex} display />
                  </div>
                </div>
              </div>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
