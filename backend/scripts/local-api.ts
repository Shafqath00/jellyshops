import express from "express";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";

// Match the URL used by the local Next.js client without running scheduled jobs.
const config = loadConfig();
if (config.nodeEnv !== "development") throw new Error("Use this command only in development.");
const api = createApp({
  config: { ...config, corsOrigins: ["http://localhost:3000", "http://127.0.0.1:3000"] },
});
const base = "/jelly-507118/us-central1/api";
express().use(base, api).listen(5001, "127.0.0.1", () => {
  console.log(`Local Jelly Shop API listening at http://127.0.0.1:5001${base}`);
});
