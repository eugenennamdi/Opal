import type { IncomingMessage, ServerResponse } from "node:http";
import { ChannelsClient } from "@openzeppelin/relayer-plugin-channels";

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const apiKey = (process.env.OPAL_RELAYER_API_KEY ?? process.env.OZ_RELAYER_API_KEY)?.trim();
  const baseUrl =
    (process.env.OPAL_RELAYER_BASE_URL ?? process.env.OZ_RELAYER_BASE_URL)?.trim() ||
    "https://channels.openzeppelin.com/testnet";

  if (req.method === "GET") {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ configured: Boolean(apiKey), mode: apiKey ? "relayer" : "rpc" }));
    return;
  }

  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end("Method Not Allowed");
    return;
  }

  if (!apiKey) {
    res.statusCode = 503;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: "OPAL_RELAYER_API_KEY not configured", fallback: "rpc" }));
    return;
  }

  try {
    const MAX_BODY_BYTES = 262_144; // 256 KiB ceiling for Soroban { func, auth } payloads
    let payload: unknown;
    if (req.body && typeof req.body === "object") {
      payload = req.body;
    } else {
      let raw = "";
      let bytes = 0;
      for await (const chunk of req) {
        bytes += typeof chunk === "string" ? Buffer.byteLength(chunk) : (chunk as Buffer).length;
        if (bytes > MAX_BODY_BYTES) {
          res.statusCode = 413;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: "Payload too large" }));
          return;
        }
        raw += chunk;
      }
      try {
        payload = JSON.parse(raw);
      } catch {
        res.statusCode = 400;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ error: "Invalid JSON body" }));
        return;
      }
    }

    const body = payload as { func?: unknown; auth?: unknown } | null;
    if (
      !body ||
      typeof body.func !== "string" ||
      body.func.trim().length === 0 ||
      !Array.isArray(body.auth) ||
      !body.auth.every((entry) => typeof entry === "string" && entry.length > 0)
    ) {
      res.statusCode = 400;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: "Expected { func: string, auth: string[] }" }));
      return;
    }

    const client = new ChannelsClient({ baseUrl, apiKey });
    const out = await client.submitSorobanTransaction({
      func: body.func,
      auth: body.auth as string[],
    });
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        success: true,
        hash: out.hash,
        status: out.status,
        transactionId: out.transactionId,
      }),
    );
  } catch (err) {
    res.statusCode = 502;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ success: false, error: String((err as Error)?.message ?? err) }));
  }
}
