// Generated from the approved page by scripts/convert.mjs.
import React from "react";
import { ApprovedLink } from "../ApprovedLink";
export default function Home({ languagePicker, mobileAppLinks, footerAppLinks, homepageAppDownload }) {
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
            <ApprovedLink href={"family-stories.html"}>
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
        <section className={"wrap wide hero"}>
          <div>
            <p className={"ey"}>
              {"Adaptive learning for neurodiverse Pre-K–12 learners"}
            </p>
            <h1>
              {"Learning that starts "}
              <em className={"accent"}>{"with your child."}</em>
            </h1>
            <p className={"lead"}>
              {
                "Give your child a place to try, ask for help and practice at their own pace. See what they can do and where to go next."
              }
            </p>
            <div className={"act"}>
              <ApprovedLink
                className={"btn "}
                href={"https://app.aivolearning.com/signup"}
              >
                {"Start my child’s free assessment"}
              </ApprovedLink>
              <ApprovedLink className={"under"} href={"how-it-works.html"}>
                {"See how it works"}
              </ApprovedLink>
            </div>
            <small>
              {
                "Aivo Free includes the assessment and 60 minutes of learning each week. No credit card."
              }
            </small>
          </div>
          <div className={"heroart"}>
            <picture>
              <source
                type={"image/webp"}
                srcSet={
                  "/family-editorial/elementary-640.webp 640w, /family-editorial/elementary-1000.webp 1000w, /family-editorial/elementary-1440.webp 1440w"
                }
                sizes={"(max-width:760px) 92vw, 48vw"}
              />
              <img
                className={"hero-photo"}
                src={"/family-editorial/elementary-1000.webp"}
                width={"1000"}
                height={"667"}
                alt={
                  "An elementary student writing in a notebook beside a tablet."
                }
                fetchPriority={"high"}
                loading={"eager"}
                decoding={"async"}
              />
            </picture>
          </div>
        </section>
        <div className={"audband"}>
          <nav className={"wrap wide audrow"} aria-label={"Find your path"}>
            <ApprovedLink href={"how-it-works.html#discovery"}>
              <strong>{"For families"}</strong>
              <small>{"Find your child’s starting point"}</small>
            </ApprovedLink>
            <ApprovedLink href={"how-it-works.html#lesson"}>
              <strong>{"For learners"}</strong>
              <small>{"Try a guided homework example"}</small>
            </ApprovedLink>
            <ApprovedLink href={"educators.html"}>
              <strong>{"For educators"}</strong>
              <small>{"See how school and home connect"}</small>
            </ApprovedLink>
          </nav>
        </div>
        <section className={"section bgwhite"} id={"stages"}>
          <div className={"wrap"}>
            <div className={"sectionhead"}>
              <h2>
                {"How learning can look at "}
                <em className={"accent"}>{"each stage."}</em>
              </h2>
              <p className={"lead"}>
                {
                  "Pick a grade band to explore one way a learner can approach a task."
                }
              </p>
            </div>
            <div
              className={"stage-picker"}
              role={"tablist"}
              aria-label={"Learning stage"}
            >
              <button
                role={"tab"}
                id={"choice-preschool"}
                aria-controls={"panel-preschool"}
                aria-selected={"true"}
                tabIndex={"0"}
              >
                {"Pre-K"}
              </button>
              <button
                role={"tab"}
                id={"choice-early-primary"}
                aria-controls={"panel-early-primary"}
                aria-selected={"false"}
                tabIndex={"-1"}
              >
                {"K–2"}
              </button>
              <button
                role={"tab"}
                id={"choice-elementary"}
                aria-controls={"panel-elementary"}
                aria-selected={"false"}
                tabIndex={"-1"}
              >
                {"Grades 3–5"}
              </button>
              <button
                role={"tab"}
                id={"choice-middle"}
                aria-controls={"panel-middle"}
                aria-selected={"false"}
                tabIndex={"-1"}
              >
                {"Grades 6–8"}
              </button>
              <button
                role={"tab"}
                id={"choice-high-school"}
                aria-controls={"panel-high-school"}
                aria-selected={"false"}
                tabIndex={"-1"}
              >
                {"Grades 9–12"}
              </button>
            </div>
            <div
              className={"stage-panel"}
              role={"tabpanel"}
              id={"panel-preschool"}
              aria-labelledby={"choice-preschool"}
              tabIndex={"0"}
            >
              <picture>
                <source
                  type={"image/webp"}
                  srcSet={
                    "/family-editorial/preschool-640.webp 640w, /family-editorial/preschool-1000.webp 1000w, /family-editorial/preschool-1440.webp 1440w"
                  }
                  sizes={"(max-width:760px) 92vw, 48vw"}
                />
                <img
                  className={"photoblock"}
                  src={"/family-editorial/preschool-1000.webp"}
                  width={"1000"}
                  height={"667"}
                  alt={
                    "A preschooler sorting large wooden shapes at a low table."
                  }
                  loading={"lazy"}
                  decoding={"async"}
                />
              </picture>
              <div>
                <h3>{"Start with a shape they can hold."}</h3>
                <p>
                  {
                    "A child sorts a large circle and a square. An adult can record what the child chose and how much support they used."
                  }
                </p>
                <p className={"fine"}>{"Illustrative learning activity"}</p>
                <ApprovedLink className={"under"} href={"how-it-works.html"}>
                  {"Explore the learning journey"}
                </ApprovedLink>
              </div>
            </div>
            <div
              className={"stage-panel"}
              role={"tabpanel"}
              id={"panel-early-primary"}
              aria-labelledby={"choice-early-primary"}
              tabIndex={"0"}
              hidden
            >
              <picture>
                <source
                  type={"image/webp"}
                  srcSet={
                    "/family-editorial/early-primary-640.webp 640w, /family-editorial/early-primary-1000.webp 1000w, /family-editorial/early-primary-1440.webp 1440w"
                  }
                  sizes={"(max-width:760px) 92vw, 48vw"}
                />
                <img
                  className={"photoblock"}
                  src={"/family-editorial/early-primary-1000.webp"}
                  width={"1000"}
                  height={"667"}
                  alt={
                    "A young reader with blue glasses exploring an illustrated book."
                  }
                  loading={"lazy"}
                  decoding={"async"}
                />
              </picture>
              <div>
                <h3>{"Give a new reader room to explore."}</h3>
                <p>
                  {
                    "A child points to a picture, names what they see and tries a sound. Their interests and responses can guide the next reading activity."
                  }
                </p>
                <p className={"fine"}>{"Illustrative learning activity"}</p>
                <ApprovedLink className={"under"} href={"how-it-works.html"}>
                  {"Explore the learning journey"}
                </ApprovedLink>
              </div>
            </div>
            <div
              className={"stage-panel"}
              role={"tabpanel"}
              id={"panel-elementary"}
              aria-labelledby={"choice-elementary"}
              tabIndex={"0"}
              hidden
            >
              <picture>
                <source
                  type={"image/webp"}
                  srcSet={
                    "/family-editorial/elementary-640.webp 640w, /family-editorial/elementary-1000.webp 1000w, /family-editorial/elementary-1440.webp 1440w"
                  }
                  sizes={"(max-width:760px) 92vw, 48vw"}
                />
                <img
                  className={"photoblock"}
                  src={"/family-editorial/elementary-1000.webp"}
                  width={"1000"}
                  height={"667"}
                  alt={
                    "An elementary student writing in a notebook beside a tablet."
                  }
                  loading={"lazy"}
                  decoding={"async"}
                />
              </picture>
              <div>
                <h3>{"Find the next step in tonight’s assignment."}</h3>
                <p>
                  {
                    "A child can try one part of a problem, ask for a visual hint and try again. The family can see where support was useful."
                  }
                </p>
                <p className={"fine"}>{"Illustrative learning activity"}</p>
                <ApprovedLink className={"under"} href={"how-it-works.html"}>
                  {"Explore the learning journey"}
                </ApprovedLink>
              </div>
            </div>
            <div
              className={"stage-panel"}
              role={"tabpanel"}
              id={"panel-middle"}
              aria-labelledby={"choice-middle"}
              tabIndex={"0"}
              hidden
            >
              <picture>
                <source
                  type={"image/webp"}
                  srcSet={
                    "/family-editorial/middle-640.webp 640w, /family-editorial/middle-1000.webp 1000w, /family-editorial/middle-1440.webp 1440w"
                  }
                  sizes={"(max-width:760px) 92vw, 48vw"}
                />
                <img
                  className={"photoblock"}
                  src={"/family-editorial/middle-1000.webp"}
                  width={"1000"}
                  height={"667"}
                  alt={
                    "A middle-school student comparing colored tiles on a desk."
                  }
                  loading={"lazy"}
                  decoding={"async"}
                />
              </picture>
              <div>
                <h3>{"Which fraction gives you more pizza?"}</h3>
                <p>
                  {
                    "Move from hands-on fraction tiles to two pizzas of the same size. Would you rather have three quarters of one or two thirds of the other?"
                  }
                </p>
                <p className={"fine"}>{"Illustrative learning activity"}</p>
                <div className={"mini-fractions"}>
                  <figure>
                    <img
                      src={"/family-editorial/fractions/compare-quarters.svg"}
                      width={"80"}
                      height={"80"}
                      alt={"Three of four equal slices"}
                    />
                    <figcaption>{"3/4"}</figcaption>
                  </figure>
                  <figure>
                    <img
                      src={"/family-editorial/fractions/compare-thirds.svg"}
                      width={"80"}
                      height={"80"}
                      alt={"Two of three equal slices"}
                    />
                    <figcaption>{"2/3"}</figcaption>
                  </figure>
                </div>
                <ApprovedLink
                  className={"under"}
                  href={"how-it-works.html#compare-fractions"}
                >
                  {"Try the pizza comparison"}
                </ApprovedLink>
              </div>
            </div>
            <div
              className={"stage-panel"}
              role={"tabpanel"}
              id={"panel-high-school"}
              aria-labelledby={"choice-high-school"}
              tabIndex={"0"}
              hidden
            >
              <picture>
                <source
                  type={"image/webp"}
                  srcSet={
                    "/family-editorial/high-school-640.webp 640w, /family-editorial/high-school-1000.webp 1000w, /family-editorial/high-school-1440.webp 1440w"
                  }
                  sizes={"(max-width:760px) 92vw, 48vw"}
                />
                <img
                  className={"photoblock"}
                  src={"/family-editorial/high-school-1000.webp"}
                  width={"1000"}
                  height={"667"}
                  alt={"A high-school student studying a wooden bridge model."}
                  loading={"lazy"}
                  decoding={"async"}
                />
              </picture>
              <div>
                <h3>{"Make room for an independent explanation."}</h3>
                <p>
                  {
                    "A teen tests a bridge design, revises an idea and explains the change. A useful next task builds on what the learner can demonstrate."
                  }
                </p>
                <p className={"fine"}>{"Illustrative learning activity"}</p>
                <ApprovedLink className={"under"} href={"how-it-works.html"}>
                  {"Explore the learning journey"}
                </ApprovedLink>
              </div>
            </div>
          </div>
        </section>
        <section className={"section bgsage"}>
          <div className={"wrap"}>
            <div className={"dual"}>
              <div className={"rolecopy"}>
                <p className={"ey"}>{"The parent view · Pro and Premium"}</p>
                <h2>{"Understand the work behind the answer."}</h2>
                <p>
                  {
                    "A finished worksheet tells only part of the story. See what your child tried independently, where a prompt helped, and what to discuss with their team."
                  }
                </p>
                <ApprovedLink
                  className={"under"}
                  href={"how-it-works.html#report"}
                >
                  {"See a sample parent report"}
                </ApprovedLink>
              </div>
              <div>
                <div className={"report"}>
                  <p className={"example"}>{"Illustrative parent report"}</p>
                  <h3>{"Comparing fractions"}</h3>
                  <div className={"keyrow"}>
                    <strong>{"1 item"}</strong>
                    <span>{"Completed independently"}</span>
                  </div>
                  <div className={"keyrow"}>
                    <strong>{"2 items"}</strong>
                    <span>{"Completed with a visual hint"}</span>
                  </div>
                  <div className={"keyrow"}>
                    <strong>{"Next step"}</strong>
                    <span>
                      {"Compare a fresh pair before offering a pizza diagram."}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className={"section bgwhite"}>
          <div className={"wrap"}>
            <div className={"dual"}>
              <div className={"rolecopy"}>
                <h2>
                  {"In a parent’s "}
                  <em className={"accent"}>{"own words."}</em>
                </h2>
                <ApprovedLink className={"under"} href={"family-stories.html"}>
                  {"Read the pilot parent stories"}
                </ApprovedLink>
              </div>
              <div>
                <figure className={"homequote"}>
                  <blockquote>
                    {
                      "“Paired audio narration and syllable chunking gave my child a way to unpack dense passages without waiting for an adult to read every line aloud.”"
                    }
                  </blockquote>
                  <figcaption>
                    {"Parent in the Aivo pilot · Reading support"}
                  </figcaption>
                </figure>
              </div>
            </div>
          </div>
        </section>
        <section className={"bandend"}>
          <div className={"wrap"}>
            <h2>{"Find the right support for your family."}</h2>
            <ApprovedLink className={"btn inverse"} href={"pricing.html"}>
              {"Compare family plans"}
            </ApprovedLink>
            {homepageAppDownload}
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
              <ApprovedLink href={"family-stories.html"}>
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
          <p className={"disclose"}>
            {
              "Design preview. Student photography is AI-generated for illustration. Pilot testimonials are accounts from participating parents."
            }
          </p>
        </div>
      </footer>
    </>
  );
}
