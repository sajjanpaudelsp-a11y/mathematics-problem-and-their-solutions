import { useEffect, useRef } from 'react';
import katex from 'katex';

interface MathFormulaProps {
  latex: string;
  display?: boolean;
  className?: string;
}

/**
 * Renders LaTeX mathematics safely via KaTeX with trust: false.
 */
export function MathFormula({ latex, display = false, className = '' }: MathFormulaProps) {
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const cleaned = (latex ?? '').trim();
    if (!cleaned) {
      el.textContent = '';
      return;
    }

    try {
      katex.render(cleaned, el, {
        displayMode: display,
        throwOnError: false,
        strict: 'ignore',
        trust: false,
        output: 'htmlAndMathml',
      });
    } catch {
      el.textContent = cleaned;
    }
  }, [latex, display]);

  return (
    <span
      ref={containerRef}
      className={`${display ? 'block w-full overflow-x-auto py-1' : 'inline-block align-middle'} ${className}`}
    />
  );
}
