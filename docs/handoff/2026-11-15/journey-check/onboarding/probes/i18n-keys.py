"""Static check: every literal next-intl key used by the onboarding screens exists in every locale catalog.
Resolves `const x = useTranslations("ns")` then `x("key")` literal calls. Dynamic keys (template strings) are listed, not checked."""
import json, re, sys, os, glob
ROOT="/home/user/AIVO-LEARNING-ENTERPRISE-READY"
FILES=[
 "apps/web/src/app/onboarding/learner/new/page.tsx",
 "apps/web/src/components/onboarding/DobGradeFields.tsx",
 "apps/web/src/app/onboarding/create-pin/page.tsx",
 "apps/web/src/app/onboarding/pin-gate/page.tsx",
 "apps/web/src/app/onboarding/setup/page.tsx",
 "apps/web/src/app/onboarding/plan/page.tsx",
 "apps/web/src/app/onboarding/brain-review/page.tsx",
 "apps/mobile/src/screens/Onboarding.tsx",
 "apps/mobile/src/screens/PinGate.tsx",
 "apps/mobile/src/components/onboarding/DobGradeNative.tsx",
 "apps/mobile/src/components/PinPad.tsx",
]
FILES += [os.path.relpath(p, ROOT) for p in glob.glob(ROOT+"/apps/web/src/components/onboarding/*.tsx") if not p.endswith(".test.tsx")]
cats={os.path.basename(p)[:-5]: json.load(open(p)) for p in glob.glob(ROOT+"/apps/web/messages/*.json")}
def has(cat, dotted):
    cur=cat
    for part in dotted.split("."):
        if not isinstance(cur, dict) or part not in cur: return False
        cur=cur[part]
    return True
missing=0; checked=0; dynamic=0
for f in sorted(set(FILES)):
    src=open(os.path.join(ROOT,f)).read()
    ns={m.group(1): m.group(2) for m in re.finditer(r"const\s+(\w+)\s*=\s*useTranslations\(\s*(?:\"([^\"]*)\")?\s*\)", src)}
    for var, n in ns.items():
        for m in re.finditer(r"(?<![\w.])"+re.escape(var)+r"(?:\.rich|\.has)?\(\s*\"([^\"]+)\"", src):
            key=(n+"." if n else "")+m.group(1); checked+=1
            for loc, cat in cats.items():
                if not has(cat, key):
                    missing+=1; print("MISSING", loc, key, "in", f)
        dynamic+=len(re.findall(r"(?<![\w.])"+re.escape(var)+r"\(\s*`", src))
print("files", len(set(FILES)), "locales", sorted(cats), "literal keys checked", checked, "missing", missing, "dynamic (unchecked) call sites", dynamic)
