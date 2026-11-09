import type { Plugin } from "vite";
import { buildCsp } from "./src/lib/auth/clerk-csp";
import { speechPermissionsPolicy } from "./src/lib/speech-capture-policy";

/** Preserve the original response policy without blocking Replit's dev iframe. */
export function securityHeaders(): Plugin {
  const middleware = (production: boolean) => (req: any, res: any, next: () => void) => {
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");
    res.setHeader("X-DNS-Prefetch-Control","off");
    const path = (req.url??"/").split("?")[0].replace(/^\/(?:ar|de|es|fr|hi|ja|ko|pt|zh)(?=\/)/,"");
    res.setHeader("Permissions-Policy",speechPermissionsPolicy(path));
    if (process.env.AIVO_DEPLOY_ENV!=="production") res.setHeader("X-Robots-Tag","noindex, nofollow");
    if (production) {
      res.setHeader("X-Frame-Options","DENY");
      res.setHeader("Strict-Transport-Security","max-age=63072000; includeSubDomains; preload");
      res.setHeader("Content-Security-Policy",buildCsp({
        clerkEnabled:false,dev:false,clerk:{script:[],connect:[],img:[],frame:[]},
        payScript:"https://checkout.razorpay.com https://js.stripe.com https://checkout.flutterwave.com",
        payConnect:"https://api.razorpay.com https://lumberjack.razorpay.com https://api.stripe.com https://api.flutterwave.com",
        payFrame:"https://api.razorpay.com https://checkout.razorpay.com https://js.stripe.com https://checkout.flutterwave.com",
        siblingConnect:"https://help.aivolearning.com https://admin.aivolearning.com https://district.aivolearning.com",
      }));
    }
    next();
  };
  return {
    name:"aivo-security-headers",
    configureServer(server) { server.middlewares.use(middleware(false)); },
    configurePreviewServer(server) { server.middlewares.use(middleware(true)); },
  };
}
