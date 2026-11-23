// Generated from the approved page by scripts/convert.mjs.
import React from "react";
import { ApprovedLink } from "../ApprovedLink";
export default function Pricing({ pricingContent, languagePicker, mobileAppLinks, footerAppLinks }) {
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
            <ApprovedLink href={"pricing.html"} aria-current={"page"}>
              {"Pricing"}
            </ApprovedLink>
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
          <p className={"ey"}>{"Family pricing"}</p>
          <h1>
            {"Choose the support "}
            <em className={"accent"}>{"your child needs."}</em>
          </h1>
          <p className={"lead"}>
            {
              "Start with Aivo Free to assess your child and try weekly learning. Compare all three plans to see who can join, how much learning time is included, and which plans offer homework and IEP support."
            }
          </p>
        </header>
        {pricingContent !== undefined ? pricingContent : <>
        <section className={"section tight bgwhite"}>
          <div className={"wrap"}>
            <div className={"plans family-plans"}>
              <article className={"plan"}>
                <h2>{"Aivo Free"}</h2>
                <p>
                  {
                    "For families who want to find their child’s starting point and try learning at home."
                  }
                </p>
                <p className={"price"}>{"$0"}</p>
                <p>{"per learner per month · USD"}</p>
                <ul>
                  <li>{"2 parent accounts for one learner"}</li>
                  <li>
                    {
                      "Discovery assessment, then 60 minutes of regular learning each week"
                    }
                  </li>
                  <li>{"Homework Helper is unavailable"}</li>
                  <li>{"No IEP viewing, reports, or recommendations"}</li>
                </ul>
                <ApprovedLink
                  className={"btn sm"}
                  href={"https://app.aivolearning.com/signup"}
                >
                  {"Start Aivo Free"}
                </ApprovedLink>
              </article>
              <article className={"plan"}>
                <h2>{"Aivo Pro"}</h2>
                <p>
                  {
                    "For families who want occasional homework help and a monthly progress review."
                  }
                </p>
                <p className={"price"}>{"$119"}</p>
                <p>{"per learner per month · USD"}</p>
                <ul>
                  <li>{"2 parents and 1 caregiver"}</li>
                  <li>{"2 hours of Homework Helper each month"}</li>
                  <li>
                    {
                      "1 parent IEP progress report with recommendations each month"
                    }
                  </li>
                </ul>
                <ApprovedLink
                  className={"btn sm"}
                  href={"https://app.aivolearning.com/signup?plan=pro&intent=trial"}
                >
                  {"Try Pro free for 30 days"}
                </ApprovedLink>
              </article>
              <article className={"plan premium"}>
                <h2>{"Aivo Premium"}</h2>
                <p>
                  {
                    "For families who want weekly recommendations and a larger support team."
                  }
                </p>
                <p className={"price"}>{"$149.99"}</p>
                <p>{"per learner per month · USD"}</p>
                <ul>
                  <li>
                    {
                      "2 parents, up to 3 caregivers, 1 therapist and 1 optional teacher"
                    }
                  </li>
                  <li>{"Unlimited Homework Helper"}</li>
                  <li>
                    {"Weekly parent IEP progress report with recommendations"}
                  </li>
                  <li>
                    {"Unlimited access to released family learning features"}
                  </li>
                </ul>
                <ApprovedLink
                  className={"btn sm"}
                  href={"https://app.aivolearning.com/signup?plan=premium&intent=trial"}
                >
                  {"Try Premium free for 30 days"}
                </ApprovedLink>
              </article>
            </div>
            <p className={"fine"}>
              {
                "Eligible households may start one non-renewing 30-day trial of Pro or Premium for one learner with no card required. After 30 days the learner returns to Free unless you choose a separate paid subscription."
              }
            </p>
          </div>
        </section>
        <section className={"section bglav"} id={"seats"}>
          <div className={"wrap"}>
            <h2>{"Compare family plans"}</h2>
            <p className={"lead"}>
              {
                "Premium costs $30.99 more per month than Pro and includes unlimited Homework Helper, weekly IEP reports, and more care-team seats."
              }
            </p>
            <div
              className={"family-comparison"}
              role={"region"}
              aria-label={"Family plan comparison"}
              tabIndex={"0"}
            >
              <table className={"compare "}>
                <thead>
                  <tr>
                    <th scope={"col"}>{"Included per learner"}</th>
                    <th scope={"col"}>{"Aivo Free"}</th>
                    <th scope={"col"}>{"Aivo Pro"}</th>
                    <th scope={"col"}>{"Aivo Premium"}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope={"row"}>{"Price per learner"}</th>
                    <td>{"$0"}</td>
                    <td>{"$119/month"}</td>
                    <td>{"$149.99/month"}</td>
                  </tr>
                  <tr>
                    <th scope={"row"}>{"Parent accounts"}</th>
                    <td>{"2"}</td>
                    <td>{"2"}</td>
                    <td>{"2"}</td>
                  </tr>
                  <tr>
                    <th scope={"row"}>{"Discovery assessment"}</th>
                    <td>{"Included"}</td>
                    <td>{"Included"}</td>
                    <td>{"Included"}</td>
                  </tr>
                  <tr>
                    <th scope={"row"}>{"Regular learning"}</th>
                    <td>{"60 minutes each week after Discovery"}</td>
                    <td>
                      {
                        "Core reading, writing and math plus two additional subjects"
                      }
                    </td>
                    <td>
                      {
                        "Unlimited access to released family learning features and available subjects"
                      }
                    </td>
                  </tr>
                  <tr>
                    <th scope={"row"}>{"Additional caregivers"}</th>
                    <td>{"None"}</td>
                    <td>{"1"}</td>
                    <td>{"Up to 3"}</td>
                  </tr>
                  <tr>
                    <th scope={"row"}>{"Professional invitations"}</th>
                    <td>{"None"}</td>
                    <td>{"None"}</td>
                    <td>{"1 therapist and 1 optional teacher"}</td>
                  </tr>
                  <tr>
                    <th scope={"row"}>{"Homework Helper"}</th>
                    <td>{"Unavailable"}</td>
                    <td>{"2 hours per month"}</td>
                    <td>{"Unlimited"}</td>
                  </tr>
                  <tr>
                    <th scope={"row"}>{"Parent IEP access"}</th>
                    <td>{"No viewing, reports, or recommendations"}</td>
                    <td>{"Monthly progress report with recommendations"}</td>
                    <td>{"Weekly progress report with recommendations"}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className={"fine"}>
              {
                "A professional invitation gives someone on your child’s team access to collaborate. Any fees charged by the professional are separate."
              }
            </p>
          </div>
        </section>
        <section className={"section bgwhite"} id={"value"}>
          <div className={"wrap"}>
            <h2>{"Compare ways to support your child."}</h2>
            <p className={"lead"}>
              {
                "Some families need a person to teach a difficult topic. Others want daily practice or regular reporting. Compare what each monthly budget buys."
              }
            </p>
            <table className={"compare "}>
              <thead>
                <tr>
                  <th scope={"col"}>{"Monthly option"}</th>
                  <th scope={"col"}>{"U.S. cost example"}</th>
                  <th scope={"col"}>{"What the family gets"}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope={"row"}>{"Aivo Free"}</th>
                  <td>{"$0"}</td>
                  <td>
                    {
                      "Two parents can assess one child with Discovery. The child gets 60 minutes of regular learning each week."
                    }
                  </td>
                </tr>
                <tr>
                  <th scope={"row"}>{"Khan Academy"}</th>
                  <td>{"$0"}</td>
                  <td>{"Self-directed lessons and practice."}</td>
                </tr>
                <tr>
                  <th scope={"row"}>{"Khanmigo Parent"}</th>
                  <td>{"$4"}</td>
                  <td>
                    {
                      "AI learning support for an eligible parent account and up to ten children under 18."
                    }
                  </td>
                </tr>
                <tr>
                  <th scope={"row"}>{"Two hours of Wyzant tutoring"}</th>
                  <td>{"$76.30–$130.80"}</td>
                  <td>{"Two scheduled hours with a human tutor."}</td>
                </tr>
                <tr>
                  <th scope={"row"}>{"Four hours of Wyzant tutoring"}</th>
                  <td>{"$152.60–$261.60"}</td>
                  <td>{"Four scheduled hours with a human tutor."}</td>
                </tr>
                <tr>
                  <th scope={"row"}>{"Aivo Pro"}</th>
                  <td>{"$119"}</td>
                  <td>
                    {
                      "Two hours of AI homework help alongside regular instruction, monthly IEP reporting and three adult accounts."
                    }
                  </td>
                </tr>
                <tr>
                  <th scope={"row"}>{"Aivo Premium"}</th>
                  <td>{"$149.99"}</td>
                  <td>
                    {
                      "Unlimited AI homework help, weekly IEP reporting and a larger invited support team."
                    }
                  </td>
                </tr>
              </tbody>
            </table>
            <p className={"fine"}>
              {
                "Prices reviewed November 21, 2026. Tutoring estimates use hours × $35–$60 per hour × 1.09 for the student service fee, before applicable taxes. An hour with a human tutor and an hour using AI support provide different services."
              }
            </p>
            <p className={"fine sources"}>
              <ApprovedLink href={"https://www.khanacademy.org/"}>
                {"Khan Academy"}
              </ApprovedLink>
              {" · "}
              <ApprovedLink href={"https://khanmigo.ai/"}>
                {"Khanmigo"}
              </ApprovedLink>
              {" · "}
              <ApprovedLink href={"https://www.wyzant.com/tutors/online"}>
                {"Wyzant rates"}
              </ApprovedLink>
              {" · "}
              <ApprovedLink
                href={
                  "https://support.wyzant.com/students-parents/student-billing/what-is-the-service-fee/"
                }
              >
                {"Wyzant fee"}
              </ApprovedLink>
            </p>
          </div>
        </section>
        <section className={"section bgsage"}>
          <div className={"wrap"}>
            <h2>{"Questions families ask"}</h2>
            <details>
              <summary>{"Does my child need a teacher to join?"}</summary>
              <p>
                {
                  "No. A Premium family can invite one teacher when a teacher is available."
                }
              </p>
            </details>
            <details>
              <summary>
                {"What does the Homework Helper allowance cover?"}
              </summary>
              <p>
                {
                  "It applies to Homework Helper use. Regular learning activities are separate from the two-hour Pro allowance."
                }
              </p>
            </details>
            <details>
              <summary>{"What is in the IEP progress report?"}</summary>
              <p>
                {
                  "The parent report brings together practice observations and recommendations to discuss with your child’s team. Pro provides one each month. Premium provides one each week."
                }
              </p>
            </details>
            <details>
              <summary>
                {
                  "What happens after my child uses the 60 minutes on Aivo Free?"
                }
              </summary>
              <p>
                {
                  "Your child’s regular learning time renews each week. The Discovery assessment comes before that allowance. The two parent accounts share access to the same learner. Homework Helper and IEP access are available on paid plans."
                }
              </p>
            </details>
          </div>
        </section>
        </>}
        <section className={"bandend"}>
          <div className={"wrap"}>
            <h2>{"Start with your child’s learning profile."}</h2>
            <ApprovedLink
              className={"btn inverse"}
              href={"https://app.aivolearning.com/signup"}
            >
              {"Start my child’s free assessment"}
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
              <ApprovedLink href={"family-stories.html"}>
                {"Family experiences"}
              </ApprovedLink>
              <ApprovedLink href={"pricing.html"} aria-current={"page"}>
                {"Pricing"}
              </ApprovedLink>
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
