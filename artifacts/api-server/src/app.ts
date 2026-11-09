import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import importedApi from "./imported-api";
import clientBridge from "./client-bridge";
import siteMetadata from "./site-metadata";
import staffApi from "./staff-api";

const app: Express = express();
app.set("trust proxy",1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use("/api", router);
app.use("/control-plane/api", express.raw({ type: () => true, limit: "20mb" }), staffApi);
app.use(siteMetadata);
// The imported handlers consume Fetch Request bodies (JSON, multipart, webhooks).
// Preserve the raw bytes, including signed webhook payloads.
app.use("/api", express.raw({ type: () => true, limit: "20mb" }), clientBridge, importedApi);

export default app;
