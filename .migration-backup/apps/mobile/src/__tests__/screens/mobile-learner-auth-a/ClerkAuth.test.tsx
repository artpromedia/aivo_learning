import { fireEvent } from "@testing-library/react-native";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

let mockCapabilities = {
  methods: {
    email_code: "available",
    phone_code: "not_configured_in_clerk",
    password: "available",
    passkey: "disabled_by_policy",
    google: "available",
    apple: "not_configured_in_clerk",
    microsoft: "not_configured_in_clerk",
    enterprise_sso: "available",
  },
  providerOutage: false,
  certifiedAt: "2026-01-01T00:00:00.000Z",
};

jest.doMock("@mobile/authCapabilities", () => ({
  deviceAuthCapabilities: () => mockCapabilities,
  methodAvailable: (caps: typeof mockCapabilities, method: string) => caps.methods[method as keyof typeof caps.methods] === "available",
}));
jest.doMock("@clerk/expo", () => ({
  isClerkAPIResponseError: () => false,
  useAuth: jest.fn(),
  useSignIn: jest.fn(),
  useSignUp: jest.fn(),
  useSSO: jest.fn(),
}));

const translations = {
  "auth.start.title": "Welcome to Aivo",
  "auth.start.subtitle": "Sign in to your adult account.",
  "auth.start.titleSignup": "Create your account",
  "auth.start.subtitleSignup": "Start with your email address.",
  "auth.start.providerOutage": "Social sign-in is temporarily unavailable.",
  "auth.start.phone": "Use phone number",
  "auth.start.password": "Use password",
  "auth.start.sso": "School sign-in",
  "auth.start.google": "Continue with Google",
  "auth.start.apple": "Continue with Apple",
  "auth.start.microsoft": "Continue with Microsoft",
  "auth.start.createAccount": "Create an adult account",
  "auth.start.haveAccount": "I already have an account",
  "auth.start.learner": "I'm a learner",
  "auth.start.learnerHint": "Learners use a profile and PIN.",
  "auth.start.or": "Other available methods",
  "auth.email.label": "Email address",
  "auth.email.placeholder": "name@example.org",
  "auth.email.cta": "Continue with email",
};

test("ClerkAuth starts with email and only renders certified alternatives", () => {
  mockCapabilities = {
    ...mockCapabilities,
    methods: { ...mockCapabilities.methods, phone_code: "not_configured_in_clerk" },
    providerOutage: false,
  };
  const onEmail = jest.fn();
  const screen = renderMobileScreen(
    "../../../screens/ClerkAuth",
    "ClerkStart",
    {
      busy: false,
      error: null,
      notice: null,
      onSocial: jest.fn(),
      onEmail,
      onPhone: jest.fn(),
      onPassword: jest.fn(),
      onSso: jest.fn(),
      onLearner: jest.fn(),
    },
    { translations },
  );

  expect(screen.getByTestId("auth-clerk-start-screen")).toBeTruthy();
  expect(screen.getByTestId("auth-clerk-email-input")).toBeTruthy();
  expect(screen.getByTestId("auth-clerk-google")).toBeTruthy();
  expect(screen.queryByTestId("auth-clerk-phone-method")).toBeNull();
  fireEvent.changeText(screen.getByTestId("auth-clerk-email-input"), " Alex@Example.com ");
  fireEvent.press(screen.getByTestId("auth-clerk-email-method"));
  expect(onEmail).toHaveBeenCalledWith("alex@example.com");
  expectEmojiFree(screen.toJSON());
});

test("ClerkAuth distinguishes a provider outage from methods not certified", () => {
  mockCapabilities = {
    ...mockCapabilities,
    methods: {
      ...mockCapabilities.methods,
      google: "temporarily_unavailable",
      apple: "temporarily_unavailable",
      microsoft: "temporarily_unavailable",
    },
    providerOutage: true,
  };
  const screen = renderMobileScreen(
    "../../../screens/ClerkAuth",
    "ClerkStart",
    {
      busy: false,
      error: null,
      notice: null,
      onSocial: jest.fn(),
      onEmail: jest.fn(),
      onPhone: jest.fn(),
      onPassword: jest.fn(),
      onSso: jest.fn(),
      onLearner: jest.fn(),
    },
    { translations },
  );
  expect(screen.getByTestId("auth-provider-outage-banner")).toBeTruthy();
  expect(screen.queryByTestId("auth-clerk-google")).toBeNull();
  expect(screen.getByTestId("auth-clerk-email-input")).toBeTruthy();
  fireEvent.press(screen.getByTestId("auth-clerk-intent-toggle"));
  expect(screen.getByText("Create your account")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});
