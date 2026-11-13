import { loadEnvFile } from "node:process";
import { resolve } from "node:path";

loadEnvFile(resolve(__dirname, "../.env"));

export const appOrigins = process.env.APP_ORIGINS!.split(",");
