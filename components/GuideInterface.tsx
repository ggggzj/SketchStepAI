"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  FlipHorizontal,
  Grid3x3,
  ImageIcon,
  Layers,
  Loader2,
  Upload,
} from "lucide-react";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { StageCanvas } from "@/components/StageCanvas";
import type { StageShape } from "@/lib/shapeTypes";

const ORIGINAL_SRC = "/mock/original.svg";

const STEPS = [
  {
    id: 1,
    title: "Simplify",
    subtitle: "Basic shapes: circles, squares, triangles",
    mockSrc: "/mock/step1-shapes.svg",
  },
  {
    id: 2,
    title: "Proportions",
    subtitle: "Rule of thirds and alignment guides",
    mockSrc: "/mock/step2-grid.svg",
  },
  {
    id: 3,
    title: "Values",
    subtitle: "Shadow, mid-tone, and highlight",
    mockSrc: "/mock/step3-values.svg",
  },
  {
    id: 4,
    title: "Contour",
    subtitle: "Clean, high-contrast line drawing",
    mockSrc: "/mock/step4-contour.svg",
  },
] as const;

function readFileAsBase64(file: File): Promise<{ base64: string; mediaType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("Could not read file."));
        return;
      }
      const comma = result.indexOf(",");
      if (comma < 0) {
        reject(new Error("Invalid data URL."));
        return;
      }
      const header = result.slice(0, comma);
      const base64 = result.slice(comma + 1);
      const m = header.match(/^data:([^;]+);base64$/);
      const mediaType = m?.[1] && m[1].startsWith("image/") ? m[1] : file.type || "image/jpeg";
      resolve({ base64, mediaType });
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

