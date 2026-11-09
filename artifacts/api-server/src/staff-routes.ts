// Generated from preserved staff handlers; do not hand-edit.
export const staffRoutes = [
  {pattern:"/auth/login",catchalls:[],load:()=>import("../staff/app/api/auth/login/route.ts")},
  {pattern:"/auth/logout",catchalls:[],load:()=>import("../staff/app/api/auth/logout/route.ts")},
  {pattern:"/auth/mfa/resend",catchalls:[],load:()=>import("../staff/app/api/auth/mfa/resend/route.ts")},
  {pattern:"/auth/mfa",catchalls:[],load:()=>import("../staff/app/api/auth/mfa/route.ts")},
  {pattern:"/auth/mfa/webauthn/options",catchalls:[],load:()=>import("../staff/app/api/auth/mfa/webauthn/options/route.ts")},
  {pattern:"/auth/mfa/webauthn/verify",catchalls:[],load:()=>import("../staff/app/api/auth/mfa/webauthn/verify/route.ts")},
  {pattern:"/auth/sso/callback",catchalls:[],load:()=>import("../staff/app/api/auth/sso/callback/route.ts")},
  {pattern:"/auth/sso/start",catchalls:[],load:()=>import("../staff/app/api/auth/sso/start/route.ts")},
  {pattern:"/auth/step-up",catchalls:[],load:()=>import("../staff/app/api/auth/step-up/route.ts")},
  {pattern:"/health",catchalls:[],load:()=>import("../staff/app/api/health/route.ts")},
  {pattern:"/platform/learners/:id/profile",catchalls:[],load:()=>import("../staff/app/api/platform/learners/[id]/profile/route.ts")},
  {pattern:"/ready",catchalls:[],load:()=>import("../staff/app/api/ready/route.ts")},
  {pattern:"/bff/:svc/*path",catchalls:["path"],load:()=>import("../staff/app/api/bff/[svc]/[...path]/route.ts")},
  {pattern:"/support-view/:svc/*path",catchalls:["path"],load:()=>import("../staff/app/api/support-view/[svc]/[...path]/route.ts")},
];
