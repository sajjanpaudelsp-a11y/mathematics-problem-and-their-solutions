// Safe recursive-descent math expression parser and evaluator (no eval / new Function).
// Supports: +, -, *, /, ^, parentheses, implicit multiplication (e.g. 2x, 3(x+1), xsin(x)),
// constants (pi, e), variable x, and common functions.

type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; name: string }
  | { type: 'op'; op: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'absbar' };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

const FUNCTIONS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  ln: Math.log,
  log: (v: number) => Math.log10(v),
  log10: Math.log10,
  log2: Math.log2,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sec: (v: number) => 1 / Math.cos(v),
  csc: (v: number) => 1 / Math.sin(v),
  cot: (v: number) => 1 / Math.tan(v),
};

function sanitizeInput(raw: string): string {
  return raw
    .trim()
    .replace(/^(?:y|f\(x\)|g\(x\)|h\(x\)|p\(x\))\s*=\s*/i, '')
    .replace(/[−–—]/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/√/g, 'sqrt')
    .replace(/\s+/g, '');
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        if (expr[i] === '.') dotCount++;
        numStr += expr[i];
        i++;
      }
      if (dotCount > 1 || numStr === '.') {
        throw new Error(`Invalid number "${numStr}"`);
      }
      tokens.push({ type: 'num', value: parseFloat(numStr) });
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      let name = '';
      while (i < expr.length && /[a-zA-Z0-9]/.test(expr[i])) {
        name += expr[i];
        i++;
      }
      const lower = name.toLowerCase();
      // Support compact identifiers like "2x" already split, or "xs" / "pi" / function names
      if (lower in FUNCTIONS || lower in CONSTANTS || lower === 'x') {
        tokens.push({ type: 'id', name: lower });
      } else {
        // Split unknown multi-letter string into known tokens if possible (e.g. "xsin" -> "x", "sin")
        let remaining = lower;
        let matched = false;
        while (remaining.length > 0) {
          const fnKey = Object.keys(FUNCTIONS).find((k) => remaining.startsWith(k));
          const constKey = Object.keys(CONSTANTS).find((k) => remaining.startsWith(k));
          if (fnKey) {
            tokens.push({ type: 'id', name: fnKey });
            remaining = remaining.slice(fnKey.length);
            matched = true;
          } else if (constKey) {
            tokens.push({ type: 'id', name: constKey });
            remaining = remaining.slice(constKey.length);
            matched = true;
          } else if (remaining.startsWith('x')) {
            tokens.push({ type: 'id', name: 'x' });
            remaining = remaining.slice(1);
            matched = true;
          } else {
            if (!matched) throw new Error(`Unknown identifier "${name}"`);
            throw new Error(`Unknown symbol in "${name}"`);
          }
        }
      }
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'op', op: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    if (ch === '|') {
      tokens.push({ type: 'absbar' });
      i++;
      continue;
    }

    throw new Error(`Unexpected character "${ch}"`);
  }

  // Insert implicit multiplication where appropriate
  const out: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const curr = tokens[idx];
    const prev = out[out.length - 1];
    if (prev) {
      const prevEndsValue =
        prev.type === 'num' ||
        prev.type === 'rparen' ||
        (prev.type === 'id' && !(prev.name in FUNCTIONS));
      const currStartsValue =
        curr.type === 'num' || curr.type === 'lparen' || curr.type === 'id';
      if (prevEndsValue && currStartsValue) {
        out.push({ type: 'op', op: '*' });
      }
    }
    out.push(curr);
  }

  return out;
}

export type CompiledMathFn = (x: number) => number;

