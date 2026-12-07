export type TestRead<T> =
  | { status: "loading"; reload: jest.Mock }
  | { status: "error"; error?: { code?: string }; reload: jest.Mock }
  | { status: "success"; data?: T; reload: jest.Mock };

export const mockUseData: jest.Mock = jest.fn((_loader, _deps, initialData) => ({
  status: "success" as const,
  data: initialData === undefined ? [] : initialData,
  reload: jest.fn(),
}));

export const mockAppState = {
  role: "teacher",
  tenantId: "tenant-1",
  detail: { id: "learner-1", title: "Maya Chen", assessRole: "teacher" },
  setScreen: jest.fn(),
  setDetail: jest.fn(),
  navigate: jest.fn(),
  registerNavGuard: () => () => {},
  intent: { params: { sessionId: "session-1" } },
};

export const mockGuardianState = {
  scope: "learner-1",
  list: [],
  active: { id: "learner-1", firstName: "Maya" },
  activeId: "learner-1",
  setActiveLearnerId: jest.fn(),
  mustChoose: false,
  noAccess: false,
  loading: false,
  permitted: true,
  can: () => true,
};

export function readSuccess<T>(data: T): TestRead<T> {
  return { status: "success", data, reload: jest.fn() };
}

export function readLoading(): TestRead<never> {
  return { status: "loading", reload: jest.fn() };
}

export function readError(code?: string): TestRead<never> {
  return { status: "error", error: code ? { code } : undefined, reload: jest.fn() };
}

export function resetTestState() {
  mockUseData.mockReset();
  mockUseData.mockImplementation((_loader, _deps, initialData) => ({
    status: "success",
    data: initialData === undefined ? [] : initialData,
    reload: jest.fn(),
  }));
  mockAppState.setScreen.mockClear();
  mockAppState.setDetail.mockClear();
  mockAppState.navigate.mockClear();
  mockGuardianState.noAccess = false;
}
