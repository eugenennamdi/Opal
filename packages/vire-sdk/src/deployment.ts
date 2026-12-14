import deploymentJson from "./deployment.testnet.json" with { type: "json" };
import type { VireDeployment } from "./config.js";

export const TESTNET_DEPLOYMENT: VireDeployment = deploymentJson as VireDeployment;