export function compileMathExpression(rawExpression: string): {
  fn: CompiledMathFn | null;
  error: string | null;
} {
  const cleaned = sanitizeInput(rawExpression);
  if (!cleaned) {
    return { fn: null, error: null };
  }

  try {
    const tokens = tokenize(cleaned);

    // Validate immediately with a dry compile check by parsing into a closure AST
    type Node = (x: number) => number;
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpression(): Node {
      let left = parseTerm();
      while (peek()?.type === 'op' && ((peek() as { type: 'op'; op: string }).op === '+' || (peek() as { type: 'op'; op: string }).op === '-')) {
        const op = (consume() as { type: 'op'; op: string }).op;
        const right = parseTerm();
        const prevLeft = left;
        left = op === '+' ? (x) => prevLeft(x) + right(x) : (x) => prevLeft(x) - right(x);
      }
      return left;
    }

    function parseTerm(): Node {
      let left = parseUnary();
      while (peek()?.type === 'op' && ((peek() as { type: 'op'; op: string }).op === '*' || (peek() as { type: 'op'; op: string }).op === '/')) {
        const op = (consume() as { type: 'op'; op: string }).op;
        const right = parseUnary();
        const prevLeft = left;
        left = op === '*' ? (x) => prevLeft(x) * right(x) : (x) => prevLeft(x) / right(x);
      }
      return left;
    }

    function parseUnary(): Node {
      const tok = peek();
      if (tok?.type === 'op' && tok.op === '+') {
        consume();
        return parseUnary();
      }
      if (tok?.type === 'op' && tok.op === '-') {
        consume();
        const inner = parseUnary();
        return (x) => -inner(x);
      }
      return parsePower();
    }

    function parsePower(): Node {
      const base = parsePrimary();
      if (peek()?.type === 'op' && (peek() as { type: 'op'; op: string }).op === '^') {
        consume();
        const exponent = parseUnary();
        return (x) => Math.pow(base(x), exponent(x));
      }
      return base;
    }

    function parsePrimary(): Node {
      const tok = peek();
      if (!tok) {
        throw new Error('Unexpected end of expression');
      }

      if (tok.type === 'num') {
        consume();
        const v = tok.value;
        return () => v;
      }

      if (tok.type === 'lparen') {
        consume();
        const inner = parseExpression();
        if (peek()?.type !== 'rparen') {
          throw new Error('Missing closing parenthesis');
        }
        consume();
        return inner;
      }

      if (tok.type === 'absbar') {
        consume();
        const inner = parseExpression();
        if (peek()?.type !== 'absbar') {
          throw new Error('Missing closing | bar');
        }
        consume();
        return (x) => Math.abs(inner(x));
      }

      if (tok.type === 'id') {
        consume();
        if (tok.name === 'x') {
          return (x) => x;
        }
        if (tok.name in CONSTANTS) {
          const c = CONSTANTS[tok.name];
          return () => c;
        }
        if (tok.name in FUNCTIONS) {
          const fnImpl = FUNCTIONS[tok.name];
          let argNode: Node;
          if (peek()?.type === 'lparen') {
            consume();
            argNode = parseExpression();
            if (peek()?.type !== 'rparen') {
              throw new Error(`Missing closing parenthesis after ${tok.name}(`);
            }
            consume();
          } else {
            argNode = parsePower();
          }
          return (x) => fnImpl(argNode(x));
        }
        throw new Error(`Unknown identifier "${tok.name}"`);
      }

      throw new Error('Invalid syntax in expression');
    }

    const rootNode = parseExpression();
    if (pos < tokens.length) {
      throw new Error('Unexpected extra input');
    }

    return {
      fn: (x: number) => {
        try {
          return rootNode(x);
        } catch {
          return NaN;
        }
      },
      error: null,
    };
  } catch (err) {
    return {
      fn: null,
      error: err instanceof Error ? err.message : 'Invalid math expression',
    };
  }
}

export function numericDerivative(fn: CompiledMathFn, x: number): number {
  const h = 1e-5;
  const fPlus = fn(x + h);
  const fMinus = fn(x - h);
  if (!Number.isFinite(fPlus) || !Number.isFinite(fMinus)) return NaN;
  return (fPlus - fMinus) / (2 * h);
}

export function simpsonIntegral(fn: CompiledMathFn, a: number, b: number, steps = 200): number {
  if (a === b) return 0;
  const sign = a < b ? 1 : -1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (hi - lo) / n;

  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const x = lo + i * h;
    const y = fn(x);
    if (!Number.isFinite(y)) return NaN;
    const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += weight * y;
  }
  return sign * (h / 3) * sum;
}

export function formatCoord(n: number): string {
  if (!Number.isFinite(n)) return 'undef';
  if (Math.abs(n) < 1e-7) return '0';
  if (Math.abs(n) >= 10000 || (Math.abs(n) > 0 && Math.abs(n) < 0.001)) {
    return n.toExponential(2);
  }
  return Number(n.toFixed(3)).toString();
}
