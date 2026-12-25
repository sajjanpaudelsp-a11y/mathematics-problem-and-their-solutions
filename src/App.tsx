import { useCallback, useEffect, useState } from 'react';
import type { AppView, GraphConfig, MathDifficulty, MathSolution } from './types';
import {
  loadHistory,
  loadPracticeStats,
  saveHistory,
  savePracticeStats,
  solveMathProblem,
  type PracticeStats,
} from './lib/api';
import { TopBar } from './components/TopBar';
import { SolverView } from './components/SolverView';
import { GrapherView } from './components/GrapherView';
import { PracticeView } from './components/PracticeView';
import { HistoryView } from './components/HistoryView';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('solver');
  const [history, setHistory] = useState<MathSolution[]>(() => loadHistory());
  const [practiceStats, setPracticeStats] = useState<PracticeStats>(() => loadPracticeStats());

  const [activeSolution, setActiveSolution] = useState<MathSolution | null>(null);
  const [isSolving, setIsSolving] = useState(false);
  const [solveError, setSolveError] = useState<string | null>(null);

  const [pendingGraph, setPendingGraph] = useState<GraphConfig | null>(null);
  const [practiceSeed, setPracticeSeed] = useState<{
    topic: string;
    difficulty: MathDifficulty;
    referenceProblem: string;
  } | null>(null);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    savePracticeStats(practiceStats);
  }, [practiceStats]);

  async function handleSolve(payload: {
    problem: string;
    imageData?: string;
    imageMimeType?: string;
    imagePreview?: string;
  }) {
    setIsSolving(true);
    setSolveError(null);
    setActiveView('solver');
    try {
      const solution = await solveMathProblem(payload);
      setActiveSolution(solution);
      setHistory((prev) => [solution, ...prev.filter((item) => item.id !== solution.id)].slice(0, 40));
    } catch (err) {
      setSolveError(err instanceof Error ? err.message : 'Unable to solve this problem right now.');
    } finally {
      setIsSolving(false);
    }
  }

  function handleNewProblem() {
    setActiveSolution(null);
    setSolveError(null);
    setActiveView('solver');
  }

  function handlePlotGraph(graph: GraphConfig) {
    setPendingGraph(graph);
    setActiveView('grapher');
  }

  const clearPendingGraph = useCallback(() => {
    setPendingGraph(null);
  }, []);

  function handlePracticeSimilar(solution: MathSolution) {
    setPracticeSeed({
      topic: solution.topic || 'Algebra',
      difficulty: solution.difficulty || 'Intermediate',
      referenceProblem: solution.originalInput !== 'Image problem'
        ? solution.originalInput
        : solution.normalizedProblemLatex,
    });
    setActiveView('practice');
  }

  const clearPracticeSeed = useCallback(() => {
    setPracticeSeed(null);
  }, []);

  function handleRecordSolved() {
    setPracticeStats((prev) => ({
      solvedCount: prev.solvedCount + 1,
      streak: prev.streak + 1,
      lastSolvedAt: new Date().toISOString(),
    }));
  }

  function handleOpenHistoryItem(solution: MathSolution) {
    setActiveSolution(solution);
    setSolveError(null);
    setActiveView('solver');
  }

  function handleDeleteHistoryItem(id: string) {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeSolution?.id === id) {
      setActiveSolution(null);
    }
  }

  function handleClearHistory() {
    setHistory([]);
    setActiveSolution(null);
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#131820]">
      <TopBar
        activeView={activeView}
        onNavigate={setActiveView}
        onNewProblem={handleNewProblem}
      />

      <main>
        {activeView === 'solver' && (
          <SolverView
            activeSolution={activeSolution}
            isSolving={isSolving}
            error={solveError}
            onSolve={handleSolve}
            onPlotGraph={handlePlotGraph}
            onPracticeSimilar={handlePracticeSimilar}
            onClearError={() => setSolveError(null)}
          />
        )}

        {activeView === 'grapher' && (
          <GrapherView
            initialGraph={pendingGraph}
            onClearInitial={clearPendingGraph}
          />
        )}

        {activeView === 'practice' && (
          <PracticeView
            stats={practiceStats}
            onRecordSolved={handleRecordSolved}
            seedRequest={practiceSeed}
            onClearSeedRequest={clearPracticeSeed}
          />
        )}

        {activeView === 'history' && (
          <HistoryView
            history={history}
            onOpenSolution={handleOpenHistoryItem}
            onPlotGraph={handlePlotGraph}
            onDeleteSolution={handleDeleteHistoryItem}
            onClearAll={handleClearHistory}
            onStartSolving={handleNewProblem}
          />
        )}
      </main>
    </div>
  );
}
