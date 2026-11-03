import { renderBatch4Screen } from "./batch-4-test-utils";
import { screen } from "@testing-library/react-native";
import { mockAppState } from "./test-utils";

test("Messages renders the current thread state", () => {
  expect(renderBatch4Screen("Messages")).toBeTruthy();
});

test("parent highlights are unavailable instead of fabricated", () => {
  const previousRole = mockAppState.role;
  mockAppState.role = "parent";

  try {
    renderBatch4Screen("Messages");
    expect(screen.getByText("mobileStaffCaregiver.messages.highlightsUnavailable")).toBeTruthy();
    expect(screen.queryByText(/18%|15 min|Great job/i)).toBeNull();
  } finally {
    mockAppState.role = previousRole;
  }
});
