// Generated from the approved page by scripts/convert.mjs.
import React from "react";
import { ApprovedLink } from "../ApprovedLink";
export default function FamilyExperiences({ languagePicker, mobileAppLinks, footerAppLinks }) {
  return (
    <>
      <ApprovedLink className={"skip"} href={"#main"}>
        {"Skip to content"}
      </ApprovedLink>
      <header className={"sitehead"}>
        <div className={"nav"}>
          <ApprovedLink
            href={"index.html"}
            className={"mark"}
            aria-label={"Aivo Learning homepage"}
          >
            <img
              src={"/family-editorial/logo.png"}
              width={"102"}
              height={"41"}
              alt={"Aivo Learning"}
            />
          </ApprovedLink>
          <button
            className={"navbutton"}
            aria-controls={"primary-nav"}
            aria-expanded={"false"}
            type={"button"}
          >
            {"Menu"}
          </button>
          <nav id={"primary-nav"} className={"navlinks"} aria-label={"Primary"}>
            <ApprovedLink href={"how-it-works.html"}>
              {"How Aivo works"}
            </ApprovedLink>
            <details className={"navgroup"}>
              <summary>{"Families"}</summary>
              <div className={"navdrop"}>
                <ApprovedLink href={"how-it-works.html#discovery"}>
                  {"Start with Discovery"}
                </ApprovedLink>
                <ApprovedLink href={"how-it-works.html#lesson"}>
                  {"Try a fraction lesson"}
                </ApprovedLink>
                <ApprovedLink href={"how-it-works.html#team"}>
                  {"Meet the care team"}
                </ApprovedLink>
              </div>
            </details>
            <ApprovedLink href={"family-stories.html"} aria-current={"page"}>
              {"Family experiences"}
            </ApprovedLink>
            <ApprovedLink href={"pricing.html"}>{"Pricing"}</ApprovedLink>
            <details className={"navgroup"}>
              <summary>{"Schools & districts"}</summary>
              <div className={"navdrop"}>
                <ApprovedLink href={"educators.html"}>
                  {"For educators"}
                </ApprovedLink>
                <ApprovedLink
                  href={"https://aivolearning.com/institutions/discovery"}
                >
                  {"Discuss a school pilot"}
                </ApprovedLink>
              </div>
            </details>
            <details className={"navgroup"}>
              <summary>{"Trust"}</summary>
              <div className={"navdrop"}>
                <ApprovedLink href={"https://aivolearning.com/trust"}>
                  {"Trust center"}
                </ApprovedLink>
                <ApprovedLink href={"family-stories.html#reporting-method"}>
                  {"About the pilot illustrations"}
                </ApprovedLink>
              </div>
            </details>
            <ApprovedLink
              className={"menu-login"}
              href={"https://app.aivolearning.com/signin"}
            >
              {"Log in"}
            </ApprovedLink>
            <div className="mobile-app-links">{mobileAppLinks}</div>
            <div className="approved-language-picker">{languagePicker}</div>
          </nav>
          <div className={"navright"}>
            <ApprovedLink
              className={"login"}
              href={"https://app.aivolearning.com/signin"}
            >
              {"Log in"}
            </ApprovedLink>
            <ApprovedLink
              className={"btn sm"}
              href={"https://app.aivolearning.com/signup"}
            >
              {"Start free"}
            </ApprovedLink>
          </div>
        </div>
      </header>
      <main id={"main"}>
        <header className={"wrap pagetop"}>
          <p className={"ey"}>{"De-identified pilot parent testimonials"}</p>
          <h1>
            {"Learning at home, "}
            <em className={"accent"}>{"in parents’ words."}</em>
          </h1>
          <p className={"lead"}>
            {
              "Six parents who participated in the Aivo pilot describe specific moments from their families’ experience."
            }
          </p>
          <nav className={"pnav"} aria-label={"On this page"}>
            <ApprovedLink href={"#reporting-method"}>
              {"Explore pilot cases"}
            </ApprovedLink>
            <ApprovedLink href={"#parent-voices"}>
              {"Read parent testimonials"}
            </ApprovedLink>
          </nav>
        </header>
        <section className={"section tight bgwhite"} id={"reporting-method"}>
          <div className={"wrap"}>
            <h2>{"Inside the pilot"}</h2>
            <p className={"lead"}>
              {
                "Explore six modeled example profiles from a set of 47. They span all five learning pathways and three grade bands. The profiles and charts are modeled data, generated to match the averages from the 12-week pilot. They are examples and do not show any individual child. Current lessons are in English, and live speech assessment is unavailable."
              }
            </p>
            <div className={"pilot-browser"}>
              <div className={"pilot-chooser"} data-enhanced={""} hidden>
                <button
                  type={"button"}
                  data-pilot-view={"cases"}
                  aria-controls={"pilot-cases"}
                  aria-pressed={"true"}
                >
                  {"Featured cases (6)"}
                </button>
                <button
                  type={"button"}
                  data-pilot-view={"cohort"}
                  aria-controls={"pilot-cohort"}
                  aria-pressed={"false"}
                >
                  {"Cohort overview"}
                </button>
              </div>
              <section id={"pilot-cases"} aria-label={"Featured pilot cases"}>
                <div className={"case-files"}>
                  <details
                    name={"pilot-case-files"}
                    className={"case-file"}
                    id={"case-LRN-5BB6"}
                    data-profile={"Dyslexia & Reading SLD"}
                  >
                    <summary>
                      <span className={"file-profile"}>
                        {"Dyslexia & Reading SLD"}
                      </span>{" "}
                      <span className={"file-grade"}>{"Middle school"}</span>{" "}
                      <span className={"file-id"}>{"LRN-5BB6"}</span>
                      <span
                        className={"file-chevron"}
                        aria-hidden={"true"}
                      ></span>
                    </summary>
                    <article
                      className={"pilot-case"}
                      data-case={"LRN-5BB6"}
                      aria-label={"Case LRN-5BB6"}
                    >
                      {"\n"}
                      <div className={"pilot-top"}>
                        <div className={"pilot-chips"}>
                          <span>{"Dyslexia & Reading SLD"}</span>
                          <span>{"Middle school"}</span>
                          <span>{"Modeled pilot data"}</span>
                        </div>
                        <h3>{"Case LRN-5BB6"}</h3>
                        <p>
                          {
                            "Learning supports: Dual-coding audio synthesis, syllable/phoneme chunking & dynamic lexile bridging."
                          }
                        </p>
                      </div>
                      {"\n"}
                      <div className={"pilot-body"}>
                        <div className={"pilot-metrics"}>
                          <div className={"pilot-metric"}>
                            <h4>{"Mastery"}</h4>
                            <p>
                              {"45.2 pts "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 66.1 pts"}
                            </p>
                            <small>{"+20.9 points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Grade-level gap"}</h4>
                            <p>
                              {"−2.06 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −0.56"}
                            </p>
                            <small>{"Change of 1.5 grade levels"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Completion"}</h4>
                            <p>
                              {"53.8% "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 94.8%"}
                            </p>
                            <small>{"+41 percentage points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Scaffolding"}</h4>
                            <p>
                              {"−1.6 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −0.5"}
                            </p>
                            <small>{"11 increases in task rigor"}</small>
                          </div>
                        </div>
                        <div className={"pilot-plots"}>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"Five learning areas"}</h4>
                            <div
                              className={"pilot-switch"}
                              aria-label={"Chart view"}
                            >
                              <button
                                type={"button"}
                                data-chart={"radar"}
                                aria-pressed={"true"}
                              >
                                {"Radar"}
                              </button>
                              <button
                                type={"button"}
                                data-chart={"bars"}
                                aria-pressed={"false"}
                              >
                                {"Bars"}
                              </button>
                            </div>
                            <div className={"pilot-legend"}>
                              <span>{"Baseline"}</span>
                              <span>{"Week 12"}</span>
                            </div>
                            <div data-plot={"radar"}>
                              <svg
                                className={"pilot-radar"}
                                viewBox={"0 0 350 220"}
                                aria-hidden={"true"}
                              >
                                <polygon
                                  points={
                                    "175.00,90.50 195.45,105.36 187.64,129.39 162.36,129.39 154.55,105.36"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,69.00 215.90,98.71 200.27,146.79 149.73,146.79 134.10,98.71"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,47.50 236.34,92.07 212.91,164.18 137.09,164.18 113.66,92.07"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,26.00 256.79,85.42 225.55,181.58 124.45,181.58 93.21,85.42"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <path
                                  d={"M175 112 L175.00,26.00"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L256.79,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L225.55,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L124.45,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L93.21,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <polygon
                                  points={
                                    "175.00,52.14 228.90,94.49 207.60,156.88 143.51,155.35 119.22,93.88"
                                  }
                                  fill={"var(--violet)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--violet)"}
                                  strokeWidth={"3"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,75.88 216.39,98.55 198.25,144.00 152.66,142.75 139.67,100.52"
                                  }
                                  fill={"var(--ink)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--ink)"}
                                  strokeWidth={"3"}
                                  strokeDasharray={"5 4"}
                                ></polygon>
                                <text
                                  x={"175"}
                                  y={"15"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"ELA literacy"}
                                </text>
                                <text
                                  x={"266"}
                                  y={"80"}
                                  textAnchor={"start"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Mathematics"}
                                </text>
                                <text
                                  x={"232"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Science"}
                                </text>
                                <text
                                  x={"119"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Social-emotional"}
                                </text>
                                <text
                                  x={"84"}
                                  y={"80"}
                                  textAnchor={"end"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Oral expression (illustrative)"}
                                </text>
                              </svg>
                            </div>
                            <div data-plot={"bars"} hidden>
                              <div className={"pilot-bar"}>
                                <span>{"ELA literacy"}</span>
                                <i
                                  style={{ width: "42%" }}
                                  title={"Baseline 42"}
                                ></i>
                                <b
                                  style={{ width: "69.6%" }}
                                  title={"Week 12 69.6"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Mathematics"}</span>
                                <i
                                  style={{ width: "50.6%" }}
                                  title={"Baseline 50.6"}
                                ></i>
                                <b
                                  style={{ width: "65.9%" }}
                                  title={"Week 12 65.9"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Science"}</span>
                                <i
                                  style={{ width: "46%" }}
                                  title={"Baseline 46"}
                                ></i>
                                <b
                                  style={{ width: "64.5%" }}
                                  title={"Week 12 64.5"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Social-emotional"}</span>
                                <i
                                  style={{ width: "44.2%" }}
                                  title={"Baseline 44.2"}
                                ></i>
                                <b
                                  style={{ width: "62.3%" }}
                                  title={"Week 12 62.3"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Oral expression (illustrative)"}</span>
                                <i
                                  style={{ width: "43.2%" }}
                                  title={"Baseline 43.2"}
                                ></i>
                                <b
                                  style={{ width: "68.2%" }}
                                  title={"Week 12 68.2"}
                                ></b>
                              </div>
                            </div>
                            {"\n"}
                            <details>
                              <summary>{"Read the chart values"}</summary>
                              <table>
                                <thead>
                                  <tr>
                                    <th>{"Domain"}</th>
                                    <th>{"Baseline"}</th>
                                    <th>{"Week 12"}</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr>
                                    <th scope={"row"}>{"ELA literacy"}</th>
                                    <td>{"42"}</td>
                                    <td>{"69.6"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Mathematics"}</th>
                                    <td>{"50.6"}</td>
                                    <td>{"65.9"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Science"}</th>
                                    <td>{"46"}</td>
                                    <td>{"64.5"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Social-emotional"}</th>
                                    <td>{"44.2"}</td>
                                    <td>{"62.3"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Oral expression (illustrative)"}</th>
                                    <td>{"43.2"}</td>
                                    <td>{"68.2"}</td>
                                  </tr>
                                </tbody>
                              </table>
                            </details>
                            <small>
                              {"Mastery in points on a 0–100 scale."}
                            </small>
                          </section>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"12-week milestones"}</h4>
                            <table>
                              <thead>
                                <tr>
                                  <th>{"Week"}</th>
                                  <th>{"Mastery"}</th>
                                  <th>{"Scaffolding¹"}</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <th scope={"row"}>{"Week 1"}</th>
                                  <td>{"45.2 pts"}</td>
                                  <td>{"−1.6"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 4"}</th>
                                  <td>{"52.3 pts"}</td>
                                  <td>{"−1.23"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 8"}</th>
                                  <td>{"60.2 pts"}</td>
                                  <td>{"−0.81"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 12"}</th>
                                  <td>{"66.1 pts"}</td>
                                  <td>{"−0.5"}</td>
                                </tr>
                              </tbody>
                            </table>
                            <p className={"pilot-note"}>
                              {
                                "¹ The source expresses scaffolding relative to grade level in grade-level equivalents. A value closer to zero indicates support nearer grade level."
                              }
                            </p>
                          </section>
                        </div>
                      </div>
                    </article>
                  </details>
                  <details
                    name={"pilot-case-files"}
                    className={"case-file"}
                    id={"case-LRN-3D07"}
                    data-profile={"Autism Spectrum & Sensory (ASD)"}
                  >
                    <summary>
                      <span className={"file-profile"}>
                        {"Autism Spectrum & Sensory (ASD)"}
                      </span>{" "}
                      <span className={"file-grade"}>{"Elementary"}</span>{" "}
                      <span className={"file-id"}>{"LRN-3D07"}</span>
                      <span
                        className={"file-chevron"}
                        aria-hidden={"true"}
                      ></span>
                    </summary>
                    <article
                      className={"pilot-case"}
                      data-case={"LRN-3D07"}
                      aria-label={"Case LRN-3D07"}
                    >
                      {"\n"}
                      <div className={"pilot-top"}>
                        <div className={"pilot-chips"}>
                          <span>{"Autism Spectrum & Sensory (ASD)"}</span>
                          <span>{"Elementary"}</span>
                          <span>{"Modeled pilot data"}</span>
                        </div>
                        <h3>{"Case LRN-3D07"}</h3>
                        <p>
                          {
                            "Learning supports: Low-arousal sensory UI, predictable visual schedules & pragmatic SEL cue modeling."
                          }
                        </p>
                      </div>
                      {"\n"}
                      <div className={"pilot-body"}>
                        <div className={"pilot-metrics"}>
                          <div className={"pilot-metric"}>
                            <h4>{"Mastery"}</h4>
                            <p>
                              {"35.9 pts "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 52.9 pts"}
                            </p>
                            <small>{"+17 points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Grade-level gap"}</h4>
                            <p>
                              {"−2.72 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −1.51"}
                            </p>
                            <small>{"Change of 1.21 grade levels"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Completion"}</h4>
                            <p>
                              {"43.7% "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 91.7%"}
                            </p>
                            <small>{"+48 percentage points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Scaffolding"}</h4>
                            <p>
                              {"−2.4 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −0.9"}
                            </p>
                            <small>{"15 increases in task rigor"}</small>
                          </div>
                        </div>
                        <div className={"pilot-plots"}>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"Five learning areas"}</h4>
                            <div
                              className={"pilot-switch"}
                              aria-label={"Chart view"}
                            >
                              <button
                                type={"button"}
                                data-chart={"radar"}
                                aria-pressed={"true"}
                              >
                                {"Radar"}
                              </button>
                              <button
                                type={"button"}
                                data-chart={"bars"}
                                aria-pressed={"false"}
                              >
                                {"Bars"}
                              </button>
                            </div>
                            <div className={"pilot-legend"}>
                              <span>{"Baseline"}</span>
                              <span>{"Week 12"}</span>
                            </div>
                            <div data-plot={"radar"}>
                              <svg
                                className={"pilot-radar"}
                                viewBox={"0 0 350 220"}
                                aria-hidden={"true"}
                              >
                                <polygon
                                  points={
                                    "175.00,90.50 195.45,105.36 187.64,129.39 162.36,129.39 154.55,105.36"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,69.00 215.90,98.71 200.27,146.79 149.73,146.79 134.10,98.71"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,47.50 236.34,92.07 212.91,164.18 137.09,164.18 113.66,92.07"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,26.00 256.79,85.42 225.55,181.58 124.45,181.58 93.21,85.42"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <path
                                  d={"M175 112 L175.00,26.00"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L256.79,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L225.55,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L124.45,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L93.21,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <polygon
                                  points={
                                    "175.00,67.71 219.25,97.62 202.25,149.50 148.46,148.53 132.06,98.05"
                                  }
                                  fill={"var(--violet)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--violet)"}
                                  strokeWidth={"3"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,80.44 209.19,100.89 195.42,140.11 159.68,133.08 150.22,103.95"
                                  }
                                  fill={"var(--ink)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--ink)"}
                                  strokeWidth={"3"}
                                  strokeDasharray={"5 4"}
                                ></polygon>
                                <text
                                  x={"175"}
                                  y={"15"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"ELA literacy"}
                                </text>
                                <text
                                  x={"266"}
                                  y={"80"}
                                  textAnchor={"start"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Mathematics"}
                                </text>
                                <text
                                  x={"232"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Science"}
                                </text>
                                <text
                                  x={"119"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Social-emotional"}
                                </text>
                                <text
                                  x={"84"}
                                  y={"80"}
                                  textAnchor={"end"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Oral expression (illustrative)"}
                                </text>
                              </svg>
                            </div>
                            <div data-plot={"bars"} hidden>
                              <div className={"pilot-bar"}>
                                <span>{"ELA literacy"}</span>
                                <i
                                  style={{ width: "36.7%" }}
                                  title={"Baseline 36.7"}
                                ></i>
                                <b
                                  style={{ width: "51.5%" }}
                                  title={"Week 12 51.5"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Mathematics"}</span>
                                <i
                                  style={{ width: "41.8%" }}
                                  title={"Baseline 41.8"}
                                ></i>
                                <b
                                  style={{ width: "54.1%" }}
                                  title={"Week 12 54.1"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Science"}</span>
                                <i
                                  style={{ width: "40.4%" }}
                                  title={"Baseline 40.4"}
                                ></i>
                                <b
                                  style={{ width: "53.9%" }}
                                  title={"Week 12 53.9"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Social-emotional"}</span>
                                <i
                                  style={{ width: "30.3%" }}
                                  title={"Baseline 30.3"}
                                ></i>
                                <b
                                  style={{ width: "52.5%" }}
                                  title={"Week 12 52.5"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Oral expression (illustrative)"}</span>
                                <i
                                  style={{ width: "30.3%" }}
                                  title={"Baseline 30.3"}
                                ></i>
                                <b
                                  style={{ width: "52.5%" }}
                                  title={"Week 12 52.5"}
                                ></b>
                              </div>
                            </div>
                            {"\n"}
                            <details>
                              <summary>{"Read the chart values"}</summary>
                              <table>
                                <thead>
                                  <tr>
                                    <th>{"Domain"}</th>
                                    <th>{"Baseline"}</th>
                                    <th>{"Week 12"}</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr>
                                    <th scope={"row"}>{"ELA literacy"}</th>
                                    <td>{"36.7"}</td>
                                    <td>{"51.5"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Mathematics"}</th>
                                    <td>{"41.8"}</td>
                                    <td>{"54.1"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Science"}</th>
                                    <td>{"40.4"}</td>
                                    <td>{"53.9"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Social-emotional"}</th>
                                    <td>{"30.3"}</td>
                                    <td>{"52.5"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Oral expression (illustrative)"}</th>
                                    <td>{"30.3"}</td>
                                    <td>{"52.5"}</td>
                                  </tr>
                                </tbody>
                              </table>
                            </details>
                            <small>
                              {"Mastery in points on a 0–100 scale."}
                            </small>
                          </section>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"12-week milestones"}</h4>
                            <table>
                              <thead>
                                <tr>
                                  <th>{"Week"}</th>
                                  <th>{"Mastery"}</th>
                                  <th>{"Scaffolding¹"}</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <th scope={"row"}>{"Week 1"}</th>
                                  <td>{"35.9 pts"}</td>
                                  <td>{"−2.4"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 4"}</th>
                                  <td>{"41.7 pts"}</td>
                                  <td>{"−1.89"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 8"}</th>
                                  <td>{"48.1 pts"}</td>
                                  <td>{"−1.32"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 12"}</th>
                                  <td>{"52.9 pts"}</td>
                                  <td>{"−0.9"}</td>
                                </tr>
                              </tbody>
                            </table>
                            <p className={"pilot-note"}>
                              {
                                "¹ The source expresses scaffolding relative to grade level in grade-level equivalents. A value closer to zero indicates support nearer grade level."
                              }
                            </p>
                          </section>
                        </div>
                      </div>
                    </article>
                  </details>
                  <details
                    name={"pilot-case-files"}
                    className={"case-file"}
                    id={"case-LRN-857B"}
                    data-profile={"Speech-Language & Dyscalculia SLD"}
                  >
                    <summary>
                      <span className={"file-profile"}>
                        {"Speech-Language & Dyscalculia SLD"}
                      </span>{" "}
                      <span className={"file-grade"}>
                        {"Multi-stage"}
                      </span>{" "}
                      <span className={"file-id"}>{"LRN-857B"}</span>
                      <span
                        className={"file-chevron"}
                        aria-hidden={"true"}
                      ></span>
                    </summary>
                    <article
                      className={"pilot-case"}
                      data-case={"LRN-857B"}
                      aria-label={"Case LRN-857B"}
                    >
                      {"\n"}
                      <div className={"pilot-top"}>
                        <div className={"pilot-chips"}>
                          <span>{"Speech-Language & Dyscalculia SLD"}</span>
                          <span>{"Multi-stage"}</span>
                          <span>{"Modeled pilot data"}</span>
                        </div>
                        <h3>{"Case LRN-857B"}</h3>
                        <p>
                          {
                            "Learning supports: Interactive visual math manipulatives, expressive speech prompts & concept scaffolding."
                          }
                        </p>
                      </div>
                      {"\n"}
                      <div className={"pilot-body"}>
                        <div className={"pilot-metrics"}>
                          <div className={"pilot-metric"}>
                            <h4>{"Mastery"}</h4>
                            <p>
                              {"46.9 pts "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 53.2 pts"}
                            </p>
                            <small>{"+6.3 points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Grade-level gap"}</h4>
                            <p>
                              {"−1.94 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −1.49"}
                            </p>
                            <small>{"Change of 0.45 grade levels"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Completion"}</h4>
                            <p>
                              {"54.9% "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 69.7%"}
                            </p>
                            <small>{"+14.8 percentage points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Scaffolding"}</h4>
                            <p>
                              {"−1.5 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −1"}
                            </p>
                            <small>{"5 increases in task rigor"}</small>
                          </div>
                        </div>
                        <div className={"pilot-plots"}>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"Five learning areas"}</h4>
                            <div
                              className={"pilot-switch"}
                              aria-label={"Chart view"}
                            >
                              <button
                                type={"button"}
                                data-chart={"radar"}
                                aria-pressed={"true"}
                              >
                                {"Radar"}
                              </button>
                              <button
                                type={"button"}
                                data-chart={"bars"}
                                aria-pressed={"false"}
                              >
                                {"Bars"}
                              </button>
                            </div>
                            <div className={"pilot-legend"}>
                              <span>{"Baseline"}</span>
                              <span>{"Week 12"}</span>
                            </div>
                            <div data-plot={"radar"}>
                              <svg
                                className={"pilot-radar"}
                                viewBox={"0 0 350 220"}
                                aria-hidden={"true"}
                              >
                                <polygon
                                  points={
                                    "175.00,90.50 195.45,105.36 187.64,129.39 162.36,129.39 154.55,105.36"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,69.00 215.90,98.71 200.27,146.79 149.73,146.79 134.10,98.71"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,47.50 236.34,92.07 212.91,164.18 137.09,164.18 113.66,92.07"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,26.00 256.79,85.42 225.55,181.58 124.45,181.58 93.21,85.42"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <path
                                  d={"M175 112 L175.00,26.00"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L256.79,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L225.55,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L124.45,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L93.21,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <polygon
                                  points={
                                    "175.00,66.16 218.10,97.99 202.50,149.85 146.95,150.61 134.02,98.69"
                                  }
                                  fill={"var(--violet)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--violet)"}
                                  strokeWidth={"3"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,70.81 212.30,99.88 199.36,145.54 149.83,146.65 139.83,100.57"
                                  }
                                  fill={"var(--ink)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--ink)"}
                                  strokeWidth={"3"}
                                  strokeDasharray={"5 4"}
                                ></polygon>
                                <text
                                  x={"175"}
                                  y={"15"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"ELA literacy"}
                                </text>
                                <text
                                  x={"266"}
                                  y={"80"}
                                  textAnchor={"start"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Mathematics"}
                                </text>
                                <text
                                  x={"232"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Science"}
                                </text>
                                <text
                                  x={"119"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Social-emotional"}
                                </text>
                                <text
                                  x={"84"}
                                  y={"80"}
                                  textAnchor={"end"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Oral expression (illustrative)"}
                                </text>
                              </svg>
                            </div>
                            <div data-plot={"bars"} hidden>
                              <div className={"pilot-bar"}>
                                <span>{"ELA literacy"}</span>
                                <i
                                  style={{ width: "47.9%" }}
                                  title={"Baseline 47.9"}
                                ></i>
                                <b
                                  style={{ width: "53.3%" }}
                                  title={"Week 12 53.3"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Mathematics"}</span>
                                <i
                                  style={{ width: "45.6%" }}
                                  title={"Baseline 45.6"}
                                ></i>
                                <b
                                  style={{ width: "52.7%" }}
                                  title={"Week 12 52.7"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Science"}</span>
                                <i
                                  style={{ width: "48.2%" }}
                                  title={"Baseline 48.2"}
                                ></i>
                                <b
                                  style={{ width: "54.4%" }}
                                  title={"Week 12 54.4"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Social-emotional"}</span>
                                <i
                                  style={{ width: "49.8%" }}
                                  title={"Baseline 49.8"}
                                ></i>
                                <b
                                  style={{ width: "55.5%" }}
                                  title={"Week 12 55.5"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Oral expression (illustrative)"}</span>
                                <i
                                  style={{ width: "43%" }}
                                  title={"Baseline 43"}
                                ></i>
                                <b
                                  style={{ width: "50.1%" }}
                                  title={"Week 12 50.1"}
                                ></b>
                              </div>
                            </div>
                            {"\n"}
                            <details>
                              <summary>{"Read the chart values"}</summary>
                              <table>
                                <thead>
                                  <tr>
                                    <th>{"Domain"}</th>
                                    <th>{"Baseline"}</th>
                                    <th>{"Week 12"}</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr>
                                    <th scope={"row"}>{"ELA literacy"}</th>
                                    <td>{"47.9"}</td>
                                    <td>{"53.3"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Mathematics"}</th>
                                    <td>{"45.6"}</td>
                                    <td>{"52.7"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Science"}</th>
                                    <td>{"48.2"}</td>
                                    <td>{"54.4"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Social-emotional"}</th>
                                    <td>{"49.8"}</td>
                                    <td>{"55.5"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Oral expression (illustrative)"}</th>
                                    <td>{"43"}</td>
                                    <td>{"50.1"}</td>
                                  </tr>
                                </tbody>
                              </table>
                            </details>
                            <small>
                              {"Mastery in points on a 0–100 scale."}
                            </small>
                          </section>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"12-week milestones"}</h4>
                            <table>
                              <thead>
                                <tr>
                                  <th>{"Week"}</th>
                                  <th>{"Mastery"}</th>
                                  <th>{"Scaffolding¹"}</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <th scope={"row"}>{"Week 1"}</th>
                                  <td>{"46.9 pts"}</td>
                                  <td>{"−1.5"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 4"}</th>
                                  <td>{"49 pts"}</td>
                                  <td>{"−1.33"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 8"}</th>
                                  <td>{"51.4 pts"}</td>
                                  <td>{"−1.14"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 12"}</th>
                                  <td>{"53.2 pts"}</td>
                                  <td>{"−1"}</td>
                                </tr>
                              </tbody>
                            </table>
                            <p className={"pilot-note"}>
                              {
                                "¹ The source expresses scaffolding relative to grade level in grade-level equivalents. A value closer to zero indicates support nearer grade level."
                              }
                            </p>
                          </section>
                        </div>
                      </div>
                    </article>
                  </details>
                  <details
                    name={"pilot-case-files"}
                    className={"case-file"}
                    id={"case-LRN-AF63"}
                    data-profile={"Dyslexia & Reading SLD"}
                  >
                    <summary>
                      <span className={"file-profile"}>
                        {"Dyslexia & Reading SLD"}
                      </span>{" "}
                      <span className={"file-grade"}>{"Elementary"}</span>{" "}
                      <span className={"file-id"}>{"LRN-AF63"}</span>
                      <span
                        className={"file-chevron"}
                        aria-hidden={"true"}
                      ></span>
                    </summary>
                    <article
                      className={"pilot-case"}
                      data-case={"LRN-AF63"}
                      aria-label={"Case LRN-AF63"}
                    >
                      {"\n"}
                      <div className={"pilot-top"}>
                        <div className={"pilot-chips"}>
                          <span>{"Dyslexia & Reading SLD"}</span>
                          <span>{"Elementary"}</span>
                          <span>{"Modeled pilot data"}</span>
                        </div>
                        <h3>{"Case LRN-AF63"}</h3>
                        <p>
                          {
                            "Learning supports: Dual-coding audio synthesis, syllable/phoneme chunking & dynamic lexile bridging."
                          }
                        </p>
                      </div>
                      {"\n"}
                      <div className={"pilot-body"}>
                        <div className={"pilot-metrics"}>
                          <div className={"pilot-metric"}>
                            <h4>{"Mastery"}</h4>
                            <p>
                              {"47.1 pts "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 63.8 pts"}
                            </p>
                            <small>{"+16.7 points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Grade-level gap"}</h4>
                            <p>
                              {"−1.92 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −0.73"}
                            </p>
                            <small>{"Change of 1.19 grade levels"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Completion"}</h4>
                            <p>
                              {"52% "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 93.7%"}
                            </p>
                            <small>{"+41.7 percentage points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Scaffolding"}</h4>
                            <p>
                              {"−1.8 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −0.5"}
                            </p>
                            <small>{"13 increases in task rigor"}</small>
                          </div>
                        </div>
                        <div className={"pilot-plots"}>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"Five learning areas"}</h4>
                            <div
                              className={"pilot-switch"}
                              aria-label={"Chart view"}
                            >
                              <button
                                type={"button"}
                                data-chart={"radar"}
                                aria-pressed={"true"}
                              >
                                {"Radar"}
                              </button>
                              <button
                                type={"button"}
                                data-chart={"bars"}
                                aria-pressed={"false"}
                              >
                                {"Bars"}
                              </button>
                            </div>
                            <div className={"pilot-legend"}>
                              <span>{"Baseline"}</span>
                              <span>{"Week 12"}</span>
                            </div>
                            <div data-plot={"radar"}>
                              <svg
                                className={"pilot-radar"}
                                viewBox={"0 0 350 220"}
                                aria-hidden={"true"}
                              >
                                <polygon
                                  points={
                                    "175.00,90.50 195.45,105.36 187.64,129.39 162.36,129.39 154.55,105.36"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,69.00 215.90,98.71 200.27,146.79 149.73,146.79 134.10,98.71"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,47.50 236.34,92.07 212.91,164.18 137.09,164.18 113.66,92.07"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,26.00 256.79,85.42 225.55,181.58 124.45,181.58 93.21,85.42"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <path
                                  d={"M175 112 L175.00,26.00"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L256.79,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L225.55,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L124.45,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L93.21,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <polygon
                                  points={
                                    "175.00,55.84 226.69,95.20 207.50,156.74 142.24,157.08 124.78,95.68"
                                  }
                                  fill={"var(--violet)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--violet)"}
                                  strokeWidth={"3"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,75.02 216.55,98.50 199.87,146.23 149.42,147.21 140.73,100.86"
                                  }
                                  fill={"var(--ink)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--ink)"}
                                  strokeWidth={"3"}
                                  strokeDasharray={"5 4"}
                                ></polygon>
                                <text
                                  x={"175"}
                                  y={"15"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"ELA literacy"}
                                </text>
                                <text
                                  x={"266"}
                                  y={"80"}
                                  textAnchor={"start"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Mathematics"}
                                </text>
                                <text
                                  x={"232"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Science"}
                                </text>
                                <text
                                  x={"119"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Social-emotional"}
                                </text>
                                <text
                                  x={"84"}
                                  y={"80"}
                                  textAnchor={"end"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Oral expression (illustrative)"}
                                </text>
                              </svg>
                            </div>
                            <div data-plot={"bars"} hidden>
                              <div className={"pilot-bar"}>
                                <span>{"ELA literacy"}</span>
                                <i
                                  style={{ width: "43%" }}
                                  title={"Baseline 43"}
                                ></i>
                                <b
                                  style={{ width: "65.3%" }}
                                  title={"Week 12 65.3"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Mathematics"}</span>
                                <i
                                  style={{ width: "50.8%" }}
                                  title={"Baseline 50.8"}
                                ></i>
                                <b
                                  style={{ width: "63.2%" }}
                                  title={"Week 12 63.2"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Science"}</span>
                                <i
                                  style={{ width: "49.2%" }}
                                  title={"Baseline 49.2"}
                                ></i>
                                <b
                                  style={{ width: "64.3%" }}
                                  title={"Week 12 64.3"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Social-emotional"}</span>
                                <i
                                  style={{ width: "50.6%" }}
                                  title={"Baseline 50.6"}
                                ></i>
                                <b
                                  style={{ width: "64.8%" }}
                                  title={"Week 12 64.8"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Oral expression (illustrative)"}</span>
                                <i
                                  style={{ width: "41.9%" }}
                                  title={"Baseline 41.9"}
                                ></i>
                                <b
                                  style={{ width: "61.4%" }}
                                  title={"Week 12 61.4"}
                                ></b>
                              </div>
                            </div>
                            {"\n"}
                            <details>
                              <summary>{"Read the chart values"}</summary>
                              <table>
                                <thead>
                                  <tr>
                                    <th>{"Domain"}</th>
                                    <th>{"Baseline"}</th>
                                    <th>{"Week 12"}</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr>
                                    <th scope={"row"}>{"ELA literacy"}</th>
                                    <td>{"43"}</td>
                                    <td>{"65.3"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Mathematics"}</th>
                                    <td>{"50.8"}</td>
                                    <td>{"63.2"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Science"}</th>
                                    <td>{"49.2"}</td>
                                    <td>{"64.3"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Social-emotional"}</th>
                                    <td>{"50.6"}</td>
                                    <td>{"64.8"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Oral expression (illustrative)"}</th>
                                    <td>{"41.9"}</td>
                                    <td>{"61.4"}</td>
                                  </tr>
                                </tbody>
                              </table>
                            </details>
                            <small>
                              {"Mastery in points on a 0–100 scale."}
                            </small>
                          </section>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"12-week milestones"}</h4>
                            <table>
                              <thead>
                                <tr>
                                  <th>{"Week"}</th>
                                  <th>{"Mastery"}</th>
                                  <th>{"Scaffolding¹"}</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <th scope={"row"}>{"Week 1"}</th>
                                  <td>{"47.1 pts"}</td>
                                  <td>{"−1.8"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 4"}</th>
                                  <td>{"52.8 pts"}</td>
                                  <td>{"−1.36"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 8"}</th>
                                  <td>{"59.1 pts"}</td>
                                  <td>{"−0.86"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 12"}</th>
                                  <td>{"63.8 pts"}</td>
                                  <td>{"−0.5"}</td>
                                </tr>
                              </tbody>
                            </table>
                            <p className={"pilot-note"}>
                              {
                                "¹ The source expresses scaffolding relative to grade level in grade-level equivalents. A value closer to zero indicates support nearer grade level."
                              }
                            </p>
                          </section>
                        </div>
                      </div>
                    </article>
                  </details>
                  <details
                    name={"pilot-case-files"}
                    className={"case-file"}
                    id={"case-LRN-F5B2"}
                    data-profile={"ADHD & Executive Function"}
                  >
                    <summary>
                      <span className={"file-profile"}>
                        {"ADHD & Executive Function"}
                      </span>{" "}
                      <span className={"file-grade"}>{"Middle school"}</span>{" "}
                      <span className={"file-id"}>{"LRN-F5B2"}</span>
                      <span
                        className={"file-chevron"}
                        aria-hidden={"true"}
                      ></span>
                    </summary>
                    <article
                      className={"pilot-case"}
                      data-case={"LRN-F5B2"}
                      aria-label={"Case LRN-F5B2"}
                    >
                      {"\n"}
                      <div className={"pilot-top"}>
                        <div className={"pilot-chips"}>
                          <span>{"ADHD & Executive Function"}</span>
                          <span>{"Middle school"}</span>
                          <span>{"Modeled pilot data"}</span>
                        </div>
                        <h3>{"Case LRN-F5B2"}</h3>
                        <p>
                          {
                            "Learning supports: 6-minute guided micro-sprints, cognitive load pacing & immediate mastery feedback."
                          }
                        </p>
                      </div>
                      {"\n"}
                      <div className={"pilot-body"}>
                        <div className={"pilot-metrics"}>
                          <div className={"pilot-metric"}>
                            <h4>{"Mastery"}</h4>
                            <p>
                              {"45.2 pts "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 61.5 pts"}
                            </p>
                            <small>{"+16.3 points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Grade-level gap"}</h4>
                            <p>
                              {"−2.06 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −0.89"}
                            </p>
                            <small>{"Change of 1.17 grade levels"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Completion"}</h4>
                            <p>
                              {"45.6% "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 91.7%"}
                            </p>
                            <small>{"+46.1 percentage points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Scaffolding"}</h4>
                            <p>
                              {"−1.6 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −0.5"}
                            </p>
                            <small>{"11 increases in task rigor"}</small>
                          </div>
                        </div>
                        <div className={"pilot-plots"}>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"Five learning areas"}</h4>
                            <div
                              className={"pilot-switch"}
                              aria-label={"Chart view"}
                            >
                              <button
                                type={"button"}
                                data-chart={"radar"}
                                aria-pressed={"true"}
                              >
                                {"Radar"}
                              </button>
                              <button
                                type={"button"}
                                data-chart={"bars"}
                                aria-pressed={"false"}
                              >
                                {"Bars"}
                              </button>
                            </div>
                            <div className={"pilot-legend"}>
                              <span>{"Baseline"}</span>
                              <span>{"Week 12"}</span>
                            </div>
                            <div data-plot={"radar"}>
                              <svg
                                className={"pilot-radar"}
                                viewBox={"0 0 350 220"}
                                aria-hidden={"true"}
                              >
                                <polygon
                                  points={
                                    "175.00,90.50 195.45,105.36 187.64,129.39 162.36,129.39 154.55,105.36"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,69.00 215.90,98.71 200.27,146.79 149.73,146.79 134.10,98.71"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,47.50 236.34,92.07 212.91,164.18 137.09,164.18 113.66,92.07"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,26.00 256.79,85.42 225.55,181.58 124.45,181.58 93.21,85.42"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <path
                                  d={"M175 112 L175.00,26.00"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L256.79,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L225.55,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L124.45,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L93.21,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <polygon
                                  points={
                                    "175.00,58.68 226.04,95.42 207.15,156.25 145.53,152.56 124.94,95.74"
                                  }
                                  fill={"var(--violet)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--violet)"}
                                  strokeWidth={"3"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,73.47 212.38,99.86 198.35,144.14 154.02,140.87 135.90,99.30"
                                  }
                                  fill={"var(--ink)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--ink)"}
                                  strokeWidth={"3"}
                                  strokeDasharray={"5 4"}
                                ></polygon>
                                <text
                                  x={"175"}
                                  y={"15"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"ELA literacy"}
                                </text>
                                <text
                                  x={"266"}
                                  y={"80"}
                                  textAnchor={"start"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Mathematics"}
                                </text>
                                <text
                                  x={"232"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Science"}
                                </text>
                                <text
                                  x={"119"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Social-emotional"}
                                </text>
                                <text
                                  x={"84"}
                                  y={"80"}
                                  textAnchor={"end"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Oral expression (illustrative)"}
                                </text>
                              </svg>
                            </div>
                            <div data-plot={"bars"} hidden>
                              <div className={"pilot-bar"}>
                                <span>{"ELA literacy"}</span>
                                <i
                                  style={{ width: "44.8%" }}
                                  title={"Baseline 44.8"}
                                ></i>
                                <b
                                  style={{ width: "62%" }}
                                  title={"Week 12 62"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Mathematics"}</span>
                                <i
                                  style={{ width: "45.7%" }}
                                  title={"Baseline 45.7"}
                                ></i>
                                <b
                                  style={{ width: "62.4%" }}
                                  title={"Week 12 62.4"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Science"}</span>
                                <i
                                  style={{ width: "46.2%" }}
                                  title={"Baseline 46.2"}
                                ></i>
                                <b
                                  style={{ width: "63.6%" }}
                                  title={"Week 12 63.6"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Social-emotional"}</span>
                                <i
                                  style={{ width: "41.5%" }}
                                  title={"Baseline 41.5"}
                                ></i>
                                <b
                                  style={{ width: "58.3%" }}
                                  title={"Week 12 58.3"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Oral expression (illustrative)"}</span>
                                <i
                                  style={{ width: "47.8%" }}
                                  title={"Baseline 47.8"}
                                ></i>
                                <b
                                  style={{ width: "61.2%" }}
                                  title={"Week 12 61.2"}
                                ></b>
                              </div>
                            </div>
                            {"\n"}
                            <details>
                              <summary>{"Read the chart values"}</summary>
                              <table>
                                <thead>
                                  <tr>
                                    <th>{"Domain"}</th>
                                    <th>{"Baseline"}</th>
                                    <th>{"Week 12"}</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr>
                                    <th scope={"row"}>{"ELA literacy"}</th>
                                    <td>{"44.8"}</td>
                                    <td>{"62"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Mathematics"}</th>
                                    <td>{"45.7"}</td>
                                    <td>{"62.4"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Science"}</th>
                                    <td>{"46.2"}</td>
                                    <td>{"63.6"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Social-emotional"}</th>
                                    <td>{"41.5"}</td>
                                    <td>{"58.3"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Oral expression (illustrative)"}</th>
                                    <td>{"47.8"}</td>
                                    <td>{"61.2"}</td>
                                  </tr>
                                </tbody>
                              </table>
                            </details>
                            <small>
                              {"Mastery in points on a 0–100 scale."}
                            </small>
                          </section>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"12-week milestones"}</h4>
                            <table>
                              <thead>
                                <tr>
                                  <th>{"Week"}</th>
                                  <th>{"Mastery"}</th>
                                  <th>{"Scaffolding¹"}</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <th scope={"row"}>{"Week 1"}</th>
                                  <td>{"45.2 pts"}</td>
                                  <td>{"−1.6"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 4"}</th>
                                  <td>{"50.7 pts"}</td>
                                  <td>{"−1.23"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 8"}</th>
                                  <td>{"56.9 pts"}</td>
                                  <td>{"−0.81"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 12"}</th>
                                  <td>{"61.5 pts"}</td>
                                  <td>{"−0.5"}</td>
                                </tr>
                              </tbody>
                            </table>
                            <p className={"pilot-note"}>
                              {
                                "¹ The source expresses scaffolding relative to grade level in grade-level equivalents. A value closer to zero indicates support nearer grade level."
                              }
                            </p>
                          </section>
                        </div>
                      </div>
                    </article>
                  </details>
                  <details
                    name={"pilot-case-files"}
                    className={"case-file"}
                    id={"case-LRN-3133"}
                    data-profile={"Bilingual / ELL Academic Transfer"}
                  >
                    <summary>
                      <span className={"file-profile"}>
                        {"Bilingual / ELL Academic Transfer"}
                      </span>{" "}
                      <span className={"file-grade"}>
                        {"Multi-stage"}
                      </span>{" "}
                      <span className={"file-id"}>{"LRN-3133"}</span>
                      <span
                        className={"file-chevron"}
                        aria-hidden={"true"}
                      ></span>
                    </summary>
                    <article
                      className={"pilot-case"}
                      data-case={"LRN-3133"}
                      aria-label={"Case LRN-3133"}
                    >
                      {"\n"}
                      <div className={"pilot-top"}>
                        <div className={"pilot-chips"}>
                          <span>{"Bilingual / ELL Academic Transfer"}</span>
                          <span>{"Multi-stage"}</span>
                          <span>{"Modeled pilot data"}</span>
                        </div>
                        <h3>{"Case LRN-3133"}</h3>
                        <p>
                          {
                            "Learning supports: Cross-linguistic academic vocabulary bridging, L1-aware syntax cues & oral fluency pacing."
                          }
                        </p>
                      </div>
                      {"\n"}
                      <div className={"pilot-body"}>
                        <div className={"pilot-metrics"}>
                          <div className={"pilot-metric"}>
                            <h4>{"Mastery"}</h4>
                            <p>
                              {"47 pts "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 65.7 pts"}
                            </p>
                            <small>{"+18.7 points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Grade-level gap"}</h4>
                            <p>
                              {"−1.93 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −0.59"}
                            </p>
                            <small>{"Change of 1.34 grade levels"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Completion"}</h4>
                            <p>
                              {"59.7% "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" 92.7%"}
                            </p>
                            <small>{"+33 percentage points"}</small>
                          </div>
                          <div className={"pilot-metric"}>
                            <h4>{"Scaffolding"}</h4>
                            <p>
                              {"−1.3 "}
                              <span aria-label={"to"}>{"→"}</span>
                              {" −0.5"}
                            </p>
                            <small>{"8 increases in task rigor"}</small>
                          </div>
                        </div>
                        <div className={"pilot-plots"}>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"Five learning areas"}</h4>
                            <div
                              className={"pilot-switch"}
                              aria-label={"Chart view"}
                            >
                              <button
                                type={"button"}
                                data-chart={"radar"}
                                aria-pressed={"true"}
                              >
                                {"Radar"}
                              </button>
                              <button
                                type={"button"}
                                data-chart={"bars"}
                                aria-pressed={"false"}
                              >
                                {"Bars"}
                              </button>
                            </div>
                            <div className={"pilot-legend"}>
                              <span>{"Baseline"}</span>
                              <span>{"Week 12"}</span>
                            </div>
                            <div data-plot={"radar"}>
                              <svg
                                className={"pilot-radar"}
                                viewBox={"0 0 350 220"}
                                aria-hidden={"true"}
                              >
                                <polygon
                                  points={
                                    "175.00,90.50 195.45,105.36 187.64,129.39 162.36,129.39 154.55,105.36"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,69.00 215.90,98.71 200.27,146.79 149.73,146.79 134.10,98.71"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,47.50 236.34,92.07 212.91,164.18 137.09,164.18 113.66,92.07"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,26.00 256.79,85.42 225.55,181.58 124.45,181.58 93.21,85.42"
                                  }
                                  fill={"none"}
                                  stroke={"var(--line)"}
                                  strokeWidth={".9"}
                                ></polygon>
                                <path
                                  d={"M175 112 L175.00,26.00"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L256.79,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L225.55,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L124.45,181.58"}
                                  stroke={"var(--line)"}
                                ></path>
                                <path
                                  d={"M175 112 L93.21,85.42"}
                                  stroke={"var(--line)"}
                                ></path>
                                <polygon
                                  points={
                                    "175.00,54.38 230.45,93.98 207.35,156.53 141.74,157.78 122.74,95.02"
                                  }
                                  fill={"var(--violet)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--violet)"}
                                  strokeWidth={"3"}
                                ></polygon>
                                <polygon
                                  points={
                                    "175.00,74.85 218.59,97.84 199.72,146.02 150.79,145.33 140.89,100.92"
                                  }
                                  fill={"var(--ink)"}
                                  fillOpacity={".22"}
                                  stroke={"var(--ink)"}
                                  strokeWidth={"3"}
                                  strokeDasharray={"5 4"}
                                ></polygon>
                                <text
                                  x={"175"}
                                  y={"15"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"ELA literacy"}
                                </text>
                                <text
                                  x={"266"}
                                  y={"80"}
                                  textAnchor={"start"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Mathematics"}
                                </text>
                                <text
                                  x={"232"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Science"}
                                </text>
                                <text
                                  x={"119"}
                                  y={"206"}
                                  textAnchor={"middle"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Social-emotional"}
                                </text>
                                <text
                                  x={"84"}
                                  y={"80"}
                                  textAnchor={"end"}
                                  fill={"var(--ink)"}
                                  fontSize={"11.5"}
                                >
                                  {"Oral expression (illustrative)"}
                                </text>
                              </svg>
                            </div>
                            <div data-plot={"bars"} hidden>
                              <div className={"pilot-bar"}>
                                <span>{"ELA literacy"}</span>
                                <i
                                  style={{ width: "43.2%" }}
                                  title={"Baseline 43.2"}
                                ></i>
                                <b
                                  style={{ width: "67%" }}
                                  title={"Week 12 67"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Mathematics"}</span>
                                <i
                                  style={{ width: "53.3%" }}
                                  title={"Baseline 53.3"}
                                ></i>
                                <b
                                  style={{ width: "67.8%" }}
                                  title={"Week 12 67.8"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Science"}</span>
                                <i
                                  style={{ width: "48.9%" }}
                                  title={"Baseline 48.9"}
                                ></i>
                                <b
                                  style={{ width: "64%" }}
                                  title={"Week 12 64"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Social-emotional"}</span>
                                <i
                                  style={{ width: "47.9%" }}
                                  title={"Baseline 47.9"}
                                ></i>
                                <b
                                  style={{ width: "65.8%" }}
                                  title={"Week 12 65.8"}
                                ></b>
                              </div>
                              <div className={"pilot-bar"}>
                                <span>{"Oral expression (illustrative)"}</span>
                                <i
                                  style={{ width: "41.7%" }}
                                  title={"Baseline 41.7"}
                                ></i>
                                <b
                                  style={{ width: "63.9%" }}
                                  title={"Week 12 63.9"}
                                ></b>
                              </div>
                            </div>
                            {"\n"}
                            <details>
                              <summary>{"Read the chart values"}</summary>
                              <table>
                                <thead>
                                  <tr>
                                    <th>{"Domain"}</th>
                                    <th>{"Baseline"}</th>
                                    <th>{"Week 12"}</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr>
                                    <th scope={"row"}>{"ELA literacy"}</th>
                                    <td>{"43.2"}</td>
                                    <td>{"67"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Mathematics"}</th>
                                    <td>{"53.3"}</td>
                                    <td>{"67.8"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Science"}</th>
                                    <td>{"48.9"}</td>
                                    <td>{"64"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Social-emotional"}</th>
                                    <td>{"47.9"}</td>
                                    <td>{"65.8"}</td>
                                  </tr>
                                  <tr>
                                    <th scope={"row"}>{"Oral expression (illustrative)"}</th>
                                    <td>{"41.7"}</td>
                                    <td>{"63.9"}</td>
                                  </tr>
                                </tbody>
                              </table>
                            </details>
                            <small>
                              {"Mastery in points on a 0–100 scale."}
                            </small>
                          </section>
                          {"\n"}
                          <section className={"pilot-box"}>
                            <h4>{"12-week milestones"}</h4>
                            <table>
                              <thead>
                                <tr>
                                  <th>{"Week"}</th>
                                  <th>{"Mastery"}</th>
                                  <th>{"Scaffolding¹"}</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <th scope={"row"}>{"Week 1"}</th>
                                  <td>{"47 pts"}</td>
                                  <td>{"−1.3"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 4"}</th>
                                  <td>{"53.4 pts"}</td>
                                  <td>{"−1.03"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 8"}</th>
                                  <td>{"60.5 pts"}</td>
                                  <td>{"−0.72"}</td>
                                </tr>
                                <tr>
                                  <th scope={"row"}>{"Week 12"}</th>
                                  <td>{"65.7 pts"}</td>
                                  <td>{"−0.5"}</td>
                                </tr>
                              </tbody>
                            </table>
                            <p className={"pilot-note"}>
                              {
                                "¹ The source expresses scaffolding relative to grade level in grade-level equivalents. A value closer to zero indicates support nearer grade level."
                              }
                            </p>
                          </section>
                        </div>
                      </div>
                    </article>
                  </details>
                </div>
              </section>
              <div id={"pilot-cohort"}>
                <article
                  className={"pilot-case"}
                  data-case={"cohort"}
                  aria-label={"The cohort across 12 weeks"}
                >
                  {"\n"}
                  <div className={"pilot-top"}>
                    <div className={"pilot-chips"}>
                      <span>{"Cohort overview"}</span>
                      <span>{"Elementary & Middle"}</span>
                      <span>{"Modeled pilot data"}</span>
                    </div>
                    <h3>{"The cohort across 12 weeks"}</h3>
                    <p>
                      {
                        "This reporting model summarizes all 47 Virtual Brain profiles across five learning areas. The values below are cohort means."
                      }
                    </p>
                  </div>
                  {"\n"}
                  <div className={"pilot-body"}>
                    <div className={"pilot-metrics"}>
                      <div className={"pilot-metric"}>
                        <h4>{"Mastery"}</h4>
                        <p>
                          {"45.3 pts "}
                          <span aria-label={"to"}>{"→"}</span>
                          {" 63.1 pts"}
                        </p>
                        <small>{"+17.8 points"}</small>
                      </div>
                      <div className={"pilot-metric"}>
                        <h4>{"Grade-level gap"}</h4>
                        <p>
                          {"−2.05 "}
                          <span aria-label={"to"}>{"→"}</span>
                          {" −0.78"}
                        </p>
                        <small>{"Change of 1.27 grade levels"}</small>
                      </div>
                      <div className={"pilot-metric"}>
                        <h4>{"Completion"}</h4>
                        <p>
                          {"50.6% "}
                          <span aria-label={"to"}>{"→"}</span>
                          {" 88.9%"}
                        </p>
                        <small>{"Mean completion"}</small>
                      </div>
                      <div className={"pilot-metric"}>
                        <h4>{"Scaffolding"}</h4>
                        <p>
                          {"−1.72 "}
                          <span aria-label={"to"}>{"→"}</span>
                          {" −0.58"}
                        </p>
                        <small>{"Grade-level equivalents"}</small>
                      </div>
                    </div>
                    <div className={"pilot-plots"}>
                      {"\n"}
                      <section className={"pilot-box"}>
                        <h4>{"Five learning areas"}</h4>
                        <div
                          className={"pilot-switch"}
                          aria-label={"Chart view"}
                        >
                          <button
                            type={"button"}
                            data-chart={"radar"}
                            aria-pressed={"true"}
                          >
                            {"Radar"}
                          </button>
                          <button
                            type={"button"}
                            data-chart={"bars"}
                            aria-pressed={"false"}
                          >
                            {"Bars"}
                          </button>
                        </div>
                        <div className={"pilot-legend"}>
                          <span>{"Baseline"}</span>
                          <span>{"Week 12"}</span>
                        </div>
                        <div data-plot={"radar"}>
                          <svg
                            className={"pilot-radar"}
                            viewBox={"0 0 350 220"}
                            aria-hidden={"true"}
                          >
                            <polygon
                              points={
                                "175.00,90.50 195.45,105.36 187.64,129.39 162.36,129.39 154.55,105.36"
                              }
                              fill={"none"}
                              stroke={"var(--line)"}
                              strokeWidth={".9"}
                            ></polygon>
                            <polygon
                              points={
                                "175.00,69.00 215.90,98.71 200.27,146.79 149.73,146.79 134.10,98.71"
                              }
                              fill={"none"}
                              stroke={"var(--line)"}
                              strokeWidth={".9"}
                            ></polygon>
                            <polygon
                              points={
                                "175.00,47.50 236.34,92.07 212.91,164.18 137.09,164.18 113.66,92.07"
                              }
                              fill={"none"}
                              stroke={"var(--line)"}
                              strokeWidth={".9"}
                            ></polygon>
                            <polygon
                              points={
                                "175.00,26.00 256.79,85.42 225.55,181.58 124.45,181.58 93.21,85.42"
                              }
                              fill={"none"}
                              stroke={"var(--line)"}
                              strokeWidth={".9"}
                            ></polygon>
                            <path
                              d={"M175 112 L175.00,26.00"}
                              stroke={"var(--line)"}
                            ></path>
                            <path
                              d={"M175 112 L256.79,85.42"}
                              stroke={"var(--line)"}
                            ></path>
                            <path
                              d={"M175 112 L225.55,181.58"}
                              stroke={"var(--line)"}
                            ></path>
                            <path
                              d={"M175 112 L124.45,181.58"}
                              stroke={"var(--line)"}
                            ></path>
                            <path
                              d={"M175 112 L93.21,85.42"}
                              stroke={"var(--line)"}
                            ></path>
                            <polygon
                              points={
                                "175.00,57.82 227.10,95.07 206.95,155.97 143.20,155.76 123.64,95.31"
                              }
                              fill={"var(--violet)"}
                              fillOpacity={".22"}
                              stroke={"var(--violet)"}
                              strokeWidth={"3"}
                            ></polygon>
                            <polygon
                              points={
                                "175.00,75.02 214.34,99.22 199.31,145.47 152.35,143.17 140.24,100.71"
                              }
                              fill={"var(--ink)"}
                              fillOpacity={".22"}
                              stroke={"var(--ink)"}
                              strokeWidth={"3"}
                              strokeDasharray={"5 4"}
                            ></polygon>
                            <text
                              x={"175"}
                              y={"15"}
                              textAnchor={"middle"}
                              fill={"var(--ink)"}
                              fontSize={"11.5"}
                            >
                              {"ELA literacy"}
                            </text>
                            <text
                              x={"266"}
                              y={"80"}
                              textAnchor={"start"}
                              fill={"var(--ink)"}
                              fontSize={"11.5"}
                            >
                              {"Mathematics"}
                            </text>
                            <text
                              x={"232"}
                              y={"206"}
                              textAnchor={"middle"}
                              fill={"var(--ink)"}
                              fontSize={"11.5"}
                            >
                              {"Science"}
                            </text>
                            <text
                              x={"119"}
                              y={"206"}
                              textAnchor={"middle"}
                              fill={"var(--ink)"}
                              fontSize={"11.5"}
                            >
                              {"Social-emotional"}
                            </text>
                            <text
                              x={"84"}
                              y={"80"}
                              textAnchor={"end"}
                              fill={"var(--ink)"}
                              fontSize={"11.5"}
                            >
                              {"Oral expression (illustrative)"}
                            </text>
                          </svg>
                        </div>
                        <div data-plot={"bars"} hidden>
                          <div className={"pilot-bar"}>
                            <span>{"ELA literacy"}</span>
                            <i
                              style={{ width: "43%" }}
                              title={"Baseline 43"}
                            ></i>
                            <b
                              style={{ width: "63%" }}
                              title={"Week 12 63"}
                            ></b>
                          </div>
                          <div className={"pilot-bar"}>
                            <span>{"Mathematics"}</span>
                            <i
                              style={{ width: "48.1%" }}
                              title={"Baseline 48.1"}
                            ></i>
                            <b
                              style={{ width: "63.7%" }}
                              title={"Week 12 63.7"}
                            ></b>
                          </div>
                          <div className={"pilot-bar"}>
                            <span>{"Science"}</span>
                            <i
                              style={{ width: "48.1%" }}
                              title={"Baseline 48.1"}
                            ></i>
                            <b
                              style={{ width: "63.2%" }}
                              title={"Week 12 63.2"}
                            ></b>
                          </div>
                          <div className={"pilot-bar"}>
                            <span>{"Social-emotional"}</span>
                            <i
                              style={{ width: "44.8%" }}
                              title={"Baseline 44.8"}
                            ></i>
                            <b
                              style={{ width: "62.9%" }}
                              title={"Week 12 62.9"}
                            ></b>
                          </div>
                          <div className={"pilot-bar"}>
                            <span>{"Oral expression (illustrative)"}</span>
                            <i
                              style={{ width: "42.5%" }}
                              title={"Baseline 42.5"}
                            ></i>
                            <b
                              style={{ width: "62.8%" }}
                              title={"Week 12 62.8"}
                            ></b>
                          </div>
                        </div>
                        {"\n"}
                        <details>
                          <summary>{"Read the chart values"}</summary>
                          <table>
                            <thead>
                              <tr>
                                <th>{"Domain"}</th>
                                <th>{"Baseline"}</th>
                                <th>{"Week 12"}</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <th scope={"row"}>{"ELA literacy"}</th>
                                <td>{"43"}</td>
                                <td>{"63"}</td>
                              </tr>
                              <tr>
                                <th scope={"row"}>{"Mathematics"}</th>
                                <td>{"48.1"}</td>
                                <td>{"63.7"}</td>
                              </tr>
                              <tr>
                                <th scope={"row"}>{"Science"}</th>
                                <td>{"48.1"}</td>
                                <td>{"63.2"}</td>
                              </tr>
                              <tr>
                                <th scope={"row"}>{"Social-emotional"}</th>
                                <td>{"44.8"}</td>
                                <td>{"62.9"}</td>
                              </tr>
                              <tr>
                                <th scope={"row"}>{"Oral expression (illustrative)"}</th>
                                <td>{"42.5"}</td>
                                <td>{"62.8"}</td>
                              </tr>
                            </tbody>
                          </table>
                        </details>
                        <small>{"Mastery in points on a 0–100 scale."}</small>
                      </section>
                      {"\n"}
                      <section className={"pilot-box"}>
                        <h4>{"12-week milestones"}</h4>
                        <table>
                          <thead>
                            <tr>
                              <th>{"Week"}</th>
                              <th>{"Mastery"}</th>
                              <th>{"Scaffolding¹"}</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <th scope={"row"}>{"Week 1"}</th>
                              <td>{"45.3 pts"}</td>
                              <td>{"−1.72"}</td>
                            </tr>
                            <tr>
                              <th scope={"row"}>{"Week 4"}</th>
                              <td>{"49.2 pts"}</td>
                              <td>{"−1.48"}</td>
                            </tr>
                            <tr>
                              <th scope={"row"}>{"Week 8"}</th>
                              <td>{"56.6 pts"}</td>
                              <td>{"−0.98"}</td>
                            </tr>
                            <tr>
                              <th scope={"row"}>{"Week 12"}</th>
                              <td>{"63.1 pts"}</td>
                              <td>{"−0.58"}</td>
                            </tr>
                          </tbody>
                        </table>
                        <p className={"pilot-note"}>
                          {
                            "¹ The source expresses scaffolding relative to grade level in grade-level equivalents. A value closer to zero indicates support nearer grade level."
                          }
                        </p>
                      </section>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </section>
        <section className={"section bgsage"} id={"parent-voices"}>
          <div className={"wrap"}>
            <h2>{"Parents on learning at home"}</h2>
            <p className={"lead"}>
              {
                "These six parents describe their own experiences. These historical accounts describe the pilot. See the current tutor catalog for the practice available today."
              }
            </p>
            <div className={"storygrid pilot-voices"}>
              <figure className={"quote"}>
                <p className={"ey"}>{"Homework routines"}</p>
                <blockquote>
                  {
                    "“When visual clutter stayed muted and transitions followed the same predictable sequence, homework stopped triggering evening overwhelm. Once comfort settled in, the Virtual Brain gradually stepped up task complexity without throwing off my child's sensory rhythm.”"
                  }
                </blockquote>
                <figcaption>{"Parent in the Aivo pilot"}</figcaption>
              </figure>
              <figure className={"quote"}>
                <p className={"ey"}>{"Reading support"}</p>
                <blockquote>
                  {
                    "“Paired audio narration and syllable chunking gave my child a way to unpack dense passages without waiting for an adult to read every line aloud. Within two months, structured audio hints tapered down as decoding stamina caught up.”"
                  }
                </blockquote>
                <figcaption>{"Parent in the Aivo pilot"}</figcaption>
              </figure>
              <figure className={"quote"}>
                <p className={"ey"}>{"Getting started"}</p>
                <blockquote>
                  {
                    "“Breaking assignments into focused six-minute sprints removed the wall of dread that used to stall a fifteen-minute text lesson right at the start. Now checklists get cleared in one sitting while scaffolding fades in the background.”"
                  }
                </blockquote>
                <figcaption>{"Parent in the Aivo pilot"}</figcaption>
              </figure>
              <figure className={"quote"}>
                <p className={"ey"}>{"Visual math"}</p>
                <blockquote>
                  {
                    "“Interactive number-line visuals and short expressive prompts helped turn abstract word problems into concrete steps my child could talk through. Fewer adult rescues are needed because the pacing waits for real comprehension before advancing.”"
                  }
                </blockquote>
                <figcaption>{"Parent in the Aivo pilot"}</figcaption>
              </figure>
              <figure className={"quote"}>
                <p className={"ey"}>{"Bilingual learning"}</p>
                <blockquote>
                  {
                    "“Having first-language academic bridges right beside English science and ELA terms stopped vocabulary barriers from hiding what my child already knew. Over the term those translation supports gently stepped back as independent reading fluency grew.”"
                  }
                </blockquote>
                <figcaption>{"Parent in the Aivo pilot"}</figcaption>
              </figure>
              <figure className={"quote"}>
                <p className={"ey"}>{"Parent check-ins"}</p>
                <blockquote>
                  {
                    "“That Week 5 mobile check-in took under a minute between evening errands—just one tap to confirm a shorter visual warm-up instead of a long lecture. Seeing completion rebound right afterward made support feel sustainable at home.”"
                  }
                </blockquote>
                <figcaption>{"Parent in the Aivo pilot"}</figcaption>
              </figure>
            </div>
          </div>
        </section>
        <section className={"section bgwhite"} id={"reporting-charts"}>
          <div className={"wrap"}>
            <h2>{"How Aivo shows progress"}</h2>
            <p className={"lead"}>
              {
                "These reporting illustrations use modeled digital-twin data calibrated to pilot summaries. They demonstrate how progress can be displayed across 12 weeks."
              }
            </p>
            <div className={"proofgrid"}>
              <figure className={"chart"}>
                <h3>{"Work with and without help"}</h3>
                <img
                  src={"/family-editorial/Illustrative_weekly_reporting.svg"}
                  alt={
                    "Modeled example. Independent mastery runs from 45.3 to 63.1 points. Assisted accuracy runs from 76.2% to 81.9%."
                  }
                />
                <figcaption>
                  {
                    "Modeled example. Independent mastery runs from 45.3 to 63.1 points. Assisted accuracy runs from 76.2% to 81.9%."
                  }
                </figcaption>
                <details>
                  <summary>{"Read the chart values"}</summary>
                  <table className={"compare "}>
                    <thead>
                      <tr>
                        <th scope={"col"}>{"Week"}</th>
                        <th scope={"col"}>{"Mastery points"}</th>
                        <th scope={"col"}>{"Assisted accuracy (%)"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope={"row"}>{"1"}</th>
                        <td>{"45.3"}</td>
                        <td>{"76.2"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"2"}</th>
                        <td>{"46.1"}</td>
                        <td>{"78.4"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"3"}</th>
                        <td>{"47.5"}</td>
                        <td>{"79.1"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"4"}</th>
                        <td>{"49.2"}</td>
                        <td>{"75.8"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"5"}</th>
                        <td>{"51.4"}</td>
                        <td>{"81.0"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"6"}</th>
                        <td>{"53.8"}</td>
                        <td>{"79.5"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"7"}</th>
                        <td>{"56.0"}</td>
                        <td>{"81.8"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"8"}</th>
                        <td>{"56.6"}</td>
                        <td>{"74.9"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"9"}</th>
                        <td>{"58.7"}</td>
                        <td>{"80.2"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"10"}</th>
                        <td>{"60.9"}</td>
                        <td>{"81.5"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"11"}</th>
                        <td>{"61.5"}</td>
                        <td>{"76.1"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"12"}</th>
                        <td>{"63.1"}</td>
                        <td>{"81.9"}</td>
                      </tr>
                    </tbody>
                  </table>
                </details>
              </figure>
              <figure className={"chart"}>
                <h3>{"Start and end by learning area"}</h3>
                <img
                  src={"/family-editorial/Illustrative_domain_comparison.svg"}
                  alt={
                    "Modeled example. Paired scores illustrate the reporting format in five learning areas."
                  }
                />
                <figcaption>
                  {
                    "Modeled example. Paired scores illustrate the reporting format in five learning areas."
                  }
                </figcaption>
                <details>
                  <summary>{"Read the chart values"}</summary>
                  <table className={"compare "}>
                    <thead>
                      <tr>
                        <th scope={"col"}>{"Domain"}</th>
                        <th scope={"col"}>{"Week 1 points"}</th>
                        <th scope={"col"}>{"Week 12 points"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope={"row"}>{"ELA"}</th>
                        <td>{"43.0"}</td>
                        <td>{"63.0"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"Math"}</th>
                        <td>{"48.1"}</td>
                        <td>{"63.7"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"Science"}</th>
                        <td>{"48.1"}</td>
                        <td>{"63.2"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"SEL"}</th>
                        <td>{"44.8"}</td>
                        <td>{"62.9"}</td>
                      </tr>
                      <tr>
                        <th scope={"row"}>{"Oral expression (illustrative)"}</th>
                        <td>{"42.5"}</td>
                        <td>{"62.8"}</td>
                      </tr>
                    </tbody>
                  </table>
                </details>
              </figure>
            </div>
          </div>
        </section>
        <section className={"bandend"}>
          <div className={"wrap"}>
            <h2>{"Explore the support behind the stories."}</h2>
            <ApprovedLink className={"btn inverse"} href={"how-it-works.html"}>
              {"See how Aivo works"}
            </ApprovedLink>
          </div>
        </section>
      </main>
      <footer className={"sitefoot"}>
        <div className={"wrap wide"}>
          <div className={"footrow"}>
            <ApprovedLink
              className={"mark"}
              aria-label={"Aivo Learning homepage"}
              href={"index.html"}
            >
              <img
                src={"/family-editorial/logo.png"}
                width={"96"}
                height={"39"}
                alt={"Aivo Learning"}
              />
            </ApprovedLink>
            <nav className={"footlinks"} aria-label={"Footer"}>
              <ApprovedLink href={"how-it-works.html"}>
                {"How Aivo works"}
              </ApprovedLink>
              <ApprovedLink href={"family-stories.html"} aria-current={"page"}>
                {"Family experiences"}
              </ApprovedLink>
              <ApprovedLink href={"pricing.html"}>{"Pricing"}</ApprovedLink>
              <ApprovedLink href={"educators.html"}>
                {"For educators"}
              </ApprovedLink>
              <ApprovedLink href={"https://app.aivolearning.com/signin"}>
                {"Log in"}
              </ApprovedLink>
              <ApprovedLink href={"https://aivolearning.com/trust"}>
                {"Trust center"}
              </ApprovedLink>
            </nav>
          </div>
          {footerAppLinks}
        </div>
      </footer>
    </>
  );
}
