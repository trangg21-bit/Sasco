import { loadEnvFile } from "node:process";
import { resolve } from "node:path";
import { existsSync } from "node:fs";

const localEnv = resolve(__dirname, "../.env.local");
if (existsSync(localEnv)) loadEnvFile(localEnv);
loadEnvFile(resolve(__dirname, "../.env"));

export const appOrigins = process.env.APP_ORIGINS!.split(",");