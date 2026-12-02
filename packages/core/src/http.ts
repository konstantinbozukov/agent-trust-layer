import { normalizeSeller } from "./policy.js";

/** Maximum response body size for trust-consult and paid fetches. */
export const RESPONSE_BODY_MAX_BYTES = 64 * 1024;

const PAYMENT_AUTH_HEADERS = ["payment-signature", "x-payment"];

function isLocalhostHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1";
}

/** Refuse cleartext fetches except to localhost. */
export function assertHttpsOrLocalhost(url: string): void {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new Error("fetch URL must be absolute");
  }
  if (u.protocol === "https:") return;
  if (u.protocol === "http:" && isLocalhostHost(u.hostname)) return;
  throw new Error("fetch URL must use https (http allowed only for localhost)");
}

/** Ensure the request target matches the configured seller origin host. */
export function assertUrlHostMatchesSeller(url: string, seller: string): void {
  const u = new URL(url);
  const s = new URL(normalizeSeller(seller));
  if (u.hostname !== s.hostname) {
    throw new Error("fetch URL host must match seller URL host");
  }
  if (u.protocol !== s.protocol) {
    throw new Error("fetch URL scheme must match seller URL scheme");
  }
}

function headersIncludePaymentAuth(headers: HeadersInit | undefined): boolean {
  if (!headers) return false;
  const h = new Headers(headers);
  for (const name of PAYMENT_AUTH_HEADERS) {
    if (h.has(name)) return true;
  }
  for (const key of h.keys()) {
    if (PAYMENT_AUTH_HEADERS.includes(key.toLowerCase())) return true;
  }
  return false;
}


/**
 * Read a response body with a hard byte cap (streaming).
 */
export async function readResponseTextCapped(
  res: Response,
  maxBytes = RESPONSE_BODY_MAX_BYTES
): Promise<string> {
  if (!res.body) {
    const fallback = await res.text();
    if (fallback.length > maxBytes) {
      throw new Error(`response body exceeds ${maxBytes} byte limit`);
    }
    return fallback;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  const parts: string[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        /* ignore */
      }
      throw new Error(`response body exceeds ${maxBytes} byte limit`);
    }
    parts.push(decoder.decode(value, { stream: true }));
  }
  parts.push(decoder.decode());

  return parts.join("");
}

export function assertNoRedirect(response: Response): void {
  if (response.status >= 300 && response.status < 400) {
    throw new Error(`HTTP redirect not allowed (${response.status})`);
  }
}

export type PaymentSafeFetchOptions = {
  /**
   * When set, requests that include x402 payment auth headers must target this host.
   */
  lockPaymentHost?: string;
};

/**
 * Wrap fetch for x402 paid requests: https-only (except localhost), redirect: manual,
 * no 3xx, and payment auth headers only to lockPaymentHost when set.
 */
export function createPaymentSafeFetch(
  baseFetch: typeof fetch,
  options: PaymentSafeFetchOptions = {}
): typeof fetch {
  const lockHost = options.lockPaymentHost?.toLowerCase();

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;

    assertHttpsOrLocalhost(url);

    const headers = init?.headers;
    if (headersIncludePaymentAuth(headers)) {
      const host = new URL(url).hostname.toLowerCase();
      if (!lockHost) {
        throw new Error("lockPaymentHost required when sending payment auth headers");
      }
      if (host !== lockHost) {
        throw new Error("payment headers must not be sent to a different host");
      }
    }

    const response = await baseFetch(input, { ...init, redirect: "manual" });
    assertNoRedirect(response);
    return response;
  };
}