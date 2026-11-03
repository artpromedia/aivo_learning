import { render, screen } from "@testing-library/react-native";

const mockPortfolioEntries = jest.fn();
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ activeLearnerId: "learner-1" }) }));
jest.mock("@mobile/components/learning-experience/PortfolioEntries", () => ({
  PortfolioEntries: (props: { parent: boolean; learnerId: string | null }) => {
    mockPortfolioEntries(props);
    return require("react").createElement(
      require("react-native").Text,
      { testID: "portfolio-entries" },
      "Portfolio entries",
    );
  },
}));

import { ParentPortfolio } from "@mobile/screens/ParentPortfolio";

test("ParentPortfolio delegates the active learner's shared work to PortfolioEntries", () => {
  render(<ParentPortfolio />);
  expect(screen.getByTestId("portfolio-entries")).toBeTruthy();
  expect(mockPortfolioEntries).toHaveBeenLastCalledWith({ parent: true, learnerId: "learner-1" });
});