function GridOverlay({ className }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none absolute inset-0 z-10 opacity-40 ${className ?? ""}`}
      style={{
        backgroundImage: `
          linear-gradient(to right, rgba(148,163,184,0.5) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(148,163,184,0.5) 1px, transparent 1px)
        `,
        backgroundSize: "10% 10%",
      }}
      aria-hidden
    />
  );
}

type FrameProps = {
  label: string;
  children: ReactNode;
  mirror: boolean;
  showGrid: boolean;
};

function Frame({ label, children, mirror, showGrid }: FrameProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <div className="relative min-h-[220px] flex-1 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-inner dark:border-slate-700 dark:bg-slate-900/80">
        <div
          className="relative h-full min-h-[220px] w-full md:min-h-[320px]"
          style={{ transform: mirror ? "scaleX(-1)" : undefined }}
        >
          {children}
          {showGrid ? <GridOverlay /> : null}
        </div>
      </div>
    </div>
  );
}

export function GuideInterface() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [currentStep, setCurrentStep] = useState(1);
  const [guideOpacity, setGuideOpacity] = useState(72);
  const [mirror, setMirror] = useState(false);
  const [gridOverlay, setGridOverlay] = useState(false);

  const [referenceUrl, setReferenceUrl] = useState<string | null>(null);
  const [shapes, setShapes] = useState<StageShape[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const stepIndex = currentStep - 1;
  const active = STEPS[stepIndex];

  const displaySrc = referenceUrl ?? ORIGINAL_SRC;

  const goPrev = useCallback(() => {
    setCurrentStep((s) => Math.max(1, s - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentStep((s) => Math.min(STEPS.length, s + 1));
  }, []);

  const stepperItems = useMemo(
    () =>
      STEPS.map((s) => ({
        ...s,
        isActive: s.id === currentStep,
        isDone: s.id < currentStep,
      })),
    [currentStep]
  );

  const runAnalyze = useCallback(async (file: File) => {
    setAnalyzing(true);
    setAnalyzeError(null);
    setShapes([]);
    try {
      const { base64, mediaType } = await readFileAsBase64(file);
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64, mediaType }),
      });
      const data = (await res.json()) as { shapes?: StageShape[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Analysis failed");
      }
      setShapes(Array.isArray(data.shapes) ? data.shapes : []);
    } catch (e) {
      setAnalyzeError(e instanceof Error ? e.message : "Analysis failed");
      setShapes([]);
    } finally {
      setAnalyzing(false);
    }
  }, []);

  const onReferenceFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file || !file.type.startsWith("image/")) return;

      if (referenceUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(referenceUrl);
      }
      const url = URL.createObjectURL(file);
      setReferenceUrl(url);
      void runAnalyze(file);
    },
    [referenceUrl, runAnalyze]
  );

  const openFilePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const guideOpacity01 = guideOpacity / 100;

  return (
    <div className="flex min-h-screen flex-col bg-[#f8fafc] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-hidden
        tabIndex={-1}
        onChange={onReferenceFile}
      />

      <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800 md:px-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900">
            <Layers className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">SketchStep</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              A step-by-step GPS for pencil-and-paper drawing
            </p>
          </div>
        </div>
        <span className="hidden rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 sm:inline">
          Stage 1 live · Steps 2–4 mock
        </span>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-4 p-4 md:flex-row md:gap-6 md:p-6">
        <Frame label="Reference" mirror={mirror} showGrid={gridOverlay}>
          <div className="relative h-full w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={displaySrc}
              alt="Reference photo"
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />
            <button
              type="button"
              onClick={openFilePicker}
              className="absolute inset-0 z-20 flex cursor-pointer flex-col items-center justify-center gap-2 bg-black/0 transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
              aria-label="Upload reference photo"
            >
              <span className="pointer-events-none flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm dark:bg-slate-800/90 dark:text-slate-200">
                <Upload className="h-3.5 w-3.5" aria-hidden />
                {referenceUrl ? "Replace photo" : "Click to upload"}
              </span>
            </button>
          </div>
        </Frame>

        <Frame label="Step guide" mirror={mirror} showGrid={gridOverlay}>
          {currentStep === 1 && referenceUrl ? (
            <div className="relative h-full w-full">
              {analyzing ? (
                <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-slate-100/90 dark:bg-slate-900/90">
                  <Loader2 className="h-10 w-10 animate-spin text-slate-600 dark:text-slate-300" aria-hidden />
                  <p className="text-sm text-slate-600 dark:text-slate-400">Analyzing structure…</p>
                  <span className="sr-only" role="status">
                    Loading analysis
                  </span>
                </div>
              ) : null}
              {analyzeError ? (
                <div className="absolute bottom-2 left-2 right-2 z-30 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/80 dark:text-red-200">
                  {analyzeError}
                </div>
              ) : null}
              <StageCanvas
                imageSrc={referenceUrl}
                shapes={shapes}
                opacity={guideOpacity01}
                className={analyzing ? "opacity-40" : ""}
              />
            </div>
          ) : (
            <div className="relative h-full w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={displaySrc}
                alt=""
                className="absolute inset-0 h-full w-full object-contain"
                aria-hidden
              />
              <AnimatePresence mode="wait">
                <motion.div
                  key={active.id}
                  className="absolute inset-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: guideOpacity / 100 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={active.mockSrc}
                    alt={`${active.title} guide overlay`}
                    className="h-full w-full object-contain"
                  />
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </Frame>
      </main>

      <section className="shrink-0 space-y-4 border-t border-slate-200 bg-white/90 px-4 py-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 md:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setMirror((m) => !m)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                mirror
                  ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                  : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700"
              }`}
              aria-pressed={mirror}
            >
              <FlipHorizontal className="h-4 w-4" aria-hidden />
              Mirror
            </button>
            <button
              type="button"
              onClick={() => setGridOverlay((g) => !g)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                gridOverlay
                  ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                  : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700"
              }`}
              aria-pressed={gridOverlay}
            >
              <Grid3x3 className="h-4 w-4" aria-hidden />
              Grid
            </button>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2 lg:max-w-md lg:flex-none">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <ImageIcon className="h-4 w-4 shrink-0" aria-hidden />
                Guide opacity
              </span>
              <span className="tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {guideOpacity}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={guideOpacity}
              onChange={(e) => setGuideOpacity(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-slate-900 dark:accent-white"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={guideOpacity}
              aria-label="Guide overlay opacity"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-800/50">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Step {currentStep} of {STEPS.length} · {active.title}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {active.subtitle}
              </p>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={goPrev}
                disabled={currentStep <= 1}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-white disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="Previous step"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                disabled={currentStep >= STEPS.length}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-white disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
                aria-label="Next step"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>

          <nav aria-label="Lesson steps" className="flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-2">
            {stepperItems.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setCurrentStep(s.id)}
                className={`flex flex-1 flex-col rounded-lg border px-3 py-2.5 text-left text-sm transition-all ${
                  s.isActive
                    ? "border-slate-900 bg-slate-900 text-white shadow-md dark:border-white dark:bg-white dark:text-slate-900"
                    : s.isDone
                      ? "border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:hover:border-slate-500"
                }`}
              >
                <span className="font-semibold">
                  {s.id}. {s.title}
                </span>
                <span
                  className={`mt-0.5 text-xs ${
                    s.isActive
                      ? "text-slate-200 dark:text-slate-600"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {s.subtitle}
                </span>
              </button>
            ))}
          </nav>
        </div>
      </section>
    </div>
  );
}
