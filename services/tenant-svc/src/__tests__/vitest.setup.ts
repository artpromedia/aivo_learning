// districtEnterpriseMode is ON in every deployed environment (k8s configmap);
// tests exercise the enabled surface by default. The kill-switch's disabled
// path is covered explicitly in district-feature-flag.test.ts.
process.env.AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE = "true";
