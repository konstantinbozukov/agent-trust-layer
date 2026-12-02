# Changelog

## 0.1.2 — 2026-12-02

### Security

- Cap paid and consult-related response bodies at 64 KiB via streaming reads in `withAtl` (`readResponseTextCapped`).
- Paid fetches use `redirect: "manual"`, reject HTTP 3xx, require HTTPS (except localhost), and ensure the request URL matches the configured seller host.
- Add `createPaymentSafeFetch` for x402 wrappers so `PAYMENT-SIGNATURE` / `X-PAYMENT` are not sent cross-host when `lockPaymentHost` is set.