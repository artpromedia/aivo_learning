import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const root = path.resolve(import.meta.dirname, "../..");
const out = path.join(import.meta.dirname, "output");
fs.mkdirSync(out, { recursive: true });
const require = createRequire(`${root}/apps/web/package.json`);
const esbuild = await import(
  `${root}/node_modules/.pnpm/esbuild@0.27.7/node_modules/esbuild/lib/main.js`
);
for (const surface of ["parent", "admin"]) {
  const app = surface === "parent" ? "web" : "platform-admin";
  await esbuild
    .build({
      entryPoints: [path.join(import.meta.dirname, "browser.tsx")],
      bundle: true,
      outfile: `${out}/${surface}.js`,
      format: "esm",
      platform: "browser",
      jsx: "automatic",
      define: { "process.env": "{}", __SURFACE__: JSON.stringify(surface) },
      plugins: [
        {
          name: "harness-boundaries",
          setup(build) {
            build.onResolve({ filter: /^next\/(navigation|link)$/ }, () => ({
              path: path.join(import.meta.dirname, "next-shim.tsx"),
            }));
            build.onResolve({ filter: /^@\// }, ({ path: spec, importer }) => {
              const source = importer.includes("/platform-admin/")
                ? "platform-admin"
                : "web";
              return build.resolve(
                path.join(root, "apps", source, "src", spec.slice(2)),
                { resolveDir: root, kind: "import-statement" },
              );
            });
            build.onResolve(
              { filter: /^(react|react-dom|next-intl)(\/.*)?$/ },
              ({ path: spec }) => ({ path: require.resolve(spec) }),
            );
          },
        },
      ],
      metafile: true,
    })
    .then((result) =>
      fs.writeFileSync(
        `${out}/${surface}-modules.json`,
        JSON.stringify(Object.keys(result.metafile.inputs), null, 2),
      ),
    );
  // esbuild emits the real imported CSS modules beside the JS bundle. Keep
  // those rules after the production globals instead of overwriting them.
  const moduleCss = fs.existsSync(`${out}/${surface}.css`)
    ? fs.readFileSync(`${out}/${surface}.css`, "utf8")
    : "";
  const cssInput = `${out}/${surface}-input.css`;
  fs.writeFileSync(
    cssInput,
    fs
      .readFileSync(`${root}/apps/${app}/src/app/globals.css`, "utf8")
      .replace('@import "@aivo/design-tokens/tokens.css";', ""),
  );
  execFileSync(
    `${root}/apps/${app}/node_modules/.bin/tailwindcss`,
    [
      "-c",
      `${root}/apps/${app}/tailwind.config.ts`,
      "-i",
      cssInput,
      "-o",
      `${out}/${surface}.css`,
    ],
    { cwd: `${root}/apps/${app}`, stdio: "inherit" },
  );
  fs.appendFileSync(`${out}/${surface}.css`, "\n" + moduleCss);
}
