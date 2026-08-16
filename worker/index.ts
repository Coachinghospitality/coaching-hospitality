/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  OWNER_PREVIEW_KEY?: string;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

const GUMROAD_PRODUCT_ID = "F4dMck9Z9atYkywkqi5C6g==";
const MAX_LICENSE_BODY_BYTES = 1024;

type GumroadPurchase = {
  product_id?: string;
  refunded?: boolean;
  disputed?: boolean;
  chargebacked?: boolean;
};

type GumroadLicenseResponse = {
  success?: boolean;
  purchase?: GumroadPurchase;
};

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
    },
  });

async function readSmallJson(request: Request): Promise<Record<string, unknown>> {
  if (!request.body) return {};

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_LICENSE_BODY_BYTES) {
      await reader.cancel();
      throw new Error("Request body is too large");
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

async function secureEqual(value: string, expected?: string): Promise<boolean> {
  if (!expected) return false;

  const encoder = new TextEncoder();
  const [valueHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(value)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const left = new Uint8Array(valueHash);
  const right = new Uint8Array(expectedHash);
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

async function verifyLicense(request: Request, env: Env): Promise<Response> {
  const requestUrl = new URL(request.url);
  const origin = request.headers.get("Origin");

  if (request.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: "POST", "Cache-Control": "no-store" },
    });
  }

  if (origin && origin !== requestUrl.origin) {
    return jsonResponse({ valid: false, message: "This request was not accepted." }, 403);
  }

  let body: Record<string, unknown>;
  try {
    body = await readSmallJson(request);
  } catch {
    return jsonResponse({ valid: false, message: "Enter a valid licence key." }, 400);
  }

  const licenseKey = typeof body.licenseKey === "string"
    ? body.licenseKey.trim().toUpperCase()
    : "";

  if (!/^[A-Z0-9-]{20,80}$/.test(licenseKey)) {
    return jsonResponse({ valid: false, message: "That licence key was not recognised." }, 401);
  }

  if (await secureEqual(licenseKey, env.OWNER_PREVIEW_KEY?.trim().toUpperCase())) {
    return jsonResponse({ valid: true });
  }

  const form = new URLSearchParams({
    product_id: GUMROAD_PRODUCT_ID,
    license_key: licenseKey,
    increment_uses_count: "false",
  });

  try {
    const gumroadResponse = await fetch("https://api.gumroad.com/v2/licenses/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      signal: AbortSignal.timeout(8000),
    });

    if (!gumroadResponse.ok) {
      return jsonResponse({ valid: false, message: "That licence key was not recognised." }, 401);
    }

    const result = await gumroadResponse.json() as GumroadLicenseResponse;
    const purchase = result.purchase;
    const valid = Boolean(
      result.success
      && purchase?.product_id === GUMROAD_PRODUCT_ID
      && !purchase.refunded
      && !purchase.disputed
      && !purchase.chargebacked,
    );

    return valid
      ? jsonResponse({ valid: true })
      : jsonResponse({ valid: false, message: "This licence is no longer active." }, 401);
  } catch {
    return jsonResponse({
      valid: false,
      message: "We could not check your licence just now. Please try again.",
    }, 503);
  }
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/license/verify") {
      return verifyLicense(request, env);
    }

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(request, env, ctx);
  },
};

export default worker;
