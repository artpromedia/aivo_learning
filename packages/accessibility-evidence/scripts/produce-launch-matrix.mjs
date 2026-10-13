#!/usr/bin/env node
import fs from "node:fs";
import { produceLaunchLedger } from "../dist/launchMatrix.js";

// Produces a block for P01's verified artifact path, never standalone GO.
const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("usage: produce-launch-matrix.mjs <observations.json> <launch-ledger.json>");
const doc = JSON.parse(fs.readFileSync(input, "utf8"));
const now = new Date().toISOString();
const id = Number(process.env.GITHUB_RUN_ID), attempt = Number(process.env.GITHUB_RUN_ATTEMPT);
const workflowPath = process.env.GITHUB_WORKFLOW_REF?.split("@")[0]?.replace(/^[^/]+\/[^/]+\//, "");
const record = produceLaunchLedger(doc, { id, attempt, path: workflowPath }, now);
fs.writeFileSync(output, JSON.stringify(record, null, 2) + "\n");
process.exitCode = record.accessibilityMatrix.complete ? 0 : 3;
