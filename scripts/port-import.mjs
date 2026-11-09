// Reproducible preservation of imported workspace dependencies and API source.
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const source = '.migration-backup';
const web = JSON.parse(fs.readFileSync(`${source}/apps/web/package.json`));
const inventory = new Map();
for (const dir of fs.readdirSync(`${source}/packages`)) {
  const file = `${source}/packages/${dir}/package.json`;
  if (fs.existsSync(file)) inventory.set(JSON.parse(fs.readFileSync(file)).name, dir);
}
const selected = new Set();
function copyPackage(name) {
  if (selected.has(name) || !inventory.has(name)) return;
  selected.add(name);
  const dir = inventory.get(name);
  const dest = `imported-packages/${dir}`;
  fs.cpSync(`${source}/packages/${dir}`, dest, {recursive:true});
  const file = `${dest}/package.json`;
  const pkg = JSON.parse(fs.readFileSync(file));
  for (const deps of [pkg.dependencies, pkg.devDependencies, pkg.peerDependencies]) {
    for (const [n,v] of Object.entries(deps ?? {})) if (v.startsWith('workspace:')) copyPackage(n);
  }
  // Runtime source entrypoints avoid depending on old CI build outputs.
  const rewrite = value => {
    if (typeof value === 'string' && value.includes('dist/')) {
      const candidate = value.replace('dist/', 'src/').replace(/\.d\.ts$/, '.ts').replace(/\.js$/, '.ts');
      if (fs.existsSync(path.join(dest,candidate))) return candidate;
      if (fs.existsSync(path.join(dest,candidate.replace(/\.ts$/,'.tsx')))) return candidate.replace(/\.ts$/,'.tsx');
    }
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,rewrite(v)]));
    return value;
  };
  pkg.exports = rewrite(pkg.exports);
  pkg.main = rewrite(pkg.main);
  pkg.types = rewrite(pkg.types);
  // Only install/build tooling needed by the retained runtime, not old CI stacks.
  pkg.devDependencies = {};
  if (pkg.scripts?.prepare) delete pkg.scripts.prepare;
  fs.writeFileSync(file, JSON.stringify(pkg,null,2)+'\n');
}
for (const [name,version] of Object.entries(web.dependencies)) if (version.startsWith('workspace:')) copyPackage(name);
fs.mkdirSync('artifacts/api-server/imported', {recursive:true});
for (const dir of ['server','lib','i18n','app/api']) {
  fs.cpSync(`${source}/apps/web/src/${dir}`, `artifacts/api-server/imported/${dir}`,{recursive:true});
}
fs.cpSync(`${source}/apps/web/messages`, 'artifacts/api-server/messages',{recursive:true});
const apiPath = 'artifacts/api-server/package.json';
const api = JSON.parse(fs.readFileSync(apiPath));
for (const [name,version] of Object.entries(web.dependencies)) {
  if (name.startsWith('@aivo/') || ['@anthropic-ai/sdk','@electric-sql/pglite','drizzle-orm','ioredis','jose','postgres','zod'].includes(name)) api.dependencies[name]=version;
}
api.dependencies['cookie']='^1.0.2';
api.dependencies['nats']='^2.29.3';
fs.writeFileSync(apiPath,JSON.stringify(api,null,2)+'\n');
const frontPath = 'artifacts/aivo/package.json';
const front = JSON.parse(fs.readFileSync(frontPath));
for (const [name,version] of Object.entries(web.dependencies)) if (name.startsWith('@aivo/')) front.devDependencies[name]=version;
fs.writeFileSync(frontPath, JSON.stringify(front,null,2)+'\n');
console.info(`Preserved ${selected.size} imported workspace packages.`);
