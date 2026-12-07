/**
 * Session/navigation lifecycle — REAL AppProvider wiring (run 33147208992).
 *
 * The pure lifecycle rules are pinned in src/__tests__/session-lifecycle.test.ts;
 * this suite proves the React glue in AppContext actually obeys them, because
 * the original defect lived in that glue: `resetNav()` cleared the
 * restored-key marker, so an EXPLICIT sign-in re-ran the persisted-trail
 * restore and every E2E journey woke up on the previous session's
 * homework-session screen (iOS Keychain survives Maestro clearState).
 *
 * Only the process edges are mocked (identity-svc auth calls, device family
 * memory, push registration, crash breadcrumbs). SecureStore is a real
 * in-memory map with a controllable per-key gate so the "delayed Keychain
 * read" is simulated deterministically — no timers, no arbitrary delays.
 */
import * as React from "react";
import { Text } from "react-native";
import { render, screen, act, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";

jest.mock("@mobile/auth", () => ({
  signIn: jest.fn(async () => ({ ok: false, status: 401, message: "nope" })),
  verifyMfa: jest.fn(async () => ({ ok: false, status: 401, message: "nope" })),
  pinLogin: jest.fn(async () => ({ ok: false, status: 401, message: "nope" })),
  signOut: jest.fn(async () => undefined),
  acceptInviteWithPassword: jest.fn(async () => ({ ok: false, status: 400, message: "nope" })),
  setActiveRole: jest.fn(async () => true),
  currentActiveRole: jest.fn(() => null),
  accessTokenExpiresAt: () => null,
  ensureFreshToken: jest.fn(async () => "ok"),
  restoreSession: jest.fn(async () => null),
}));
jest.mock("@mobile/familyDevice", () => ({
  rememberDeviceFamily: jest.fn(async () => undefined),
}));
jest.mock("@mobile/push", () => ({
  resetPushRegistration: jest.fn(() => Promise.resolve()),
}));
jest.mock("@mobile/crashReport", () => ({
  noteScreenContext: jest.fn(),
}));

import { AppProvider, useApp } from "@mobile/AppContext";
import { navStateKey } from "@mobile/navigation/sessionLifecycle";
import {
  currentEntry,
  deserializeNav,
  initialNavState,
  navigate as composeNav,
  serializeNav,
} from "@mobile/navigation/navState";
import { topLevelScreens } from "@mobile/navigation/destinations";
import { resolveDeepRoute } from "@mobile/routeParity";
import {
  restoreSession,
  pinLogin,
  signIn as authSignIn,
  currentActiveRole,
  type AuthUser,
} from "@mobile/auth";

const LEARNER: AuthUser = { userId: "liam", role: "learner", firstName: "Liam", availableRoles: ["learner"] };
const PARENT: AuthUser = { userId: "dana", role: "parent", tenantId: "fam-1", firstName: "Dana", availableRoles: ["parent", "teacher"] };

// ---------------------------------------------------------------------------
// SecureStore fake: in-memory map + controllable per-key read gate.
// ---------------------------------------------------------------------------

const store = new Map<string, string>();
const readGates = new Map<string, Promise<void>>();

beforeEach(() => {
  store.clear();
  readGates.clear();
  jest.clearAllMocks();
  (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (k: string) => {
    const gate = readGates.get(k);
    if (gate) await gate;
    return store.get(k) ?? null;
  });
  (SecureStore.setItemAsync as jest.Mock).mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  (SecureStore.deleteItemAsync as jest.Mock).mockImplementation(async (k: string) => {
    store.delete(k);
  });
});

// ---------------------------------------------------------------------------
// Probe: exposes the live context imperatively; renders the current screen id.
// ---------------------------------------------------------------------------

let app: ReturnType<typeof useApp>;
function Probe() {
  app = useApp();
  return <Text testID="probe-screen">{app.screen}</Text>;
}

const renderShell = () => render(<AppProvider><Probe /></AppProvider>);

const flush = () => act(async () => {});

/** The stale trail the contaminated E2E flows kept waking up on. */
const learnerHomeworkTrail = () =>
  composeNav(initialNavState("home"), "homework-session", topLevelScreens("learner"), {});

const parentDeepTrail = () =>
  composeNav(initialNavState("home"), "learner-detail", topLevelScreens("parent"), {
    detail: { kind: "learner", id: "l-1", title: "Ada" },
  });

const expectScreen = (id: string) => expect(screen.getByTestId("probe-screen")).toHaveTextContent(id);

test.each(["learner-b", null])("a delayed learner restore cannot replace an explicit choice of %s", async (choice) => {
  const key = "aivo.activeLearner.dana";
  let resolveRead!: (value: string) => void;
  const getItem = SecureStore.getItemAsync as jest.Mock;
  getItem.mockImplementation((k: string) => k === key
    ? new Promise<string>((resolve) => { resolveRead = resolve; })
    : Promise.resolve(store.get(k) ?? null));
  (restoreSession as jest.Mock).mockResolvedValue(PARENT);
  (currentActiveRole as jest.Mock).mockReturnValue("parent");
  renderShell();
  await waitFor(() => expect(resolveRead).toBeDefined());
  act(() => { app.setActiveLearnerId(choice); });
  await act(async () => { resolveRead("learner-a"); });
  expect(app.activeLearnerId).toBe(choice);
  act(() => { app.navigate("reports"); });
  expect(app.activeLearnerId).toBe(choice);
  act(() => { app.navigate("home"); });
  expect(app.activeLearnerId).toBe(choice);
  await flush();
  expect(store.get(key) ?? null).toBe(choice);
});

test("a cold parent session restores its persisted learner choice", async () => {
  store.set("aivo.activeLearner.dana", "learner-b");
  (restoreSession as jest.Mock).mockResolvedValue(PARENT);
  (currentActiveRole as jest.Mock).mockReturnValue("parent");
  renderShell();
  await waitFor(() => expect(app.activeLearnerId).toBe("learner-b"));
});

test.each(["logout", "role-switch"])("a delayed learner restore cannot undo %s isolation", async (action) => {
  let resolveRead!: (value: string) => void;
  (SecureStore.getItemAsync as jest.Mock).mockImplementation((k: string) => k === "aivo.activeLearner.dana"
    ? new Promise<string>((resolve) => { resolveRead = resolve; })
    : Promise.resolve(null));
  (restoreSession as jest.Mock).mockResolvedValue(PARENT);
  (currentActiveRole as jest.Mock).mockReturnValue("parent");
  renderShell();
  await waitFor(() => expect(resolveRead).toBeDefined());
  await act(async () => {
    if (action === "logout") app.logout();
    else await app.switchRole("teacher");
  });
  await act(async () => { resolveRead("learner-a"); });
  expect(app.activeLearnerId).toBeNull();
});

test("learner persistence writes finish in selection order and survive a relaunch", async () => {
  const key = "aivo.activeLearner.dana";
  (restoreSession as jest.Mock).mockResolvedValue(PARENT);
  (currentActiveRole as jest.Mock).mockReturnValue("parent");
  const shell = renderShell();
  await waitFor(() => expect(app.currentUser?.userId).toBe("dana"));
  let releaseWrite!: () => void;
  const gate = new Promise<void>((resolve) => { releaseWrite = resolve; });
  const setItem = SecureStore.setItemAsync as jest.Mock;
  setItem.mockImplementation(async (k: string, value: string) => {
    if (k === key && value === "learner-a") await gate;
    store.set(k, value);
  });
  act(() => { app.setActiveLearnerId("learner-a"); });
  await waitFor(() => expect(setItem).toHaveBeenCalledWith(key, "learner-a"));
  act(() => { app.setActiveLearnerId("learner-b"); });
  expect(app.activeLearnerId).toBe("learner-b");
  await act(async () => { releaseWrite(); });
  await waitFor(() => expect(store.get(key)).toBe("learner-b"));
  shell.unmount();
  renderShell();
  await waitFor(() => expect(app.activeLearnerId).toBe("learner-b"));
});

// ---------------------------------------------------------------------------

test("A: a cold relaunch while still signed in restores the allowed prior screen", async () => {
  store.set(navStateKey("liam", "learner"), serializeNav(learnerHomeworkTrail()));
  (restoreSession as jest.Mock).mockResolvedValue(LEARNER);
  (currentActiveRole as jest.Mock).mockReturnValue("learner");

  renderShell();
  await waitFor(() => expect(app.currentUser?.userId).toBe("liam"));
  await waitFor(() => expectScreen("homework-session"));
});

test("B: logout → same learner PIN starts learner home, not the old homework session", async () => {
  (pinLogin as jest.Mock).mockResolvedValue({ ok: true, user: LEARNER });
  renderShell();
  await flush();
  const key = navStateKey("liam", "learner");

  // Explicit sign-in #1 lands on learner home, then the learner works into a
  // homework session and the trail persists.
  await act(async () => { await app.signInLearner("dana", "liam", "1234"); });
  expectScreen("home");
  act(() => { app.navigate("homework-session"); });
  expectScreen("homework-session");
  await waitFor(() => {
    const persisted = deserializeNav(store.get(key));
    expect(persisted && currentEntry(persisted).screen).toBe("homework-session");
  });

  // Logout invalidates the user+role navigation key (F, wiring level).
  act(() => { app.logout(); });
  expect(app.currentUser).toBeNull();
  await waitFor(() => expect(store.has(key)).toBe(false));

  // The Keychain outlives everything on iOS — simulate a stale trail that
  // somehow survived (crash before invalidation, old app version).
  store.set(key, serializeNav(learnerHomeworkTrail()));

  // Explicit sign-in #2 with the SAME PIN: learner home. Always.
  await act(async () => { await app.signInLearner("dana", "liam", "1234"); });
  expectScreen("home");
  await flush(); // any stray async restore must not land afterwards…
  expectScreen("home");
  // …and the persisted trail now reflects the NEW session's authority.
  await waitFor(() => {
    const persisted = deserializeNav(store.get(key));
    expect(persisted && currentEntry(persisted).screen).toBe("home");
  });
});

test("C: logout → same parent password starts parent home", async () => {
  (authSignIn as jest.Mock).mockResolvedValue({ ok: true, user: PARENT });
  renderShell();
  await flush();
  const key = navStateKey("dana", "parent");

  await act(async () => { await app.signIn("dana@example.com", "pw"); });
  expectScreen("home");
  act(() => { app.navigate("learner-detail", { detail: { kind: "learner", id: "l-1", title: "Ada" } }); });
  expectScreen("learner-detail");
  await waitFor(() => expect(store.has(key)).toBe(true));

  act(() => { app.logout(); });
  await waitFor(() => expect(store.has(key)).toBe(false));
  store.set(key, serializeNav(parentDeepTrail())); // stale Keychain survivor

  await act(async () => { await app.signIn("dana@example.com", "pw"); });
  expectScreen("home");
  await flush();
  expectScreen("home");
});

test("D: a delayed SecureStore read cannot overwrite a newer explicit navigation", async () => {
  const key = navStateKey("liam", "learner");
  store.set(key, serializeNav(learnerHomeworkTrail()));
  // Hold the nav-key read open — the session establishes, the restore hangs.
  let releaseRead!: () => void;
  readGates.set(key, new Promise<void>((r) => { releaseRead = r; }));
  (restoreSession as jest.Mock).mockResolvedValue(LEARNER);
  (currentActiveRole as jest.Mock).mockReturnValue("learner");

  renderShell();
  await waitFor(() => expect(app.currentUser?.userId).toBe("liam"));
  expectScreen("home"); // restore still in flight

  // The user (or a deep link) navigates while the Keychain read is pending.
  act(() => { app.navigate("quizzes"); });
  expectScreen("quizzes");

  act(() => releaseRead());
  await flush();
  await flush();
  // The stale homework-session trail resolved AFTER the explicit navigation —
  // it must be discarded, not merged.
  expectScreen("quizzes");
});

test("E: role switch starts the new role's home and cannot restore either role's old trail", async () => {
  const parentKey = navStateKey("dana", "parent");
  const teacherKey = navStateKey("dana", "teacher");
  store.set(parentKey, serializeNav(parentDeepTrail()));
  store.set(
    teacherKey,
    serializeNav(composeNav(initialNavState("home"), "learner-detail", topLevelScreens("teacher"), {})),
  );
  (restoreSession as jest.Mock).mockResolvedValue(PARENT);
  (currentActiveRole as jest.Mock).mockReturnValue("parent");

  renderShell();
  // Cold restore is legitimate: the parent resumes their prior screen.
  await waitFor(() => expectScreen("learner-detail"));

  const readsBefore = (SecureStore.getItemAsync as jest.Mock).mock.calls.filter(([k]) => k === teacherKey).length;
  await act(async () => { await app.switchRole("teacher"); });
  expect(app.role).toBe("teacher");
  expectScreen("home");
  await flush();
  expectScreen("home"); // the persisted teacher trail must not land late
  const readsAfter = (SecureStore.getItemAsync as jest.Mock).mock.calls.filter(([k]) => k === teacherKey).length;
  expect(readsAfter).toBe(readsBefore); // the switch never even read it
});

test("F: logout leaves other household members' navigation keys untouched", async () => {
  const siblingKey = navStateKey("mia", "learner");
  store.set(siblingKey, serializeNav(learnerHomeworkTrail()));
  (pinLogin as jest.Mock).mockResolvedValue({ ok: true, user: LEARNER });

  renderShell();
  await flush();
  await act(async () => { await app.signInLearner("dana", "liam", "1234"); });
  act(() => { app.navigate("stage"); });
  await waitFor(() => expect(store.has(navStateKey("liam", "learner"))).toBe(true));

  act(() => { app.logout(); });
  await waitFor(() => expect(store.has(navStateKey("liam", "learner"))).toBe(false));
  expect(store.has(siblingKey)).toBe(true); // never a global wipe
});

test("two consecutive explicit sign-ins both start at the role home (DONE-WHEN gate)", async () => {
  (pinLogin as jest.Mock).mockResolvedValue({ ok: true, user: LEARNER });
  renderShell();
  await flush();

  for (let round = 1; round <= 2; round++) {
    await act(async () => { await app.signInLearner("dana", "liam", "1234"); });
    expectScreen("home");
    act(() => { app.navigate("homework-session"); });
    expectScreen("homework-session");
    act(() => { app.logout(); });
    await flush();
  }
});

// ---------------------------------------------------------------------------
// Routed intents parked by the Focus guard during boot recovery are HELD and
// re-issued, never dropped (nightly 34434510318: cold /quiz/<id> → learner
// home on Android, where the agent's native reconcile lengthened the window
// the guard blocks routed intents in).
// ---------------------------------------------------------------------------

test("G: a routed intent parked while Focus recovery is pending is replayed once recovery settles", async () => {
  (pinLogin as jest.Mock).mockResolvedValue({ ok: true, user: LEARNER });
  renderShell();
  await flush();
  await act(async () => { await app.signInLearner("dana", "liam", "1234"); });
  expectScreen("home");

  // The guard as the agent registers it during boot: routed intents wait.
  let recoveryPending = true;
  let unregister: () => void = () => {};
  act(() => {
    unregister = app.registerRouteInterceptor(
      (attempt) => !(recoveryPending && (attempt.kind === "deep_link" || attempt.kind === "push_route")),
    );
  });

  // The shell's cold-start replay of a held universal link lands inside the window.
  const resolved = resolveDeepRoute("learner", ["quiz", "q-1"], {
    query: {},
    fragment: null,
    source: "universal_link",
    receivedAt: new Date().toISOString(),
  });
  expect(resolved?.status).toBe("match");
  const intent = resolved!.intent;
  act(() => { app.navigate(intent.screen, { intent }); });
  expectScreen("home"); // parked, not applied

  // Plain in-app navigation is not a routed intent: the guard lets it through
  // while recovery is pending (focus-guard.test.ts pins this), unheld.
  act(() => { app.navigate("rewards"); });
  expectScreen("rewards");

  // Recovery settles: the agent re-issues what it parked — through the guard.
  recoveryPending = false;
  act(() => { app.replayParkedRoutedIntent(); });
  expectScreen("quizzes");
  expect(app.intent?.params.id).toBe("q-1");
  expect(app.intent?.source).toBe("universal_link");

  // Consumed once: a second settle does not re-navigate.
  act(() => { app.navigate("home"); });
  expectScreen("home");
  act(() => { app.replayParkedRoutedIntent(); });
  expectScreen("home");

  // Plain navigation a guard blocks outright is never held for replay.
  act(() => {
    unregister();
    unregister = app.registerRouteInterceptor(() => false);
  });
  act(() => { app.navigate("rewards"); });
  expectScreen("home");
  act(() => {
    unregister();
    unregister = app.registerRouteInterceptor(() => true);
  });
  act(() => { app.replayParkedRoutedIntent(); });
  expectScreen("home");

  // A session that recovered a PROTECTED activity keeps the link parked for good:
  // the re-issue goes through the guard and is parked again, then forgotten.
  act(() => {
    unregister();
    unregister = app.registerRouteInterceptor((attempt) => attempt.kind !== "deep_link");
  });
  act(() => { app.navigate(intent.screen, { intent }); });
  expectScreen("home");
  act(() => { app.replayParkedRoutedIntent(); });
  expectScreen("home");
  act(() => {
    unregister();
    unregister = app.registerRouteInterceptor(() => true);
  });
  act(() => { app.replayParkedRoutedIntent(); });
  expectScreen("home");
  unregister();
});

describe("RT-12: one confirmLeave for back, tabs, sign-out and role switch", () => {
  const signInParent = async () => {
    (restoreSession as jest.Mock).mockResolvedValue(PARENT);
    (currentActiveRole as jest.Mock).mockReturnValue("parent");
    renderShell();
    await waitFor(() => expect(app.currentUser?.userId).toBe("dana"));
    await flush();
  };

  test("with a guard registered, goBack, a tab navigate, logout and switchRole all route to the confirm handler", async () => {
    await signInParent();
    act(() => { app.navigate("reports"); });
    act(() => { app.navigate("learner-detail", { detail: { kind: "learner", id: "l-1", title: "Ada" } }); });
    const confirm = jest.fn();
    act(() => { app.setNavConfirm(confirm); });
    let release!: () => void;
    act(() => { release = app.registerNavGuard("draft", () => "Unsaved draft"); });

    act(() => { app.goBack(); });
    act(() => { app.navigate("home"); });
    act(() => { app.setScreen("home"); });
    act(() => { app.logout(); });
    await act(async () => { await app.switchRole("teacher"); });
    expect(confirm).toHaveBeenCalledTimes(5);
    expect(confirm.mock.calls.every(([m]) => m === "Unsaved draft")).toBe(true);
    expectScreen("learner-detail");
    expect(app.currentUser?.userId).toBe("dana");
    expect(app.role).toBe("parent");

    // Confirming proceeds exactly once, without re-prompting.
    act(() => { (confirm.mock.calls[1][1] as () => void)(); });
    expectScreen("home");
    expect(confirm).toHaveBeenCalledTimes(5);
    release();
  });

  test("a guard's own onBlocked replaces the shared confirm sheet", async () => {
    await signInParent();
    act(() => { app.navigate("reports"); });
    const confirm = jest.fn();
    const onBlocked = jest.fn();
    act(() => { app.setNavConfirm(confirm); });
    act(() => { app.registerNavGuard("lesson", () => "lesson", onBlocked); });
    act(() => { app.navigate("home"); });
    expect(onBlocked).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
  });

  test("with no guard, back, tabs, logout and switchRole proceed", async () => {
    await signInParent();
    const confirm = jest.fn();
    act(() => { app.setNavConfirm(confirm); });
    act(() => { app.navigate("reports"); });
    expectScreen("reports");
    await act(async () => { await app.switchRole("teacher"); });
    expect(app.role).toBe("teacher");
    act(() => { app.logout(); });
    await waitFor(() => expect(app.currentUser).toBeNull());
    expect(confirm).not.toHaveBeenCalled();
  });
});
