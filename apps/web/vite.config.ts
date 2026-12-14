import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * Serves OpenZeppelin Relayer Channels proxy at `/api/relay` during local dev
 * if `OZ_RELAYER_API_KEY` is configured; returns 503 `{ fallback: "rpc" }`
 * when unset so judges running with zero `.env` secrets smoothly fall back to
 * direct Stellar Testnet RPC.
 */
function relayerDevProxy(): Plugin {
  return {
    name: "vire-relayer-dev-proxy",
    configureServer(server) {
      server.middlewares.use("/api/relay", async (req, res) => {
        if (req.method === "GET") {
          const configured = Boolean(process.env.OZ_RELAYER_API_KEY?.trim());
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ configured, mode: configured ? "relayer" : "rpc" }));
          return;
        }
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end("Method Not Allowed");
          return;
        }
        const apiKey = process.env.OZ_RELAYER_API_KEY?.trim();
        const baseUrl =
          process.env.OZ_RELAYER_BASE_URL?.trim() || "https://channels.openzeppelin.com/testnet";
        if (!apiKey) {
          res.statusCode = 503;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: "Relayer API key not set", fallback: "rpc" }));
          return;
        }
        let raw = "";
        for await (const chunk of req) raw += chunk;
        try {
          const { func, auth } = JSON.parse(raw) as { func: string; auth: string[] };
          const { ChannelsClient } = await import("@openzeppelin/relayer-plugin-channels");
          const client = new ChannelsClient({ baseUrl, apiKey });
          const out = await client.submitSorobanTransaction({ func, auth });
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ hash: out.hash, status: out.status, transactionId: out.transactionId }));
        } catch (err) {
          res.statusCode = 502;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: String((err as Error)?.message ?? err) }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), relayerDevProxy()],
  server: {
    port: 5173,
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless",
    },
  },
  preview: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "credentialless",
    },
  },
  optimizeDeps: {
    exclude: ["@aztec/bb.js", "@noir-lang/noir_js", "@noir-lang/acvm_js", "@noir-lang/noirc_abi"],
  },
  build: {
    target: "es2022",
  },
});
