const path = require("node:path"),
  fs = require("node:fs"),
  { build } = require("esbuild");
const os = require("node:os"),
  root = path.resolve(__dirname, "../../.."),
  here = __dirname;
const temporary = fs.mkdtempSync(
  path.join(os.tmpdir(), "aivo-prelearner-service-"),
);
build({
  stdin: {
    contents: `
export {registerPrelearnerRoutes} from "${root}/services/assessment-svc/src/routes/prelearner.ts";
export {preparationStart} from "${root}/services/assessment-svc/src/services/prelearner-store.ts";
export {preparationPorts} from "${root}/services/assessment-svc/src/services/prelearner-authority.ts";
export {tokens} from "${here}/platform.mjs";
export * from "${root}/packages/prelearner/src/domain.ts";
`,
    resolveDir: here,
  },
  outfile: path.join(temporary, "tested.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  packages: "external",
  banner: {
    js:
      "module.paths.unshift(" +
      JSON.stringify(path.join(here, "node_modules")) +
      ");",
  },
  plugins: [
    {
      name: "workstation-port-fixtures",
      setup(b) {
        b.onResolve({ filter: /^@aivo\/prelearner\/domain$/ }, () => ({
          path: path.join(root, "packages/prelearner/src/domain.ts"),
        }));
        b.onResolve(
          {
            filter:
              /^@aivo\/(db|security)$|\/baseline-readiness\.js$|\/baseline-run-state\.js$|\/prelearner-ready-event\.js$|\/lib\/audit\.js$/,
          },
          () => ({ path: path.join(here, "platform.mjs") }),
        );
      },
    },
  ],
})
  .then(async () => {
    try {
      const migrationDir = path.join(root, "packages/db/drizzle");
      const matches = fs
        .readdirSync(migrationDir)
        .filter((name) => /^\d+_prelearner_collections\.sql$/.test(name));
      if (matches.length !== 1)
        throw new Error(
          "Expected one preparation migration. Found: " + matches.join(", "),
        );
      await require("./transport.cjs")(
        require(path.join(temporary, "tested.cjs")),
        path.join(migrationDir, matches[0]),
      );
    } finally {
      fs.rmSync(temporary, { recursive: true, force: true });
    }
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
