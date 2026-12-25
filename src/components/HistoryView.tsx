import { useMemo, useState } from 'react';
import { ArrowUpRight, LineChart, Search, Trash2 } from 'lucide-react';
import type { GraphConfig, MathSolution } from '../types';
import { MathFormula } from './MathFormula';

interface HistoryViewProps {
  history: MathSolution[];
  onOpenSolution: (solution: MathSolution) => void;
  onPlotGraph: (graph: GraphConfig) => void;
  onDeleteSolution: (id: string) => void;
  onClearAll: () => void;
  onStartSolving: () => void;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function HistoryView({
  history,
  onOpenSolution,
  onPlotGraph,
  onDeleteSolution,
  onClearAll,
  onStartSolving,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [topicFilter, setTopicFilter] = useState('All');

  const topics = useMemo(() => {
    const set = new Set<string>();
    history.forEach((item) => {
      if (item.topic) set.add(item.topic);
    });
    return ['All', ...Array.from(set).sort()];
  }, [history]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((item) => {
      const topicMatch = topicFilter === 'All' || item.topic === topicFilter;
      if (!topicMatch) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.originalInput.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.finalAnswerPlain.toLowerCase().includes(q)
      );
    });
  }, [history, query, topicFilter]);

  return (
    <div className="mx-auto max-w-[1120px] px-4 py-8 sm:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#131820] sm:text-3xl">
            Solved History
          </h1>
          <p className="mt-1 text-sm text-[#525B6B]">
            Problems you solve are stored locally in this browser for quick review.
          </p>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="cursor-pointer rounded-lg border border-[#E2E6EC] bg-white px-3.5 py-2 text-xs font-medium text-[#525B6B] transition-colors hover:border-[#FCA5A5] hover:bg-[#FEF2F2] hover:text-[#B91C1C] whitespace-nowrap shrink-0"
          >
            Clear history
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="rounded-xl border border-[#E2E6EC] bg-white px-6 py-16 text-center">
          <h2 className="font-display text-lg font-semibold text-[#131820]">
            No saved problems yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#525B6B]">
            Once you solve an equation, integral, or word problem in the Solver, your steps and answers will appear here.
          </p>
          <button
            type="button"
            onClick={onStartSolving}
            className="mt-6 cursor-pointer rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF]"
          >
            Go to Solver
          </button>
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full max-w-sm">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6E7787]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search problems or answers..."
                className="w-full rounded-lg border border-[#E2E6EC] bg-white py-2 pr-3 pl-9 text-sm text-[#131820] placeholder:text-[#8C96A6] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EEF1F5] p-1">
              {topics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setTopicFilter(topic)}
                  className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    topicFilter === topic
                      ? 'bg-white text-[#131820] shadow-xs'
                      : 'text-[#525B6B] hover:text-[#131820]'
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#E2E6EC] bg-white">
            {filtered.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-[#525B6B]">
                No problems match your current search or filter.
              </p>
            ) : (
              <ul className="divide-y divide-[#EEF1F5]">
                {filtered.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#FAFBFD] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenSolution(item)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E7787]">
                        <span>{item.topic}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.steps.length} steps</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatDate(item.createdAt)}</span>
                      </div>
                      <p className="mt-1 font-display text-base font-semibold text-[#131820]">
                        {item.title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#525B6B]">
                        <span className="truncate max-w-lg">
                          <MathFormula latex={item.normalizedProblemLatex} />
                        </span>
                        <span className="text-[#1D4ED8] font-medium">
                          = <MathFormula latex={item.finalAnswerLatex} />
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.graph?.plottable && item.graph.functions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onPlotGraph(item.graph!)}
                          aria-label={`Plot ${item.title}`}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#E2E6EC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#525B6B] hover:border-[#CBD2DC] hover:text-[#131820] whitespace-nowrap shrink-0"
                        >
                          <LineChart className="h-3.5 w-3.5" />
                          <span>Graph</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenSolution(item)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#E2E6EC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#131820] hover:border-[#1D4ED8] hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
                      >
                        <span>Review</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSolution(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="cursor-pointer rounded-md p-1.5 text-[#6E7787] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
