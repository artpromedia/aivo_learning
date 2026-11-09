import type { FastifyInstance } from "fastify";
import { registerGovernanceSubscriber } from "@aivo/enterprise-core";
import { learningData } from "../services/learning-data-lifecycle.js";

export function registerGovernanceRoutes(app: FastifyInstance, db: any): void {
  registerGovernanceSubscriber(app, {
    service: "learning-svc",
    erase: req => learningData(db, req, true),
    export: req => learningData(db, req),
  });
}
