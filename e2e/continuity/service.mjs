// Each receiver has its own environment, database pool and real HTTP listener.
const name = process.argv[2];
if (!["identity-svc", "recommendation-svc", "family-svc"].includes(name)) throw new Error("Unknown service");
const { buildApp } = await import(`../../services/${name}/dist/index.js`);
const app = name === "recommendation-svc" ? await buildApp({ skipJobs: true }) : await buildApp();
const url = await app.listen({ host: "127.0.0.1", port: 0 });
async function close() {
  await app.close();
  process.exit(0);
}
process.once("disconnect", close);
process.once("SIGTERM", close);
process.send({ url });
