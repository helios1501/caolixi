import { useCallback, useEffect, useRef, useState } from 'react';
import './ScratchCanvas.scss';

export interface ScratchCanvasProps {
  /** Percentage of the surface that must be erased before revealing (0-100). */
  threshold?: number;
  onReveal?: () => void;
  /** Rendered underneath the scratch layer. */
  children?: React.ReactNode;
  disabled?: boolean;
  /** Hides the foil layer entirely once the envelope has been opened. */
  revealed?: boolean;
}

interface Point {
  x: number;
  y: number;
}

/**
 * Canvas-based scratch card.
 * Purely visual: it never decides the prize, it only reports when the user
 * has erased enough of the foil layer to trigger a reveal request.
 */
export default function ScratchCanvas({
  threshold = 55,
  onReveal,
  children,
  disabled = false,
  revealed = false,
}: ScratchCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<Point | null>(null);
  const progressRef = useRef(0);
  const revealedRef = useRef(false);
  const [progress, setProgress] = useState(0);

  const reveal = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    onReveal?.();
  }, [onReveal]);

  const measureProgress = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx) return;

    const { width, height } = canvas;
    if (width === 0 || height === 0) return;

    const imageData = ctx.getImageData(0, 0, width, height).data;
    let transparent = 0;
    // Sample every 4th pixel for performance.
    for (let i = 3; i < imageData.length; i += 16) {
      if (imageData[i] < 40) transparent += 1;
    }
    const sampled = Math.ceil(imageData.length / 16);
    const ratio = sampled > 0 ? transparent / sampled : 0;
    const percent = Math.min(100, Math.round(ratio * 100));
    progressRef.current = percent;
    setProgress(percent);

    if (percent >= threshold) {
      reveal();
    }
  }, [reveal, threshold]);

  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(Math.floor(rect.width), 1);
    const height = Math.max(Math.floor(rect.height), 1);

    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Gold foil layer with subtle pattern.
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#e8b84b');
    gradient.addColorStop(0.5, '#f5d894');
    gradient.addColorStop(1, '#d29f33');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#8a6414';
    ctx.lineWidth = 2;
    for (let i = -height; i < width; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + height, height);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(90, 60, 10, 0.75)';
    ctx.font = `600 ${Math.max(14, Math.round(width / 18))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Cào để mở', width / 2, height / 2);

    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 42;

    ctxRef.current = ctx;
    progressRef.current = 0;
    setProgress(0);
    revealedRef.current = false;
  }, []);

  useEffect(() => {
    setupCanvas();
    const onResize = () => setupCanvas();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [setupCanvas]);

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    event.preventDefault();
    const ctx = ctxRef.current;
    if (!ctx) return;
    drawingRef.current = true;
    lastPointRef.current = pointFromEvent(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    ctx.beginPath();
    ctx.arc(lastPointRef.current.x, lastPointRef.current.y, 21, 0, Math.PI * 2);
    ctx.fill();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled || !drawingRef.current) return;
    event.preventDefault();
    const ctx = ctxRef.current;
    const last = lastPointRef.current;
    if (!ctx || !last) return;

    const point = pointFromEvent(event);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    lastPointRef.current = point;

    if (progressRef.current % 4 === 0) {
      measureProgress();
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    measureProgress();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      reveal();
    }
  };

  return (
    <div className="scratch">
      <div className={`scratch__stage${revealed ? ' scratch__stage--revealed' : ''}`}>
        <div className="scratch__content">{children}</div>
        <canvas
          ref={canvasRef}
          className={`scratch__canvas${revealed ? ' scratch__canvas--hidden' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onKeyDown={handleKeyDown}
          role="button"
          tabIndex={0}
          aria-label={`Vùng cào lì xì, đã cào ${progress}%. Nhấn Enter để xem kết quả`}
        />
      </div>
      {!revealed && (
        <div className="scratch__meta">
          <div
            className="scratch__bar"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="scratch__bar-fill" style={{ width: `${progress}%` }} />
          </div>
          <span className="scratch__percent">{progress}%</span>
          <button type="button" className="btn btn--gold scratch__manual" onClick={reveal}>
            Xem kết quả ngay
          </button>
        </div>
      )}
    </div>
  );
}
