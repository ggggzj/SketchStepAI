import Anthropic, { APIError } from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { normalizeShapes } from "@/lib/shapeTypes";

function getModel(): string {
  const fromEnv = process.env.ANTHROPIC_MODEL?.trim();
  return fromEnv || "claude-haiku-4-5-20251001";
}

const SUPPORTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
] as const;

type AnthropicImageMedia = (typeof SUPPORTED_IMAGE_TYPES)[number];

function toAnthropicMediaType(mt: string): AnthropicImageMedia | null {
  const lower = mt.toLowerCase().split(";")[0].trim();
  return (SUPPORTED_IMAGE_TYPES as readonly string[]).includes(lower)
    ? (lower as AnthropicImageMedia)
    : null;
}

const SYSTEM_PROMPT =
  "You are an art teacher helping a beginner learn to draw. Analyze this image and return ONLY a valid JSON array of basic geometric shapes that represent the main structure a beginner should draw first on paper. Each shape object must have: {type: 'ellipse' or 'rect' or 'line', x, y, width, height, rotation, label, color}. Normalize ALL coordinates and dimensions to a 0-1 scale relative to the image dimensions. Return ONLY the JSON array, no explanation.";

function extractJsonArray(text: string): unknown {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const jsonStr = fence ? fence[1].trim() : trimmed;
  return JSON.parse(jsonStr);
}

/** Accepts raw base64 or a full data URL. */
function normalizeBase64Payload(s: string): string {
  const trimmed = s.trim();
  if (trimmed.startsWith("data:")) {
    const i = trimmed.indexOf("base64,");
    if (i >= 0) return trimmed.slice(i + 7);
  }
  return trimmed;
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Missing ANTHROPIC_API_KEY in environment." },
      { status: 503 }
    );
  }

  let body: { image?: string; mediaType?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const imageBase64 = body.image;
  if (!imageBase64 || typeof imageBase64 !== "string") {
    return NextResponse.json(
      { error: "Expected { image: string } with base64-encoded image data." },
      { status: 400 }
    );
  }

  const payload = normalizeBase64Payload(imageBase64);

  const rawType =
    typeof body.mediaType === "string" && body.mediaType.startsWith("image/")
      ? body.mediaType
      : "image/jpeg";

  const mediaType = toAnthropicMediaType(rawType);
  if (!mediaType) {
    return NextResponse.json(
      {
        error: `Unsupported image type "${rawType}". Use JPEG, PNG, GIF, or WebP.`,
      },
      { status: 415 }
    );
  }

  if (process.env.NODE_ENV === "development" && process.env.ANTHROPIC_BASE_URL) {
    console.warn(
      "[/api/analyze] ANTHROPIC_BASE_URL is set. Requests go to:",
      process.env.ANTHROPIC_BASE_URL,
      "— use a key issued for that host, or unset it for https://api.anthropic.com"
    );
  }

  const anthropic = new Anthropic({ apiKey });
  const model = getModel();

  try {
    const message = await anthropic.messages.create({
      model,
      max_tokens: 20_000,
      temperature: 1,
      thinking: { type: "disabled" },
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType,
                data: payload,
              },
            },
            {
              type: "text",
              text: "Return the JSON array now.",
            },
          ],
        },
      ],
    });

    const textBlock = message.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return NextResponse.json(
        { error: "No text response from model." },
        { status: 502 }
      );
    }

    let parsed: unknown;
    try {
      parsed = extractJsonArray(textBlock.text);
    } catch {
      return NextResponse.json(
        {
          error: "Model response was not valid JSON.",
          raw: textBlock.text.slice(0, 500),
        },
        { status: 502 }
      );
    }

    const shapes = normalizeShapes(parsed);

    return NextResponse.json({ shapes });
  } catch (err) {
    console.error("[/api/analyze]", err);

    if (err instanceof APIError) {
      const apiBody = err.error as
        | { type?: string; message?: string; error?: { message?: string; type?: string } }
        | undefined;
      const nested = apiBody && typeof apiBody === "object" && "error" in apiBody ? apiBody.error : undefined;
      const detail =
        nested?.message ??
        (apiBody && "message" in apiBody ? apiBody.message : undefined) ??
        err.message;
      const type = nested?.type ?? apiBody?.type;

      let hint = "";
      if (err.status === 404 || /model/i.test(String(detail))) {
        hint =
          " Try setting ANTHROPIC_MODEL in .env.local to a model your key can use (e.g. claude-3-5-haiku-20241022).";
      }

      const status =
        typeof err.status === "number" && err.status >= 400 && err.status < 600
          ? err.status
          : 502;

      return NextResponse.json(
        {
          error: `${detail}${hint}`,
          anthropicType: type,
          model,
        },
        { status }
      );
    }

    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message, model }, { status: 502 });
  }
}
