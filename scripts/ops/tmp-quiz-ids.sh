#!/usr/bin/env bash
# READ-ONLY: id topology for the quiz visibility chain (staging).
set -uo pipefail
kubectl -n aivo-staging exec deploy/identity-svc -- sh -c '
PGMOD=$(ls -d /app/node_modules/.pnpm/postgres@*/node_modules/postgres 2>/dev/null | head -1)
PGMOD="$PGMOD" node - <<JS
const postgres = require(process.env.PGMOD);
(async () => {
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  console.log("== alpha learner row (new parent a334d583) ==");
  const kids = await sql.unsafe("SELECT id, user_id, parent_id, left(name,14) AS name FROM learners WHERE parent_id = \$\$a334d583-bee9-489d-ac98-9350010de171\$\$ ORDER BY created_at DESC LIMIT 4");
  for (const r of kids) console.log("  learners.id=" + r.id + " user_id=" + r.user_id + " " + r.name);
  console.log("== learner_teachers rows for those learners (either keying) ==");
  for (const r of kids) {
    const byLid = await sql.unsafe("SELECT learner_id, teacher_user_id, status FROM learner_teachers WHERE learner_id IN (\$\$" + r.id + "\$\$" + (r.user_id ? ",\$\$" + r.user_id + "\$\$" : "") + ")");
    for (const l of byLid) console.log("  lt: learner_id=" + l.learner_id + " teacher=" + String(l.teacher_user_id).slice(0,8) + " " + l.status);
  }
  console.log("== quiz b54d1da9 ==");
  const [q] = await sql.unsafe("SELECT id, teacher_user_id, status, title FROM teacher_quizzes WHERE id = \$\$b54d1da9-4f54-402f-87fa-f08517782243\$\$");
  console.log("  " + JSON.stringify(q));
  console.log("== OLD provisioner learner (historically working flow) ==");
  const [old] = await sql.unsafe("SELECT id, user_id FROM learners WHERE id = \$\$fd5edd90-5dfd-4a68-9794-963ecf623b3b\$\$");
  console.log("  " + JSON.stringify(old));
  await sql.end();
})().catch(e => { console.error("ERR", e.message); process.exit(1); });
JS
'
