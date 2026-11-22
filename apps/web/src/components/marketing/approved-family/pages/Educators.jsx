// Generated from the approved page by scripts/convert.mjs.
import React from "react";
import { ApprovedLink } from "../ApprovedLink";
export default function Educators({ languagePicker, mobileAppLinks, footerAppLinks }) {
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
            <details className={"navgroup current-group"}>
              <summary>{"Schools & districts"}</summary>
              <div className={"navdrop"}>
                <ApprovedLink href={"educators.html"} aria-current={"page"}>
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
            <p className={"ey"}>{"For educators and school teams"}</p>
            <h1>
              {"See how a learner "}
              <em className={"accent"}>{"approaches the work."}</em>
            </h1>
            <p className={"lead"}>
              {
                "Bring classroom context to the conversation. Use a learner’s practice and the support they needed to discuss a useful next step with the family."
              }
            </p>
            <div className={"act"}>
              <ApprovedLink
                className={"btn "}
                href={"https://aivolearning.com/institutions/discovery"}
              >
                {"Discuss a school pilot"}
              </ApprovedLink>
              <ApprovedLink
                className={"under"}
                href={"how-it-works.html#report"}
              >
                {"See a sample report"}
              </ApprovedLink>
            </div>
          </div>
          <div className={"heroart"}>
            <picture>
              <source
                type={"image/webp"}
                srcSet={
                  "/family-editorial/high-school-640.webp 640w, /family-editorial/high-school-1000.webp 1000w, /family-editorial/high-school-1440.webp 1440w"
                }
                sizes={"(max-width:760px) 92vw, 48vw"}
              />
              <img
                className={"hero-photo"}
                src={"/family-editorial/high-school-1000.webp"}
                width={"1000"}
                height={"667"}
                alt={"A high-school student studying a wooden bridge model."}
                fetchPriority={"high"}
                loading={"eager"}
                decoding={"async"}
              />
            </picture>
          </div>
        </section>
        <section className={"section bgsage"}>
          <div className={"wrap"}>
            <div className={"dual"}>
              <div className={"rolecopy"}>
                <h2>{"Join a family’s support team."}</h2>
                <p>
                  {
                    "A parent on the proposed Premium plan can invite a teacher to support their child. The invitation is optional. Access follows the learner and the teacher’s permissions."
                  }
                </p>
                <ApprovedLink className={"under"} href={"pricing.html#seats"}>
                  {"See family-invited roles"}
                </ApprovedLink>
              </div>
              <div>
                <div className={"report"}>
                  <p className={"example"}>
                    {"Illustrative classroom conversation"}
                  </p>
                  <h3>{"What helped on this task?"}</h3>
                  <p>
                    {
                      "A learner tests a bridge made from craft sticks, then explains which part they would strengthen. A teacher can ask what the learner tried independently and which prompt moved the work forward."
                    }
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className={"section bgwhite"}>
          <div className={"wrap"}>
            <div className={"sectionhead"}>
              <h2>{"Bring Aivo to your school."}</h2>
              <p className={"lead"}>
                {
                  "Start a pilot conversation about the learners you serve, the activities you want to support, and how your school will judge progress."
                }
              </p>
              <div className={"act"}>
                <ApprovedLink
                  className={"btn "}
                  href={"https://aivolearning.com/institutions/discovery"}
                >
                  {"Request a discovery call"}
                </ApprovedLink>
                <ApprovedLink
                  className={"under"}
                  href={"https://aivolearning.com/institutions"}
                >
                  {"Explore institutional options"}
                </ApprovedLink>
              </div>
            </div>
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
              <ApprovedLink href={"educators.html"} aria-current={"page"}>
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
