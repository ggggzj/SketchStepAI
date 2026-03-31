"use client";

import { useCallback, useEffect, useRef } from "react";
import type { StageShape } from "@/lib/shapeTypes";

const DEFAULT_STROKE = "#FF7F50";
const DEFAULT_FILL = "rgba(255, 127, 80, 0.18)";

function parseColorOrFallback(color: string, fallback: string): string {
  if (!color || typeof color !== "string") return fallback;
  const c = color.trim();
  if (c === "") return fallback;
  return c;
}

function getContainedImageRect(
  cw: number,
  ch: number,
  nw: number,
  nh: number
) {
  if (nw <= 0 || nh <= 0 || cw <= 0 || ch <= 0) {
    return { ox: 0, oy: 0, w: cw, h: ch, scale: 1 };
  }
  const scale = Math.min(cw / nw, ch / nh);
  const w = nw * scale;
  const h = nh * scale;
  const ox = (cw - w) / 2;
  const oy = (ch - h) / 2;
  return { ox, oy, w, h, scale };
}

type StageCanvasProps = {
  imageSrc: string;
  shapes: StageShape[];
  /** 0–1 opacity for the shape overlay */
  opacity: number;
  className?: string;
};

export function StageCanvas({
  imageSrc,
  shapes,
  opacity,
  className = "",
}: StageCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const shapesRef = useRef(shapes);
  const opacityRef = useRef(opacity);
  shapesRef.current = shapes;
  opacityRef.current = opacity;

  const draw = useCallback(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const img = imageRef.current;
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const shapeList = shapesRef.current;
    const opacityVal = opacityRef.current;

    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    if (cw <= 0 || ch <= 0) return;

    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const { ox, oy, w: dispW, h: dispH } = getContainedImageRect(
      cw,
      ch,
      img.naturalWidth,
      img.naturalHeight
    );

    ctx.drawImage(img, ox, oy, dispW, dispH);

    const alpha = Math.min(1, Math.max(0, opacityVal));
    if (alpha <= 0 || shapeList.length === 0) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2;
    ctx.font = `${Math.max(11, Math.round(dispW * 0.018))}px system-ui, sans-serif`;

    const nx = (v: number) => ox + v * dispW;
    const ny = (v: number) => oy + v * dispH;

    for (const shape of shapeList) {
      const stroke = parseColorOrFallback(shape.color, DEFAULT_STROKE);
      const fill = stroke.startsWith("#")
        ? `${stroke}2e`
        : DEFAULT_FILL;

      ctx.strokeStyle = stroke;
      ctx.fillStyle = fill;

      const rot = (shape.rotation * Math.PI) / 180;

      if (shape.type === "line") {
        ctx.beginPath();
        ctx.moveTo(nx(shape.x), ny(shape.y));
        ctx.lineTo(nx(shape.x + shape.width), ny(shape.y + shape.height));
        ctx.stroke();
        if (shape.label) {
          ctx.fillStyle = stroke;
          ctx.globalAlpha = alpha * 0.9;
          const mx = nx(shape.x + shape.width / 2);
          const my = ny(shape.y + shape.height / 2);
          ctx.fillText(shape.label, mx, my + 4);
          ctx.globalAlpha = alpha;
        }
        continue;
      }

      const boxW = shape.width * dispW;
      const boxH = shape.height * dispH;
      const cx = nx(shape.x + shape.width / 2);
      const cy = ny(shape.y + shape.height / 2);
      const rx = Math.max(boxW / 2, 0.5);
      const ry = Math.max(boxH / 2, 0.5);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);

      if (shape.type === "ellipse") {
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.rect(-boxW / 2, -boxH / 2, boxW, boxH);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();

      if (shape.label) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = stroke;
        ctx.fillText(shape.label, nx(shape.x + shape.width / 2), ny(shape.y + shape.height) + 14);
        ctx.restore();
      }
    }

    ctx.restore();
  }, []);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageRef.current = img;
      draw();
    };
    img.onerror = () => {
      imageRef.current = null;
      draw();
    };
    img.src = imageSrc;
    return () => {
      imageRef.current = null;
    };
  }, [imageSrc, draw]);

  useEffect(() => {
    draw();
  }, [shapes, opacity, draw]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    return () => ro.disconnect();
  }, [draw]);

  return (
    <div
      ref={containerRef}
      className={`relative h-full min-h-[220px] w-full md:min-h-[320px] ${className}`}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        aria-hidden
      />
    </div>
  );
}
