/**
 * Whether identity-svc serves the whole-learner policy and consent routes
 * (SEC-4). While false, the district console, its nav entry and the parent
 * consent sections are hidden on web and mobile rather than shown as "not
 * live". The backend PR that ships the routes flips this, so screens and
 * routes land together.
 */
export const WHOLE_LEARNER_POLICY_API_SHIPPED: boolean = false;
