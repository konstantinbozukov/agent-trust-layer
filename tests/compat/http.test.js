import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  RESPONSE_BODY_MAX_BYTES,
  createPaymentSafeFetch,
  readResponseTextCapped,
  withAtl,
  createAtlClient,
  createMemoryLedger,
} from "@konstantinbozukov/agent-trust-layer";

function streamBody(byteLength, chunkSize = 4096) {
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      if (sent >= byteLength) {
        controller.close();
        return;
      }
      const n = Math.min(chunkSize, byteLength - sent);
      controller.enqueue(new Uint8Array(n).fill(97));
      sent += n;
    },
  });
}

describe("ATL v0.1 network hardening", () => {
  it("readResponseTextCapped rejects bodies over 64 KiB", async () => {
    const res = new Response(streamBody(RESPONSE_BODY_MAX_BYTES + 1), {
      status: 200,
    });
    await assert.rejects(
      () => readResponseTextCapped(res),
      /exceeds 65536 byte limit/
    );
  });

  it("withAtl treats HTTP 3xx as an error", async () => {
    const client = createAtlClient({ ledger: createMemoryLedger() });
    const fetchPaid = async () =>
      new Response("", { status: 302, headers: { location: "https://evil.example/" } });

    await assert.rejects(
      () =>
        withAtl(fetchPaid, "https://signals.edge.report/v1/gas", {
          client,
          agentId: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          seller: "https://signals.edge.report",
          sku: "/v1/gas",
          amountUsd: 0.001,
          payTo: "0xe2520f1497ee47645072a6214304807bc3340d58",
        }),
      /redirect not allowed/
    );
  });

  it("withAtl success path with capped body read", async () => {
    const client = createAtlClient({ ledger: createMemoryLedger() });
    const payload = JSON.stringify({ ok: true, n: 42 });
    const fetchPaid = async () =>
      new Response(payload, {
        status: 200,
        headers: { "content-type": "application/json" },
      });

    const r = await withAtl(fetchPaid, "https://example.com/v1/gas", {
      client,
      agentId: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      seller: "https://example.com",
      sku: "/v1/gas",
      amountUsd: 0.001,
      payTo: "0xe2520f1497ee47645072a6214304807bc3340d58",
      settleAsync: false,
    });

    assert.equal(r.response.status, 200);
    assert.deepEqual(r.body, { ok: true, n: 42 });
    assert.ok(r.settlement);
  });

  it("createPaymentSafeFetch blocks payment headers on wrong host", async () => {
    const baseFetch = async () => new Response("{}", { status: 200 });
    const safe = createPaymentSafeFetch(baseFetch, {
      lockPaymentHost: "signals.edge.report",
    });

    await assert.rejects(
      () =>
        safe("https://other.example/v1/gas", {
          headers: { "PAYMENT-SIGNATURE": "stub" },
        }),
      /different host/
    );
  });
});