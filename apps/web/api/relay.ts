import type { IncomingMessage, ServerResponse } from "node:http";
import { ChannelsClient } from "@openzeppelin/relayer-plugin-channels";

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const apiKey = process.env.OZ_RELAYER_API_KEY?.trim();
  const baseUrl =
    process.env.OZ_RELAYER_BASE_URL?.trim() || "https://channels.openzeppelin.com/testnet";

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
    res.end(JSON.stringify({ error: "OZ_RELAYER_API_KEY not configured", fallback: "rpc" }));
    return;
  }

  try {
    let payload: { func: string; auth: string[] };
    if (req.body && typeof req.body === "object") {
      payload = req.body as { func: string; auth: string[] };
    } else {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      payload = JSON.parse(raw) as { func: string; auth: string[] };
    }
    const client = new ChannelsClient({ baseUrl, apiKey });
    const out = await client.submitSorobanTransaction({
      func: payload.func,
      auth: payload.auth,
    });
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ hash: out.hash, status: out.status, transactionId: out.transactionId }));
  } catch (err) {
    res.statusCode = 502;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: String((err as Error)?.message ?? err) }));
  }
}
