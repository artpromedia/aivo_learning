import { PORTFOLIO_FOCUSES, generatePortfolioModel, derivePortfolio, portfolioAnswer, renderPortfolio, portfolioModelSchema } from "../../src/teaching/domains/muse-portfolio.js";
import { workshopCases } from "./muse-workshop-cases.js";

workshopCases({ kind: "portfolio_curation", focuses: PORTFOLIO_FOCUSES, generate: generatePortfolioModel, schema: portfolioModelSchema, derive: derivePortfolio, answer: portfolioAnswer, render: renderPortfolio, invalidateCreate: d => { d.audience = "class"; } });
