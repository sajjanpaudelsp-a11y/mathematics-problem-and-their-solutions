import { Plus } from 'lucide-react';
import type { AppView } from '../types';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onNewProblem: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'solver', label: 'Solver' },
  { id: 'grapher', label: 'Grapher' },
  { id: 'practice', label: 'Practice' },
  { id: 'history', label: 'History' },
];

export function TopBar({ activeView, onNavigate, onNewProblem }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E6EC] bg-[#FFFFFF]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-8">
        {/* Zone 1: Brand wordmark only */}
        <button
          type="button"
          onClick={() => onNavigate('solver')}
          className="font-display cursor-pointer text-[20px] font-bold tracking-tight text-[#131820] whitespace-nowrap shrink-0"
        >
          ProofDesk
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative cursor-pointer py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#131820]'
                    : 'text-[#525B6B] hover:text-[#131820]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 -bottom-[21px] left-0 h-[2px] bg-[#1D4ED8]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={onNewProblem}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Problem</span>
        </button>
      </div>

      {/* Compact mobile nav bar */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-around border-t border-[#E2E6EC] px-2 py-1.5"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-[#EFF4FF] text-[#1D4ED8]'
                  : 'text-[#525B6B] hover:text-[#131820]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
