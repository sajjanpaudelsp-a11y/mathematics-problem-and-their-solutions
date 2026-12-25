import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Plus, RotateCcw, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import type { GraphConfig } from '../types';
import {
  compileMathExpression,
  formatCoord,
  numericDerivative,
  simpsonIntegral,
} from '../lib/mathParser';
import { GRAPH_COLORS, GRAPH_PRESETS } from '../lib/examples';

interface PlottedFn {
  id: string;
  expression: string;
  label: string;
  color: string;
  visible: boolean;
}

interface GrapherViewProps {
  initialGraph?: GraphConfig | null;
  onClearInitial?: () => void;
}

function niceStep(rawStep: number): number {
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1e-9))));
  const frac = rawStep / pow;
  if (frac <= 1.5) return 1 * pow;
  if (frac <= 3.5) return 2 * pow;
  if (frac <= 7.5) return 5 * pow;
  return 10 * pow;
}

export function GrapherView({ initialGraph, onClearInitial }: GrapherViewProps) {
  const [functions, setFunctions] = useState<PlottedFn[]>(() => [
    { id: 'fn-1', expression: 'x^2 - 4*x + 3', label: 'f(x)', color: GRAPH_COLORS[0], visible: true },
    { id: 'fn-2', expression: 'x - 1', label: 'g(x)', color: GRAPH_COLORS[1], visible: true },
  ]);
  const [xMin, setXMin] = useState(-4);
  const [xMax, setXMax] = useState(8);
  const [yMin, setYMin] = useState(-4);
  const [yMax, setYMax] = useState(8);
  const [extraPoints, setExtraPoints] = useState<Array<{ x: number; y: number; label: string }>>([]);

  // Calculus overlays
  const [showTangent, setShowTangent] = useState(false);
  const [tangentX, setTangentX] = useState(2);
  const [showIntegral, setShowIntegral] = useState(false);
  const [intA, setIntA] = useState(0);
  const [intB, setIntB] = useState(3);

  // Hover & drag state
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 760, height: 500 });
  const [hoverMath, setHoverMath] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origXMin: number; origXMax: number; origYMin: number; origYMax: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origXMin: -4,
    origXMax: 8,
    origYMin: -4,
    origYMax: 8,
  });

  // Load graph from a solved problem when passed in
  useEffect(() => {
    if (!initialGraph || !initialGraph.plottable || initialGraph.functions.length === 0) return;

    const loaded = initialGraph.functions.slice(0, 4).map((f, idx) => ({
      id: `init-${idx}-${Date.now()}`,
      expression: f.expression,
      label: f.label || `f${idx + 1}(x)`,
      color: f.color || GRAPH_COLORS[idx % GRAPH_COLORS.length],
      visible: true,
    }));
    setFunctions(loaded);

    const minX = Number.isFinite(initialGraph.domainMinX) ? initialGraph.domainMinX : -6;
    const maxX = Number.isFinite(initialGraph.domainMaxX) && initialGraph.domainMaxX > minX ? initialGraph.domainMaxX : minX + 12;
    setXMin(minX);
    setXMax(maxX);
    const span = maxX - minX;
    setYMin(-span * 0.45);
    setYMax(span * 0.55);
    setTangentX(Number(((minX + maxX) / 2).toFixed(2)));
    setIntA(Number((minX + span * 0.25).toFixed(2)));
    setIntB(Number((minX + span * 0.75).toFixed(2)));
    setExtraPoints(Array.isArray(initialGraph.keyPoints) ? initialGraph.keyPoints : []);
    onClearInitial?.();
  }, [initialGraph, onClearInitial]);

  // Resize observer for crisp HiDPI canvas
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, Math.floor(entry.contentRect.width));
        const h = Math.max(360, Math.min(540, Math.floor(w * 0.62)));
        setCanvasSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const compiled = useMemo(
    () =>
      functions.map((f) => ({
        ...f,
        ...compileMathExpression(f.expression),
      })),
    [functions]
  );

  const primaryCompiled = compiled.find((c) => c.visible && c.fn);

  // Numerical analysis for primary function
  const tangentMetrics = useMemo(() => {
    if (!primaryCompiled?.fn) return null;
    const y0 = primaryCompiled.fn(tangentX);
    const slope = numericDerivative(primaryCompiled.fn, tangentX);
    return { y0, slope };
  }, [primaryCompiled, tangentX]);

  const integralValue = useMemo(() => {
    if (!primaryCompiled?.fn || !showIntegral) return null;
    return simpsonIntegral(primaryCompiled.fn, intA, intB, 240);
  }, [primaryCompiled, showIntegral, intA, intB]);

  // Detect real roots along current x range by sign change sampling
  const autoRoots = useMemo(() => {
    if (!primaryCompiled?.fn) return [];
    const fn = primaryCompiled.fn;
    const samples = 240;
    const dx = (xMax - xMin) / samples;
    const roots: number[] = [];
    let prevX = xMin;
    let prevY = fn(prevX);

    for (let i = 1; i <= samples; i++) {
      const cx = xMin + i * dx;
      const cy = fn(cx);
      if (Number.isFinite(prevY) && Number.isFinite(cy)) {
        if (Math.abs(cy) < 1e-6) {
          roots.push(cx);
        } else if (prevY * cy < 0) {
          // Bisection refinement
          let lo = prevX;
          let hi = cx;
          let fLo = prevY;
          for (let iter = 0; iter < 18; iter++) {
            const mid = (lo + hi) / 2;
            const fMid = fn(mid);
            if (!Number.isFinite(fMid)) break;
            if (fLo * fMid <= 0) {
              hi = mid;
            } else {
              lo = mid;
              fLo = fMid;
            }
          }
          const root = (lo + hi) / 2;
          if (!roots.some((r) => Math.abs(r - root) < dx * 1.5)) {
            roots.push(root);
          }
        }
      }
      prevX = cx;
      prevY = cy;
      if (roots.length >= 8) break;
    }
    return roots;
  }, [primaryCompiled, xMin, xMax]);

  // Draw coordinate plane and curves
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = canvasSize;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const toPxX = (x: number) => ((x - xMin) / (xMax - xMin)) * width;
    const toPxY = (y: number) => height - ((y - yMin) / (yMax - yMin)) * height;

    // Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Grid lines
    const stepX = niceStep((xMax - xMin) / 10);
    const stepY = niceStep((yMax - yMin) / 8);

    ctx.lineWidth = 1;
    ctx.strokeStyle = '#EEF1F5';
    ctx.beginPath();
    const startX = Math.floor(xMin / stepX) * stepX;
    for (let gx = startX; gx <= xMax; gx += stepX) {
      const px = Math.round(toPxX(gx)) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
    }
    const startY = Math.floor(yMin / stepY) * stepY;
    for (let gy = startY; gy <= yMax; gy += stepY) {
      const py = Math.round(toPxY(gy)) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
    }
    ctx.stroke();

    // Principal axes
    ctx.strokeStyle = '#8C96A6';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (xMin <= 0 && xMax >= 0) {
      const px0 = Math.round(toPxX(0)) + 0.5;
      ctx.moveTo(px0, 0);
      ctx.lineTo(px0, height);
    }
    if (yMin <= 0 && yMax >= 0) {
      const py0 = Math.round(toPxY(0)) + 0.5;
      ctx.moveTo(0, py0);
      ctx.lineTo(width, py0);
    }
    ctx.stroke();

    // Axis tick labels
    ctx.font = '11px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#6E7787';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const axisY = Math.min(Math.max(toPxY(0), 6), height - 18);
    for (let gx = startX; gx <= xMax; gx += stepX) {
      if (Math.abs(gx) < stepX * 0.01) continue;
      const px = toPxX(gx);
      if (px < 16 || px > width - 16) continue;
      ctx.fillText(formatCoord(gx), px, axisY + 5);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const axisX = Math.min(Math.max(toPxX(0), 34), width - 6);
    for (let gy = startY; gy <= yMax; gy += stepY) {
      if (Math.abs(gy) < stepY * 0.01) continue;
      const py = toPxY(gy);
      if (py < 12 || py > height - 12) continue;
      ctx.fillText(formatCoord(gy), axisX - 6, py);
    }

    // Integral shaded region for primary function
    if (showIntegral && primaryCompiled?.fn) {
      const lo = Math.min(intA, intB);
      const hi = Math.max(intA, intB);
      const fn = primaryCompiled.fn;
      const steps = 160;
      const py0 = toPxY(0);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(toPxX(lo), py0);
      for (let i = 0; i <= steps; i++) {
        const cx = lo + ((hi - lo) * i) / steps;
        const cy = fn(cx);
        if (Number.isFinite(cy)) {
          ctx.lineTo(toPxX(cx), toPxY(cy));
        }
      }
      ctx.lineTo(toPxX(hi), py0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(29, 78, 216, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(29, 78, 216, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(toPxX(lo), py0);
      ctx.lineTo(toPxX(lo), toPxY(fn(lo)));
      ctx.moveTo(toPxX(hi), py0);
      ctx.lineTo(toPxX(hi), toPxY(fn(hi)));
      ctx.stroke();
      ctx.restore();
    }

    // Plot each visible function curve
    const sampleCount = Math.max(width * 2, 700);
    for (const item of compiled) {
      if (!item.visible || !item.fn) continue;
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();

      let drawing = false;
      let prevPy = 0;
      const ySpanPx = height;

      for (let i = 0; i <= sampleCount; i++) {
        const px = (i / sampleCount) * width;
        const x = xMin + (i / sampleCount) * (xMax - xMin);
        const y = item.fn(x);
        if (!Number.isFinite(y)) {
          drawing = false;
          continue;
        }
        const py = toPxY(y);
        // Break vertical asymptote jumps cleanly
        if (drawing && Math.abs(py - prevPy) > ySpanPx * 1.4) {
          drawing = false;
        }
        if (py < -ySpanPx * 2 || py > ySpanPx * 3) {
          drawing = false;
          continue;
        }
        if (!drawing) {
          ctx.moveTo(px, py);
          drawing = true;
        } else {
          ctx.lineTo(px, py);
        }
        prevPy = py;
      }
      ctx.stroke();
    }

    // Tangent line overlay
    if (showTangent && primaryCompiled?.fn && tangentMetrics && Number.isFinite(tangentMetrics.y0) && Number.isFinite(tangentMetrics.slope)) {
      const { y0, slope } = tangentMetrics;
      const tx1 = xMin;
      const ty1 = y0 + slope * (tx1 - tangentX);
      const tx2 = xMax;
      const ty2 = y0 + slope * (tx2 - tangentX);

      ctx.save();
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(toPxX(tx1), toPxY(ty1));
      ctx.lineTo(toPxX(tx2), toPxY(ty2));
      ctx.stroke();
      ctx.setLineDash([]);

      // Point of tangency
      const ptX = toPxX(tangentX);
      const ptY = toPxY(y0);
      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.arc(ptX, ptY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Notable points (from solved problem or detected roots)
    const drawDot = (x: number, y: number, color: string, label?: string) => {
      const px = toPxX(x);
      const py = toPxY(y);
      if (px < -10 || px > width + 10 || py < -10 || py > height + 10) return;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (label) {
        ctx.font = '500 11px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#131820';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(label, px + 7, py - 5);
      }
    };

    if (extraPoints.length > 0) {
      extraPoints.forEach((pt) => {
        if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
          drawDot(pt.x, pt.y, '#047857', pt.label);
        }
      });
    } else {
      autoRoots.forEach((rx) => drawDot(rx, 0, '#1D4ED8'));
    }

    // Crosshair hover guide
    if (hoverMath) {
      const hx = toPxX(hoverMath.x);
      ctx.save();
      ctx.strokeStyle = 'rgba(19, 24, 32, 0.2)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, 0);
      ctx.lineTo(hx, height);
      ctx.stroke();
      ctx.restore();

      for (const item of compiled) {
        if (!item.visible || !item.fn) continue;
        const fy = item.fn(hoverMath.x);
        if (Number.isFinite(fy)) {
          drawDot(hoverMath.x, fy, item.color);
        }
      }
    }
  }, [compiled, canvasSize, xMin, xMax, yMin, yMax, showTangent, tangentX, tangentMetrics, showIntegral, intA, intB, primaryCompiled, extraPoints, autoRoots, hoverMath]);

  function zoomBy(factor: number) {
    const cx = (xMin + xMax) / 2;
    const cy = (yMin + yMax) / 2;
    const halfX = ((xMax - xMin) / 2) * factor;
    const halfY = ((yMax - yMin) / 2) * factor;
    setXMin(cx - halfX);
    setXMax(cx + halfX);
    setYMin(cy - halfY);
    setYMax(cy + halfY);
  }

  function resetView() {
    setXMin(-5);
    setXMax(7);
    setYMin(-5);
    setYMax(7);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origXMin: xMin,
      origXMax: xMax,
      origYMin: yMin,
      origYMax: yMax,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const mx = xMin + (px / rect.width) * (xMax - xMin);
    const my = yMax - (py / rect.height) * (yMax - yMin);
    setHoverMath({ x: mx, y: my });

    if (dragRef.current.active) {
      const dxPx = e.clientX - dragRef.current.startX;
      const dyPx = e.clientY - dragRef.current.startY;
      const xRange = dragRef.current.origXMax - dragRef.current.origXMin;
      const yRange = dragRef.current.origYMax - dragRef.current.origYMin;
      const shiftX = (dxPx / rect.width) * xRange;
      const shiftY = (dyPx / rect.height) * yRange;
      setXMin(dragRef.current.origXMin - shiftX);
      setXMax(dragRef.current.origXMax - shiftX);
      setYMin(dragRef.current.origYMin + shiftY);
      setYMax(dragRef.current.origYMax + shiftY);
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured
    }
  }

  function handleWheel(e: React.WheelEvent<HTMLCanvasElement>) {
    e.preventDefault();
    zoomBy(e.deltaY > 0 ? 1.15 : 0.87);
  }

  function addFunction() {
    if (functions.length >= 4) return;
    const idx = functions.length;
    const names = ['f(x)', 'g(x)', 'h(x)', 'p(x)'];
    setFunctions((prev) => [
      ...prev,
      {
        id: `fn-${Date.now()}`,
        expression: '',
        label: names[idx] || `f${idx + 1}(x)`,
        color: GRAPH_COLORS[idx % GRAPH_COLORS.length],
        visible: true,
      },
    ]);
  }

  function applyPreset(presetIdx: number) {
    const preset = GRAPH_PRESETS[presetIdx];
    if (!preset) return;
    setFunctions(
      preset.expressions.map((item, idx) => ({
        id: `preset-${presetIdx}-${idx}`,
        expression: item.expression,
        label: item.label,
        color: GRAPH_COLORS[idx % GRAPH_COLORS.length],
        visible: true,
      }))
    );
    setExtraPoints([]);
    setXMin(preset.domainMinX);
    setXMax(preset.domainMaxX);
    const span = preset.domainMaxX - preset.domainMinX;
    setYMin(-span * 0.45);
    setYMax(span * 0.5);
    setTangentX(Number(((preset.domainMinX + preset.domainMaxX) / 2).toFixed(2)));
    setIntA(Number((preset.domainMinX + span * 0.25).toFixed(2)));
    setIntB(Number((preset.domainMinX + span * 0.75).toFixed(2)));
  }

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-8 sm:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#131820] sm:text-3xl">
            Interactive Function Grapher
          </h1>
          <p className="mt-1 text-sm text-[#525B6B]">
            Plot multiple curves, drag to pan, scroll to zoom, and inspect tangent slopes or definite integrals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#EEF1F5] p-1">
          {GRAPH_PRESETS.map((preset, idx) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => applyPreset(idx)}
              className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-[#525B6B] transition-colors hover:bg-white hover:text-[#131820] whitespace-nowrap shrink-0"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(310px,1fr)] lg:items-start">
        {/* Left: Interactive Coordinate Plane */}
        <section className="overflow-hidden rounded-xl border border-[#E2E6EC] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E6EC] px-4 py-3">
            <div className="font-mono text-xs text-[#525B6B] tabular-nums">
              {hoverMath ? (
                <span>
                  x = <strong className="font-medium text-[#131820]">{formatCoord(hoverMath.x)}</strong>
                  {compiled
                    .filter((c) => c.visible && c.fn)
                    .map((c) => (
                      <span key={c.id} className="ml-3">
                        <span style={{ color: c.color }}>{c.label}</span> ={' '}
                        <strong className="font-medium text-[#131820]">
                          {formatCoord(c.fn!(hoverMath.x))}
                        </strong>
                      </span>
                    ))}
                </span>
              ) : (
                <span>Hover graph to trace coordinates · Drag to pan</span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => zoomBy(0.75)}
                aria-label="Zoom in"
                className="cursor-pointer rounded-md p-1.5 text-[#525B6B] transition-colors hover:bg-[#F1F3F6] hover:text-[#131820]"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => zoomBy(1.33)}
                aria-label="Zoom out"
                className="cursor-pointer rounded-md p-1.5 text-[#525B6B] transition-colors hover:bg-[#F1F3F6] hover:text-[#131820]"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={resetView}
                aria-label="Reset view"
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#525B6B] transition-colors hover:bg-[#F1F3F6] hover:text-[#131820] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div ref={wrapRef} className="relative w-full select-none">
            <canvas
              ref={canvasRef}
              style={{ width: canvasSize.width, height: canvasSize.height }}
              className="block w-full cursor-grab active:cursor-grabbing touch-none"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={() => {
                setHoverMath(null);
                dragRef.current.active = false;
              }}
              onWheel={handleWheel}
            />
          </div>

          {(autoRoots.length > 0 || extraPoints.length > 0) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#E2E6EC] bg-[#FAFBFD] px-4 py-2.5 text-xs text-[#525B6B]">
              <span className="font-medium text-[#131820]">
                {extraPoints.length > 0 ? 'Key points:' : 'Roots in view:'}
              </span>
              {extraPoints.length > 0
                ? extraPoints.map((pt, i) => (
                    <span key={`${pt.label}-${i}`} className="font-mono tabular-nums">
                      {pt.label} ({formatCoord(pt.x)}, {formatCoord(pt.y)})
                    </span>
                  ))
                : autoRoots.map((rx, i) => (
                    <span key={i} className="font-mono tabular-nums">
                      ({formatCoord(rx)}, 0)
                    </span>
                  ))}
            </div>
          )}
        </section>

        {/* Right: Function Expressions & Calculus Inspector */}
        <aside className="space-y-5">
          <div className="rounded-xl border border-[#E2E6EC] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#131820]">Expressions</h2>
              {functions.length < 4 && (
                <button
                  type="button"
                  onClick={addFunction}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add curve</span>
                </button>
              )}
            </div>

            <div className="divide-y divide-[#EEF1F5]">
              {compiled.map((item) => (
                <div key={item.id} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: item.visible ? item.color : '#CBD2DC' }}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-xs font-medium text-[#525B6B] w-10 shrink-0">
                      {item.label} =
                    </span>
                    <input
                      type="text"
                      value={item.expression}
                      onChange={(e) =>
                        setFunctions((prev) =>
                          prev.map((f) =>
                            f.id === item.id ? { ...f, expression: e.target.value } : f
                          )
                        )
                      }
                      placeholder="e.g. x^2 - 4"
                      aria-label={`Expression for ${item.label}`}
                      className="min-w-0 flex-1 rounded-md border border-[#E2E6EC] bg-[#FAFBFD] px-2.5 py-1.5 font-mono text-sm text-[#131820] placeholder:text-[#8C96A6] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFunctions((prev) =>
                          prev.map((f) =>
                            f.id === item.id ? { ...f, visible: !f.visible } : f
                          )
                        )
                      }
                      aria-label={item.visible ? `Hide ${item.label}` : `Show ${item.label}`}
                      className="cursor-pointer rounded-md p-1.5 text-[#6E7787] hover:bg-[#F1F3F6] hover:text-[#131820]"
                    >
                      {item.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    </button>
                    {functions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setFunctions((prev) => prev.filter((f) => f.id !== item.id))
                        }
                        aria-label={`Remove ${item.label}`}
                        className="cursor-pointer rounded-md p-1.5 text-[#6E7787] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {item.error && (
                    <p className="mt-1.5 pl-14 text-xs text-[#B91C1C]">Error: {item.error}</p>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-[#6E7787]">
              Supports <span className="font-mono">^</span>, <span className="font-mono">sin</span>,{' '}
              <span className="font-mono">cos</span>, <span className="font-mono">tan</span>,{' '}
              <span className="font-mono">sqrt</span>, <span className="font-mono">ln</span>,{' '}
              <span className="font-mono">exp</span>, <span className="font-mono">abs</span>,{' '}
              <span className="font-mono">pi</span>, and <span className="font-mono">e</span>.
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E6EC] bg-white p-5">
            <h2 className="font-display text-base font-semibold text-[#131820]">
              Calculus Inspector
            </h2>
            <p className="mt-0.5 text-xs text-[#6E7787]">
              Analyzes the first visible curve ({primaryCompiled?.label ?? 'none'}).
            </p>

            {/* Tangent & Derivative */}
            <div className="mt-4 border-t border-[#EEF1F5] pt-4">
              <div className="flex items-center justify-between">
                <label htmlFor="tangent-toggle" className="text-sm font-medium text-[#131820]">
                  Tangent line & derivative
                </label>
                <button
                  id="tangent-toggle"
                  type="button"
                  onClick={() => setShowTangent((v) => !v)}
                  className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    showTangent
                      ? 'bg-[#FFFBEB] text-[#B45309] border border-[#F59E0B]/40'
                      : 'bg-[#F1F3F6] text-[#525B6B] hover:text-[#131820]'
                  }`}
                >
                  {showTangent ? 'Visible' : 'Show'}
                </button>
              </div>
              {showTangent && (
                <div className="mt-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[#525B6B]">
                    <span>Evaluation point (x₀)</span>
                    <span className="font-mono font-medium text-[#131820] tabular-nums">
                      x₀ = {formatCoord(tangentX)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Number(xMin.toFixed(1))}
                    max={Number(xMax.toFixed(1))}
                    step={Math.max((xMax - xMin) / 200, 0.01)}
                    value={Math.min(Math.max(tangentX, xMin), xMax)}
                    onChange={(e) => setTangentX(parseFloat(e.target.value))}
                    aria-label="Tangent evaluation point x0"
                    className="math-slider w-full"
                  />
                  {tangentMetrics && (
                    <div className="flex items-center justify-between rounded-lg bg-[#FAFBFD] px-3 py-2 font-mono text-xs tabular-nums">
                      <span>f(x₀) = {formatCoord(tangentMetrics.y0)}</span>
                      <span className="text-[#B45309] font-medium">
                        f'(x₀) = {formatCoord(tangentMetrics.slope)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Definite Integral */}
            <div className="mt-4 border-t border-[#EEF1F5] pt-4">
              <div className="flex items-center justify-between">
                <label htmlFor="integral-toggle" className="text-sm font-medium text-[#131820]">
                  Definite integral area
                </label>
                <button
                  id="integral-toggle"
                  type="button"
                  onClick={() => setShowIntegral((v) => !v)}
                  className={`cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    showIntegral
                      ? 'bg-[#EFF4FF] text-[#1D4ED8] border border-[#1D4ED8]/30'
                      : 'bg-[#F1F3F6] text-[#525B6B] hover:text-[#131820]'
                  }`}
                >
                  {showIntegral ? 'Visible' : 'Show'}
                </button>
              </div>
              {showIntegral && (
                <div className="mt-3 space-y-3">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs text-[#525B6B]">
                      <span>Lower bound (a)</span>
                      <span className="font-mono font-medium text-[#131820] tabular-nums">
                        a = {formatCoord(intA)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={Number(xMin.toFixed(1))}
                      max={Number(xMax.toFixed(1))}
                      step={Math.max((xMax - xMin) / 200, 0.01)}
                      value={Math.min(Math.max(intA, xMin), xMax)}
                      onChange={(e) => setIntA(parseFloat(e.target.value))}
                      aria-label="Integral lower bound a"
                      className="math-slider w-full"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs text-[#525B6B]">
                      <span>Upper bound (b)</span>
                      <span className="font-mono font-medium text-[#131820] tabular-nums">
                        b = {formatCoord(intB)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={Number(xMin.toFixed(1))}
                      max={Number(xMax.toFixed(1))}
                      step={Math.max((xMax - xMin) / 200, 0.01)}
                      value={Math.min(Math.max(intB, xMin), xMax)}
                      onChange={(e) => setIntB(parseFloat(e.target.value))}
                      aria-label="Integral upper bound b"
                      className="math-slider w-full"
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-[#EFF4FF] px-3 py-2 font-mono text-xs text-[#1E3A8A] tabular-nums">
                    <span>
                      ∫ [{formatCoord(intA)}, {formatCoord(intB)}]
                    </span>
                    <strong className="font-semibold">
                      ≈ {integralValue === null ? 'undef' : formatCoord(integralValue)}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
