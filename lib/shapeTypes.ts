export type ShapeType = "ellipse" | "rect" | "line";

export interface StageShape {
  type: ShapeType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  label: string;
  color: string;
}

const SHAPE_TYPES: ShapeType[] = ["ellipse", "rect", "line"];

function isShapeType(v: unknown): v is ShapeType {
  return typeof v === "string" && SHAPE_TYPES.includes(v as ShapeType);
}

export function normalizeShapes(raw: unknown): StageShape[] {
  if (!Array.isArray(raw)) return [];
  const out: StageShape[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const type = typeof o.type === "string" ? o.type.toLowerCase() : "";
    if (!isShapeType(type)) continue;
    out.push({
      type,
      x: Number(o.x) || 0,
      y: Number(o.y) || 0,
      width: Number(o.width) || 0,
      height: Number(o.height) || 0,
      rotation: Number(o.rotation) || 0,
      label: typeof o.label === "string" ? o.label : "",
      color: typeof o.color === "string" ? o.color : "",
    });
  }
  return out;
}
