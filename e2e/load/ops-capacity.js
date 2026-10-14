import smoke, { options as smokeOptions } from "./k6-smoke.js";

const stages = String(__ENV.DRILL_STAGES || "").split(",").map((stage) => {
  const match = /^(\d+[sm]):(\d{1,3})$/.exec(stage);
  if (!match) throw new Error("drill-stages-invalid");
  return { duration: match[1], target: Number(match[2]) };
});
if (stages[stages.length - 1].target !== 0) throw new Error("drill-must-drain");

export const options = {
  ...smokeOptions,
  summaryTrendStats: ["avg", "min", "med", "max", "p(95)", "p(99)"],
  scenarios: {
    smoke: { ...smokeOptions.scenarios.smoke, stages },
  },
};

export default smoke;
