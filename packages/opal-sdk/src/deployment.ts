import deploymentJson from "./deployment.testnet.json" with { type: "json" };
import type { OpalDeployment } from "./config.js";

export const TESTNET_DEPLOYMENT: OpalDeployment = deploymentJson as OpalDeployment;
