/** Maximum response body size for trust-consult and paid fetches. */
export declare const RESPONSE_BODY_MAX_BYTES: number;
/** Refuse cleartext fetches except to localhost. */
export declare function assertHttpsOrLocalhost(url: string): void;
/** Ensure the request target matches the configured seller origin host. */
export declare function assertUrlHostMatchesSeller(url: string, seller: string): void;
/**
 * Read a response body with a hard byte cap (streaming).
 */
export declare function readResponseTextCapped(res: Response, maxBytes?: number): Promise<string>;
export declare function assertNoRedirect(response: Response): void;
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
export declare function createPaymentSafeFetch(baseFetch: typeof fetch, options?: PaymentSafeFetchOptions): typeof fetch;
//# sourceMappingURL=http.d.ts.map