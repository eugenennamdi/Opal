import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * Serves OpenZeppelin Relayer Channels proxy at `/api/relay` during local dev
 * if `OPAL_RELAYER_API_KEY` (or `OZ_RELAYER_API_KEY`) is configured; returns 503 `{ fallback: "rpc" }`
 * when unset so judges running with zero `.env` secrets smoothly fall back to
 * direct Stellar Testnet RPC.
 */
function relayerDevProxy(): Plugin {
  return {
    name: "opal-relayer-dev-proxy",
    configureServer(server) {
      server.middlewares.use("/api/relay", async (req, res) => {
        const apiKey = (process.env.OPAL_RELAYER_API_KEY ?? process.env.OZ_RELAYER_API_KEY)?.trim();
        const baseUrl =
          (process.env.OPAL_RELAYER_BASE_URL ?? process.env.OZ_RELAYER_BASE_URL)?.trim() ||
          "https://channels.openzeppelin.com/testnet";
        if (req.method === "GET") {
          const configured = Boolean(apiKey);
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ configured, mode: configured ? "relayer" : "rpc" }));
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
          res.end(JSON.stringify({ error: "Relayer API key not set", fallback: "rpc" }));
          return;
        }
        let raw = "";
        let bytes = 0;
        for await (const chunk of req) {
          bytes += typeof chunk === "string" ? Buffer.byteLength(chunk) : (chunk as Buffer).length;
          if (bytes > 262_144) {
            res.statusCode = 413;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ error: "Payload too large" }));
            return;
          }
          raw += chunk;
        }
        try {
          const BASE64_RE = /^[A-Za-z0-9+/]+=*$/;
          const parsed = JSON.parse(raw) as { func?: unknown; auth?: unknown };
          if (
            typeof parsed.func !== "string" ||
            parsed.func.length === 0 ||
            parsed.func.length > 131_072 ||
            !BASE64_RE.test(parsed.func) ||
            !Array.isArray(parsed.auth) ||
            parsed.auth.length > 16 ||
            !parsed.auth.every(
              (e) => typeof e === "string" && e.length > 0 && e.length <= 32_768 && BASE64_RE.test(e),
            )
          ) {
            res.statusCode = 400;
            res.setHeader("content-type", "application/json");
            res.end(
              JSON.stringify({
                success: false,
                error: "Expected { func: string, auth: string[] (max 16) }",
              }),
            );
            return;
          }
          const { TESTNET_DEPLOYMENT, assertAllowedOpalRelayHostFunction } = await import(
            "@opal/sdk"
          );
          try {
            assertAllowedOpalRelayHostFunction(parsed.func, TESTNET_DEPLOYMENT.contracts);
          } catch (err) {
            res.statusCode = 403;
            res.setHeader("content-type", "application/json");
            res.end(
              JSON.stringify({
                success: false,
                error: String((err as Error)?.message ?? err),
              }),
            );
            return;
          }
          const { ChannelsClient } = await import("@openzeppelin/relayer-plugin-channels");
          const client = new ChannelsClient({ baseUrl, apiKey });
          const out = await client.submitSorobanTransaction({
            func: parsed.func,
            auth: parsed.auth as string[],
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
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("@stellar/stellar-sdk") || id.includes("@stellar/js-xdr")) {
            return "vendor-stellar";
          }
          if (id.includes("@noir-lang/") || id.includes("@aztec/")) {
            return "vendor-noir";
          }
          if (
            id.includes("@radix-ui/") ||
            id.includes("@phosphor-icons/") ||
            id.includes("sonner")
          ) {
            return "vendor-ui";
          }
          return undefined;
        },
      },
    },
  },
});
