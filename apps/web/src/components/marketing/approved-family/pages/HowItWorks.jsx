// Generated from the approved page by scripts/convert.mjs.
import React from "react";
import { ApprovedLink } from "../ApprovedLink";
export default function HowItWorks({ languagePicker, mobileAppLinks, footerAppLinks }) {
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
            <ApprovedLink href={"how-it-works.html"} aria-current={"page"}>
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
        <header className={"wrap pagetop"}>
          <p className={"ey"}>{"How Aivo works"}</p>
          <h1>
            {"From the first try to "}
            <em className={"accent"}>{"the next step."}</em>
          </h1>
          <p className={"lead"}>
            {
              "Follow one skill from Discovery to a guided lesson and the progress a parent can see."
            }
          </p>
          <nav className={"pnav"} aria-label={"On this page"}>
            <ApprovedLink href={"#discovery"}>{"Discovery"}</ApprovedLink>
            <ApprovedLink href={"#lesson"}>{"Homework Helper"}</ApprovedLink>
            <ApprovedLink href={"#report"}>{"IEP support"}</ApprovedLink>
            <ApprovedLink href={"#team"}>{"Care team"}</ApprovedLink>
          </nav>
        </header>
        <section className={"section bgwhite"} id={"discovery"}>
          <div className={"wrap"}>
            <div className={"dual"}>
              <div className={"rolecopy"}>
                <h2>{"Start with what your child can show."}</h2>
                <p>
                  {
                    "In Discovery, you share your observations and your child tries guided activities. With Aivo Free, two parents can access Discovery for one child. After the assessment, the child gets 60 minutes of regular learning each week."
                  }
                </p>
                <ApprovedLink
                  className={"under"}
                  href={"https://app.aivolearning.com/signup"}
                >
                  {"Start the free assessment"}
                </ApprovedLink>
              </div>
              <div>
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
              </div>
            </div>
          </div>
        </section>
        <section className={"section bglav fraction-lesson"} id={"lesson"}>
          <div className={"wrap"}>
            <p className={"ey"}>
              {"Homework Helper · Illustrative math lesson"}
            </p>
            <h2>{"See what a fraction counts."}</h2>
            <p className={"lead"}>
              {
                "The bottom number tells how many equal parts make one whole. The top number counts the parts you have. Add or remove a part to see the picture and the fraction change together."
              }
            </p>
            <div className={"fraction-cards"}>
              <article
                className={"fraction-card"}
                data-model={"pizza"}
                data-count={"8"}
                data-den={"8"}
                data-max={"8"}
              >
                <h3>{"Count the slices"}</h3>
                <div className={"fraction-art art-pizza"} aria-hidden={"true"}>
                  <svg
                    xmlns={"http://www.w3.org/2000/svg"}
                    xmlnsXlink={"http://www.w3.org/1999/xlink"}
                    viewBox={"0 0 100 100"}
                    role={"img"}
                    aria-label={"One pizza divided into 8 equal parts"}
                  >
                    <title>{"One pizza divided into 8 equal parts"}</title>
                    <defs>
                      <pattern
                        id={"livepizza-hatch"}
                        width={"5"}
                        height={"5"}
                        patternUnits={"userSpaceOnUse"}
                        patternTransform={"rotate(33)"}
                      >
                        <rect width={"5"} height={"5"} fill={"#fbfaf7"}></rect>
                        <path
                          d={"M0 0V5"}
                          stroke={"#a4aaa2"}
                          strokeWidth={".9"}
                        ></path>
                      </pattern>
                      <g id={"livepizza-surface"}>
                        <circle
                          cx={"50"}
                          cy={"50"}
                          r={"44.8"}
                          fill={"#d8924e"}
                        ></circle>
                        <circle
                          cx={"50"}
                          cy={"50"}
                          r={"41.9"}
                          fill={"#f3c17a"}
                        ></circle>
                        <circle
                          cx={"50"}
                          cy={"50"}
                          r={"39.7"}
                          fill={"#cc6837"}
                        ></circle>
                        <circle
                          cx={"50"}
                          cy={"50"}
                          r={"38.7"}
                          fill={"#ffda83"}
                        ></circle>
                        <g transform={"rotate(0 50 50)"}>
                          <circle
                            cx={"55"}
                            cy={"23.5"}
                            r={"4.15"}
                            fill={"#b84129"}
                            stroke={"#963724"}
                            strokeWidth={".55"}
                          ></circle>
                          <circle
                            cx={"54.1"}
                            cy={"22.7"}
                            r={".75"}
                            fill={"#eb8055"}
                          ></circle>
                          <circle
                            cx={"56.6"}
                            cy={"24.3"}
                            r={".6"}
                            fill={"#ee8a58"}
                          ></circle>
                          <path
                            d={"M51 35Q48.5 29.5 45 30.2Q44.6 34.7 51 35Z"}
                            fill={"#50783b"}
                          ></path>
                          <path
                            d={"M48 32L50.2 34"}
                            stroke={"#a8b771"}
                            strokeWidth={".55"}
                          ></path>
                          <circle
                            cx={"49"}
                            cy={"15.5"}
                            r={"1.3"}
                            fill={"#dc8a3f"}
                          ></circle>
                        </g>
                        <g transform={"rotate(45 50 50)"}>
                          <circle
                            cx={"55"}
                            cy={"23.5"}
                            r={"4.15"}
                            fill={"#b84129"}
                            stroke={"#963724"}
                            strokeWidth={".55"}
                          ></circle>
                          <circle
                            cx={"54.1"}
                            cy={"22.7"}
                            r={".75"}
                            fill={"#eb8055"}
                          ></circle>
                          <circle
                            cx={"56.6"}
                            cy={"24.3"}
                            r={".6"}
                            fill={"#ee8a58"}
                          ></circle>
                          <path
                            d={"M51 35Q48.5 29.5 45 30.2Q44.6 34.7 51 35Z"}
                            fill={"#50783b"}
                          ></path>
                          <path
                            d={"M48 32L50.2 34"}
                            stroke={"#a8b771"}
                            strokeWidth={".55"}
                          ></path>
                          <circle
                            cx={"49"}
                            cy={"15.5"}
                            r={"1.3"}
                            fill={"#dc8a3f"}
                          ></circle>
                        </g>
                        <g transform={"rotate(90 50 50)"}>
                          <circle
                            cx={"55"}
                            cy={"23.5"}
                            r={"4.15"}
                            fill={"#b84129"}
                            stroke={"#963724"}
                            strokeWidth={".55"}
                          ></circle>
                          <circle
                            cx={"54.1"}
                            cy={"22.7"}
                            r={".75"}
                            fill={"#eb8055"}
                          ></circle>
                          <circle
                            cx={"56.6"}
                            cy={"24.3"}
                            r={".6"}
                            fill={"#ee8a58"}
                          ></circle>
                          <path
                            d={"M51 35Q48.5 29.5 45 30.2Q44.6 34.7 51 35Z"}
                            fill={"#50783b"}
                          ></path>
                          <path
                            d={"M48 32L50.2 34"}
                            stroke={"#a8b771"}
                            strokeWidth={".55"}
                          ></path>
                          <circle
                            cx={"49"}
                            cy={"15.5"}
                            r={"1.3"}
                            fill={"#dc8a3f"}
                          ></circle>
                        </g>
                        <g transform={"rotate(135 50 50)"}>
                          <circle
                            cx={"55"}
                            cy={"23.5"}
                            r={"4.15"}
                            fill={"#b84129"}
                            stroke={"#963724"}
                            strokeWidth={".55"}
                          ></circle>
                          <circle
                            cx={"54.1"}
                            cy={"22.7"}
                            r={".75"}
                            fill={"#eb8055"}
                          ></circle>
                          <circle
                            cx={"56.6"}
                            cy={"24.3"}
                            r={".6"}
                            fill={"#ee8a58"}
                          ></circle>
                          <path
                            d={"M51 35Q48.5 29.5 45 30.2Q44.6 34.7 51 35Z"}
                            fill={"#50783b"}
                          ></path>
                          <path
                            d={"M48 32L50.2 34"}
                            stroke={"#a8b771"}
                            strokeWidth={".55"}
                          ></path>
                          <circle
                            cx={"49"}
                            cy={"15.5"}
                            r={"1.3"}
                            fill={"#dc8a3f"}
                          ></circle>
                        </g>
                        <g transform={"rotate(180 50 50)"}>
                          <circle
                            cx={"55"}
                            cy={"23.5"}
                            r={"4.15"}
                            fill={"#b84129"}
                            stroke={"#963724"}
                            strokeWidth={".55"}
                          ></circle>
                          <circle
                            cx={"54.1"}
                            cy={"22.7"}
                            r={".75"}
                            fill={"#eb8055"}
                          ></circle>
                          <circle
                            cx={"56.6"}
                            cy={"24.3"}
                            r={".6"}
                            fill={"#ee8a58"}
                          ></circle>
                          <path
                            d={"M51 35Q48.5 29.5 45 30.2Q44.6 34.7 51 35Z"}
                            fill={"#50783b"}
                          ></path>
                          <path
                            d={"M48 32L50.2 34"}
                            stroke={"#a8b771"}
                            strokeWidth={".55"}
                          ></path>
                          <circle
                            cx={"49"}
                            cy={"15.5"}
                            r={"1.3"}
                            fill={"#dc8a3f"}
                          ></circle>
                        </g>
                        <g transform={"rotate(225 50 50)"}>
                          <circle
                            cx={"55"}
                            cy={"23.5"}
                            r={"4.15"}
                            fill={"#b84129"}
                            stroke={"#963724"}
                            strokeWidth={".55"}
                          ></circle>
                          <circle
                            cx={"54.1"}
                            cy={"22.7"}
                            r={".75"}
                            fill={"#eb8055"}
                          ></circle>
                          <circle
                            cx={"56.6"}
                            cy={"24.3"}
                            r={".6"}
                            fill={"#ee8a58"}
                          ></circle>
                          <path
                            d={"M51 35Q48.5 29.5 45 30.2Q44.6 34.7 51 35Z"}
                            fill={"#50783b"}
                          ></path>
                          <path
                            d={"M48 32L50.2 34"}
                            stroke={"#a8b771"}
                            strokeWidth={".55"}
                          ></path>
                          <circle
                            cx={"49"}
                            cy={"15.5"}
                            r={"1.3"}
                            fill={"#dc8a3f"}
                          ></circle>
                        </g>
                        <g transform={"rotate(270 50 50)"}>
                          <circle
                            cx={"55"}
                            cy={"23.5"}
                            r={"4.15"}
                            fill={"#b84129"}
                            stroke={"#963724"}
                            strokeWidth={".55"}
                          ></circle>
                          <circle
                            cx={"54.1"}
                            cy={"22.7"}
                            r={".75"}
                            fill={"#eb8055"}
                          ></circle>
                          <circle
                            cx={"56.6"}
                            cy={"24.3"}
                            r={".6"}
                            fill={"#ee8a58"}
                          ></circle>
                          <path
                            d={"M51 35Q48.5 29.5 45 30.2Q44.6 34.7 51 35Z"}
                            fill={"#50783b"}
                          ></path>
                          <path
                            d={"M48 32L50.2 34"}
                            stroke={"#a8b771"}
                            strokeWidth={".55"}
                          ></path>
                          <circle
                            cx={"49"}
                            cy={"15.5"}
                            r={"1.3"}
                            fill={"#dc8a3f"}
                          ></circle>
                        </g>
                        <g transform={"rotate(315 50 50)"}>
                          <circle
                            cx={"55"}
                            cy={"23.5"}
                            r={"4.15"}
                            fill={"#b84129"}
                            stroke={"#963724"}
                            strokeWidth={".55"}
                          ></circle>
                          <circle
                            cx={"54.1"}
                            cy={"22.7"}
                            r={".75"}
                            fill={"#eb8055"}
                          ></circle>
                          <circle
                            cx={"56.6"}
                            cy={"24.3"}
                            r={".6"}
                            fill={"#ee8a58"}
                          ></circle>
                          <path
                            d={"M51 35Q48.5 29.5 45 30.2Q44.6 34.7 51 35Z"}
                            fill={"#50783b"}
                          ></path>
                          <path
                            d={"M48 32L50.2 34"}
                            stroke={"#a8b771"}
                            strokeWidth={".55"}
                          ></path>
                          <circle
                            cx={"49"}
                            cy={"15.5"}
                            r={"1.3"}
                            fill={"#dc8a3f"}
                          ></circle>
                        </g>
                      </g>
                      <clipPath id={"livepizza-cut-0"}>
                        <path
                          d={
                            "M50 50 L50.0000 5.0000 A45 45 0 0 1 81.8198 18.1802 Z"
                          }
                        ></path>
                      </clipPath>
                      <clipPath id={"livepizza-cut-1"}>
                        <path
                          d={
                            "M50 50 L81.8198 18.1802 A45 45 0 0 1 95.0000 50.0000 Z"
                          }
                        ></path>
                      </clipPath>
                      <clipPath id={"livepizza-cut-2"}>
                        <path
                          d={
                            "M50 50 L95.0000 50.0000 A45 45 0 0 1 81.8198 81.8198 Z"
                          }
                        ></path>
                      </clipPath>
                      <clipPath id={"livepizza-cut-3"}>
                        <path
                          d={
                            "M50 50 L81.8198 81.8198 A45 45 0 0 1 50.0000 95.0000 Z"
                          }
                        ></path>
                      </clipPath>
                      <clipPath id={"livepizza-cut-4"}>
                        <path
                          d={
                            "M50 50 L50.0000 95.0000 A45 45 0 0 1 18.1802 81.8198 Z"
                          }
                        ></path>
                      </clipPath>
                      <clipPath id={"livepizza-cut-5"}>
                        <path
                          d={
                            "M50 50 L18.1802 81.8198 A45 45 0 0 1 5.0000 50.0000 Z"
                          }
                        ></path>
                      </clipPath>
                      <clipPath id={"livepizza-cut-6"}>
                        <path
                          d={
                            "M50 50 L5.0000 50.0000 A45 45 0 0 1 18.1802 18.1802 Z"
                          }
                        ></path>
                      </clipPath>
                      <clipPath id={"livepizza-cut-7"}>
                        <path
                          d={
                            "M50 50 L18.1802 18.1802 A45 45 0 0 1 50.0000 5.0000 Z"
                          }
                        ></path>
                      </clipPath>
                    </defs>
                    <g data-piece={"1"}>
                      <path
                        d={
                          "M50 50 L50.0000 5.0000 A45 45 0 0 1 81.8198 18.1802 Z"
                        }
                        fill={"url(#livepizza-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"1"}>
                        <use
                          href={"#livepizza-surface"}
                          xlinkHref={"#livepizza-surface"}
                          clipPath={"url(#livepizza-cut-0)"}
                        ></use>
                      </g>
                      <path
                        d={
                          "M50 50 L50.0000 5.0000 A45 45 0 0 1 81.8198 18.1802 Z"
                        }
                        fill={"none"}
                        stroke={"#563b2e"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                    <g data-piece={"2"}>
                      <path
                        d={
                          "M50 50 L81.8198 18.1802 A45 45 0 0 1 95.0000 50.0000 Z"
                        }
                        fill={"url(#livepizza-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"1"}>
                        <use
                          href={"#livepizza-surface"}
                          xlinkHref={"#livepizza-surface"}
                          clipPath={"url(#livepizza-cut-1)"}
                        ></use>
                      </g>
                      <path
                        d={
                          "M50 50 L81.8198 18.1802 A45 45 0 0 1 95.0000 50.0000 Z"
                        }
                        fill={"none"}
                        stroke={"#563b2e"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                    <g data-piece={"3"}>
                      <path
                        d={
                          "M50 50 L95.0000 50.0000 A45 45 0 0 1 81.8198 81.8198 Z"
                        }
                        fill={"url(#livepizza-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"1"}>
                        <use
                          href={"#livepizza-surface"}
                          xlinkHref={"#livepizza-surface"}
                          clipPath={"url(#livepizza-cut-2)"}
                        ></use>
                      </g>
                      <path
                        d={
                          "M50 50 L95.0000 50.0000 A45 45 0 0 1 81.8198 81.8198 Z"
                        }
                        fill={"none"}
                        stroke={"#563b2e"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                    <g data-piece={"4"}>
                      <path
                        d={
                          "M50 50 L81.8198 81.8198 A45 45 0 0 1 50.0000 95.0000 Z"
                        }
                        fill={"url(#livepizza-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"1"}>
                        <use
                          href={"#livepizza-surface"}
                          xlinkHref={"#livepizza-surface"}
                          clipPath={"url(#livepizza-cut-3)"}
                        ></use>
                      </g>
                      <path
                        d={
                          "M50 50 L81.8198 81.8198 A45 45 0 0 1 50.0000 95.0000 Z"
                        }
                        fill={"none"}
                        stroke={"#563b2e"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                    <g data-piece={"5"}>
                      <path
                        d={
                          "M50 50 L50.0000 95.0000 A45 45 0 0 1 18.1802 81.8198 Z"
                        }
                        fill={"url(#livepizza-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"1"}>
                        <use
                          href={"#livepizza-surface"}
                          xlinkHref={"#livepizza-surface"}
                          clipPath={"url(#livepizza-cut-4)"}
                        ></use>
                      </g>
                      <path
                        d={
                          "M50 50 L50.0000 95.0000 A45 45 0 0 1 18.1802 81.8198 Z"
                        }
                        fill={"none"}
                        stroke={"#563b2e"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                    <g data-piece={"6"}>
                      <path
                        d={
                          "M50 50 L18.1802 81.8198 A45 45 0 0 1 5.0000 50.0000 Z"
                        }
                        fill={"url(#livepizza-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"1"}>
                        <use
                          href={"#livepizza-surface"}
                          xlinkHref={"#livepizza-surface"}
                          clipPath={"url(#livepizza-cut-5)"}
                        ></use>
                      </g>
                      <path
                        d={
                          "M50 50 L18.1802 81.8198 A45 45 0 0 1 5.0000 50.0000 Z"
                        }
                        fill={"none"}
                        stroke={"#563b2e"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                    <g data-piece={"7"}>
                      <path
                        d={
                          "M50 50 L5.0000 50.0000 A45 45 0 0 1 18.1802 18.1802 Z"
                        }
                        fill={"url(#livepizza-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"1"}>
                        <use
                          href={"#livepizza-surface"}
                          xlinkHref={"#livepizza-surface"}
                          clipPath={"url(#livepizza-cut-6)"}
                        ></use>
                      </g>
                      <path
                        d={
                          "M50 50 L5.0000 50.0000 A45 45 0 0 1 18.1802 18.1802 Z"
                        }
                        fill={"none"}
                        stroke={"#563b2e"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                    <g data-piece={"8"}>
                      <path
                        d={
                          "M50 50 L18.1802 18.1802 A45 45 0 0 1 50.0000 5.0000 Z"
                        }
                        fill={"url(#livepizza-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"1"}>
                        <use
                          href={"#livepizza-surface"}
                          xlinkHref={"#livepizza-surface"}
                          clipPath={"url(#livepizza-cut-7)"}
                        ></use>
                      </g>
                      <path
                        d={
                          "M50 50 L18.1802 18.1802 A45 45 0 0 1 50.0000 5.0000 Z"
                        }
                        fill={"none"}
                        stroke={"#563b2e"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                  </svg>
                </div>
                <div
                  className={"reading-number"}
                  aria-label={"8 over 8"}
                  role={"img"}
                >
                  <span className={"stacked"}>
                    <span>{"8"}</span>
                    <span>{"8"}</span>
                  </span>
                </div>
                <p
                  className={"model-meaning"}
                  aria-live={"polite"}
                  aria-atomic={"true"}
                >
                  {"8 of 8 equal slices make one whole pizza."}
                </p>
                <div className={"fraction-controls"}>
                  <button
                    type={"button"}
                    data-delta={"-1"}
                    aria-label={"Remove one slice from the pizza model"}
                  >
                    {"−"}
                  </button>
                  <span>{"Slices"}</span>
                  <button
                    type={"button"}
                    data-delta={"1"}
                    aria-label={"Add one slice to the pizza model"}
                    disabled
                  >
                    {"+"}
                  </button>
                </div>
              </article>
              <article
                className={"fraction-card"}
                data-model={"triangle"}
                data-count={"2"}
                data-den={"3"}
                data-max={"3"}
              >
                <h3>{"Shade the triangle"}</h3>
                <div
                  className={"fraction-art art-triangle"}
                  aria-hidden={"true"}
                >
                  <svg
                    xmlns={"http://www.w3.org/2000/svg"}
                    xmlnsXlink={"http://www.w3.org/1999/xlink"}
                    viewBox={"0 0 100 100"}
                    role={"img"}
                    aria-label={"One triangle divided into 3 equal parts"}
                  >
                    <title>{"One triangle divided into 3 equal parts"}</title>
                    <defs>
                      <pattern
                        id={"livetriangle-hatch"}
                        width={"5"}
                        height={"5"}
                        patternUnits={"userSpaceOnUse"}
                        patternTransform={"rotate(33)"}
                      >
                        <rect width={"5"} height={"5"} fill={"#fbfaf7"}></rect>
                        <path
                          d={"M0 0V5"}
                          stroke={"#a4aaa2"}
                          strokeWidth={".9"}
                        ></path>
                      </pattern>
                      <clipPath id={"livetriangle-cut-0"}>
                        <path
                          d={
                            "M50.0000 59.0000 L50.0000 7.0000 L95.0000 85.0000 Z"
                          }
                        ></path>
                      </clipPath>
                      <clipPath id={"livetriangle-cut-1"}>
                        <path
                          d={
                            "M50.0000 59.0000 L95.0000 85.0000 L5.0000 85.0000 Z"
                          }
                        ></path>
                      </clipPath>
                      <clipPath id={"livetriangle-cut-2"}>
                        <path
                          d={
                            "M50.0000 59.0000 L5.0000 85.0000 L50.0000 7.0000 Z"
                          }
                        ></path>
                      </clipPath>
                    </defs>
                    <g data-piece={"1"}>
                      <path
                        d={
                          "M50.0000 59.0000 L50.0000 7.0000 L95.0000 85.0000 Z"
                        }
                        fill={"url(#livetriangle-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"1"}>
                        <path
                          d={
                            "M50.0000 59.0000 L50.0000 7.0000 L95.0000 85.0000 Z"
                          }
                          fill={"#58a58e"}
                        ></path>
                        <path
                          d={
                            "M50.0000 59.0000 L50.0000 7.0000 L95.0000 85.0000 Z"
                          }
                          fill={"#3c8e77"}
                          fillOpacity={".14"}
                        ></path>
                      </g>
                      <path
                        d={
                          "M50.0000 59.0000 L50.0000 7.0000 L95.0000 85.0000 Z"
                        }
                        fill={"none"}
                        stroke={"#264b40"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                    <g data-piece={"2"}>
                      <path
                        d={
                          "M50.0000 59.0000 L95.0000 85.0000 L5.0000 85.0000 Z"
                        }
                        fill={"url(#livetriangle-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"1"}>
                        <path
                          d={
                            "M50.0000 59.0000 L95.0000 85.0000 L5.0000 85.0000 Z"
                          }
                          fill={"#58a58e"}
                        ></path>
                        <path
                          d={
                            "M50.0000 59.0000 L95.0000 85.0000 L5.0000 85.0000 Z"
                          }
                          fill={"#3c8e77"}
                          fillOpacity={".14"}
                        ></path>
                      </g>
                      <path
                        d={
                          "M50.0000 59.0000 L95.0000 85.0000 L5.0000 85.0000 Z"
                        }
                        fill={"none"}
                        stroke={"#264b40"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                    <g data-piece={"3"}>
                      <path
                        d={"M50.0000 59.0000 L5.0000 85.0000 L50.0000 7.0000 Z"}
                        fill={"url(#livetriangle-hatch)"}
                      ></path>
                      <g className={"piece-art"} opacity={"0"}>
                        <path
                          d={
                            "M50.0000 59.0000 L5.0000 85.0000 L50.0000 7.0000 Z"
                          }
                          fill={"#58a58e"}
                        ></path>
                        <path
                          d={
                            "M50.0000 59.0000 L5.0000 85.0000 L50.0000 7.0000 Z"
                          }
                          fill={"#3c8e77"}
                          fillOpacity={".14"}
                        ></path>
                      </g>
                      <path
                        d={"M50.0000 59.0000 L5.0000 85.0000 L50.0000 7.0000 Z"}
                        fill={"none"}
                        stroke={"#264b40"}
                        strokeWidth={"1.25"}
                        strokeLinejoin={"round"}
                      ></path>
                    </g>
                  </svg>
                </div>
                <div
                  className={"reading-number"}
                  aria-label={"2 over 3"}
                  role={"img"}
                >
                  <span className={"stacked"}>
                    <span>{"2"}</span>
                    <span>{"3"}</span>
                  </span>
                </div>
                <p
                  className={"model-meaning"}
                  aria-live={"polite"}
                  aria-atomic={"true"}
                >
                  {"2 of 3 equal-area parts are shaded."}
                </p>
                <div className={"fraction-controls"}>
                  <button
                    type={"button"}
                    data-delta={"-1"}
                    aria-label={"Remove one part from the triangle model"}
                  >
                    {"−"}
                  </button>
                  <span>{"Parts"}</span>
                  <button
                    type={"button"}
                    data-delta={"1"}
                    aria-label={"Add one part to the triangle model"}
                  >
                    {"+"}
                  </button>
                </div>
              </article>
              <article
                className={"fraction-card"}
                data-model={"cake"}
                data-count={"15"}
                data-den={"4"}
                data-max={"16"}
              >
                <h3>{"Build a mixed number"}</h3>
                <div className={"fraction-art art-cake"} aria-hidden={"true"}>
                  <svg
                    xmlns={"http://www.w3.org/2000/svg"}
                    xmlnsXlink={"http://www.w3.org/1999/xlink"}
                    viewBox={"0 0 404 100"}
                    role={"img"}
                    aria-label={
                      "Four same-size cakes, each split into four equal quarters"
                    }
                  >
                    <title>
                      {
                        "Four same-size cakes, each split into four equal quarters"
                      }
                    </title>
                    <g transform={"translate(0 0)"}>
                      <defs>
                        <pattern
                          id={"livecake0-hatch"}
                          width={"5"}
                          height={"5"}
                          patternUnits={"userSpaceOnUse"}
                          patternTransform={"rotate(33)"}
                        >
                          <rect
                            width={"5"}
                            height={"5"}
                            fill={"#fbfaf7"}
                          ></rect>
                          <path
                            d={"M0 0V5"}
                            stroke={"#a4aaa2"}
                            strokeWidth={".9"}
                          ></path>
                        </pattern>
                        <g id={"livecake0-surface"}>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"44.8"}
                            fill={"#874d53"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"42"}
                            fill={"#f5c5a5"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"39.4"}
                            fill={"#c1718e"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"37.6"}
                            fill={"#efb0c0"}
                          ></circle>
                          <g transform={"rotate(0 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(45 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(90 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(135 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(180 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(225 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(270 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(315 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                        </g>
                        <clipPath id={"livecake0-cut-0"}>
                          <path
                            d={
                              "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake0-cut-1"}>
                          <path
                            d={
                              "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake0-cut-2"}>
                          <path
                            d={
                              "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake0-cut-3"}>
                          <path
                            d={
                              "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                            }
                          ></path>
                        </clipPath>
                      </defs>
                      <g data-piece={"1"}>
                        <path
                          d={
                            "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                          }
                          fill={"url(#livecake0-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake0-surface"}
                            xlinkHref={"#livecake0-surface"}
                            clipPath={"url(#livecake0-cut-0)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"2"}>
                        <path
                          d={
                            "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                          }
                          fill={"url(#livecake0-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake0-surface"}
                            xlinkHref={"#livecake0-surface"}
                            clipPath={"url(#livecake0-cut-1)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"3"}>
                        <path
                          d={
                            "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                          }
                          fill={"url(#livecake0-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake0-surface"}
                            xlinkHref={"#livecake0-surface"}
                            clipPath={"url(#livecake0-cut-2)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"4"}>
                        <path
                          d={
                            "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                          }
                          fill={"url(#livecake0-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake0-surface"}
                            xlinkHref={"#livecake0-surface"}
                            clipPath={"url(#livecake0-cut-3)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                    </g>
                    <g transform={"translate(101 0)"}>
                      <defs>
                        <pattern
                          id={"livecake1-hatch"}
                          width={"5"}
                          height={"5"}
                          patternUnits={"userSpaceOnUse"}
                          patternTransform={"rotate(33)"}
                        >
                          <rect
                            width={"5"}
                            height={"5"}
                            fill={"#fbfaf7"}
                          ></rect>
                          <path
                            d={"M0 0V5"}
                            stroke={"#a4aaa2"}
                            strokeWidth={".9"}
                          ></path>
                        </pattern>
                        <g id={"livecake1-surface"}>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"44.8"}
                            fill={"#874d53"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"42"}
                            fill={"#f5c5a5"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"39.4"}
                            fill={"#c1718e"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"37.6"}
                            fill={"#efb0c0"}
                          ></circle>
                          <g transform={"rotate(0 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(45 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(90 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(135 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(180 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(225 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(270 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(315 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                        </g>
                        <clipPath id={"livecake1-cut-0"}>
                          <path
                            d={
                              "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake1-cut-1"}>
                          <path
                            d={
                              "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake1-cut-2"}>
                          <path
                            d={
                              "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake1-cut-3"}>
                          <path
                            d={
                              "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                            }
                          ></path>
                        </clipPath>
                      </defs>
                      <g data-piece={"5"}>
                        <path
                          d={
                            "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                          }
                          fill={"url(#livecake1-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake1-surface"}
                            xlinkHref={"#livecake1-surface"}
                            clipPath={"url(#livecake1-cut-0)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"6"}>
                        <path
                          d={
                            "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                          }
                          fill={"url(#livecake1-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake1-surface"}
                            xlinkHref={"#livecake1-surface"}
                            clipPath={"url(#livecake1-cut-1)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"7"}>
                        <path
                          d={
                            "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                          }
                          fill={"url(#livecake1-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake1-surface"}
                            xlinkHref={"#livecake1-surface"}
                            clipPath={"url(#livecake1-cut-2)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"8"}>
                        <path
                          d={
                            "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                          }
                          fill={"url(#livecake1-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake1-surface"}
                            xlinkHref={"#livecake1-surface"}
                            clipPath={"url(#livecake1-cut-3)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                    </g>
                    <g transform={"translate(202 0)"}>
                      <defs>
                        <pattern
                          id={"livecake2-hatch"}
                          width={"5"}
                          height={"5"}
                          patternUnits={"userSpaceOnUse"}
                          patternTransform={"rotate(33)"}
                        >
                          <rect
                            width={"5"}
                            height={"5"}
                            fill={"#fbfaf7"}
                          ></rect>
                          <path
                            d={"M0 0V5"}
                            stroke={"#a4aaa2"}
                            strokeWidth={".9"}
                          ></path>
                        </pattern>
                        <g id={"livecake2-surface"}>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"44.8"}
                            fill={"#874d53"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"42"}
                            fill={"#f5c5a5"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"39.4"}
                            fill={"#c1718e"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"37.6"}
                            fill={"#efb0c0"}
                          ></circle>
                          <g transform={"rotate(0 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(45 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(90 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(135 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(180 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(225 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(270 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(315 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                        </g>
                        <clipPath id={"livecake2-cut-0"}>
                          <path
                            d={
                              "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake2-cut-1"}>
                          <path
                            d={
                              "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake2-cut-2"}>
                          <path
                            d={
                              "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake2-cut-3"}>
                          <path
                            d={
                              "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                            }
                          ></path>
                        </clipPath>
                      </defs>
                      <g data-piece={"9"}>
                        <path
                          d={
                            "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                          }
                          fill={"url(#livecake2-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake2-surface"}
                            xlinkHref={"#livecake2-surface"}
                            clipPath={"url(#livecake2-cut-0)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"10"}>
                        <path
                          d={
                            "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                          }
                          fill={"url(#livecake2-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake2-surface"}
                            xlinkHref={"#livecake2-surface"}
                            clipPath={"url(#livecake2-cut-1)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"11"}>
                        <path
                          d={
                            "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                          }
                          fill={"url(#livecake2-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake2-surface"}
                            xlinkHref={"#livecake2-surface"}
                            clipPath={"url(#livecake2-cut-2)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"12"}>
                        <path
                          d={
                            "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                          }
                          fill={"url(#livecake2-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake2-surface"}
                            xlinkHref={"#livecake2-surface"}
                            clipPath={"url(#livecake2-cut-3)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                    </g>
                    <g transform={"translate(303 0)"}>
                      <defs>
                        <pattern
                          id={"livecake3-hatch"}
                          width={"5"}
                          height={"5"}
                          patternUnits={"userSpaceOnUse"}
                          patternTransform={"rotate(33)"}
                        >
                          <rect
                            width={"5"}
                            height={"5"}
                            fill={"#fbfaf7"}
                          ></rect>
                          <path
                            d={"M0 0V5"}
                            stroke={"#a4aaa2"}
                            strokeWidth={".9"}
                          ></path>
                        </pattern>
                        <g id={"livecake3-surface"}>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"44.8"}
                            fill={"#874d53"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"42"}
                            fill={"#f5c5a5"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"39.4"}
                            fill={"#c1718e"}
                          ></circle>
                          <circle
                            cx={"50"}
                            cy={"50"}
                            r={"37.6"}
                            fill={"#efb0c0"}
                          ></circle>
                          <g transform={"rotate(0 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(45 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(90 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(135 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(180 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(225 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(270 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                          <g transform={"rotate(315 50 50)"}>
                            <path
                              d={"M45 15q5 2 10 0"}
                              fill={"none"}
                              stroke={"#ffccda"}
                              strokeWidth={"2"}
                            ></path>
                            <circle
                              cx={"51"}
                              cy={"22"}
                              r={"1.2"}
                              fill={"#a75270"}
                            ></circle>
                            <path
                              d={"M47 33l2.4 -1.4"}
                              stroke={"#fff4db"}
                              strokeWidth={"1.7"}
                              strokeLinecap={"round"}
                            ></path>
                          </g>
                        </g>
                        <clipPath id={"livecake3-cut-0"}>
                          <path
                            d={
                              "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake3-cut-1"}>
                          <path
                            d={
                              "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake3-cut-2"}>
                          <path
                            d={
                              "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                            }
                          ></path>
                        </clipPath>
                        <clipPath id={"livecake3-cut-3"}>
                          <path
                            d={
                              "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                            }
                          ></path>
                        </clipPath>
                      </defs>
                      <g data-piece={"13"}>
                        <path
                          d={
                            "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                          }
                          fill={"url(#livecake3-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake3-surface"}
                            xlinkHref={"#livecake3-surface"}
                            clipPath={"url(#livecake3-cut-0)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L50.0000 5.0000 A45 45 0 0 1 95.0000 50.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"14"}>
                        <path
                          d={
                            "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                          }
                          fill={"url(#livecake3-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake3-surface"}
                            xlinkHref={"#livecake3-surface"}
                            clipPath={"url(#livecake3-cut-1)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L95.0000 50.0000 A45 45 0 0 1 50.0000 95.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"15"}>
                        <path
                          d={
                            "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                          }
                          fill={"url(#livecake3-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"1"}>
                          <use
                            href={"#livecake3-surface"}
                            xlinkHref={"#livecake3-surface"}
                            clipPath={"url(#livecake3-cut-2)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L50.0000 95.0000 A45 45 0 0 1 5.0000 50.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                      <g data-piece={"16"}>
                        <path
                          d={
                            "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                          }
                          fill={"url(#livecake3-hatch)"}
                        ></path>
                        <g className={"piece-art"} opacity={"0"}>
                          <use
                            href={"#livecake3-surface"}
                            xlinkHref={"#livecake3-surface"}
                            clipPath={"url(#livecake3-cut-3)"}
                          ></use>
                        </g>
                        <path
                          d={
                            "M50 50 L5.0000 50.0000 A45 45 0 0 1 50.0000 5.0000 Z"
                          }
                          fill={"none"}
                          stroke={"#66424b"}
                          strokeWidth={"1.25"}
                          strokeLinejoin={"round"}
                        ></path>
                      </g>
                    </g>
                  </svg>
                </div>
                <div
                  className={"reading-number"}
                  aria-label={"3 and 3 quarters"}
                  role={"img"}
                >
                  <span className={"whole-num"}>{"3"}</span>
                  <span className={"stacked"}>
                    <span>{"3"}</span>
                    <span>{"4"}</span>
                  </span>
                </div>
                <p
                  className={"model-meaning"}
                  aria-live={"polite"}
                  aria-atomic={"true"}
                >
                  {"15 quarters make 3 whole cakes and 3 more quarters."}
                </p>
                <div className={"fraction-controls"}>
                  <button
                    type={"button"}
                    data-delta={"-1"}
                    aria-label={"Remove one quarter from the cake model"}
                  >
                    {"−"}
                  </button>
                  <span>{"Quarters"}</span>
                  <button
                    type={"button"}
                    data-delta={"1"}
                    aria-label={"Add one quarter to the cake model"}
                  >
                    {"+"}
                  </button>
                </div>
              </article>
            </div>
            <div className={"fraction-compare"} id={"compare-fractions"}>
              <div>
                <h3>{"Which is more pizza?"}</h3>
                <p>
                  {
                    "Both pizzas are the same size. Compare three quarters of one pizza with two thirds of the other. The striped area shows what is missing."
                  }
                </p>
                <button
                  type={"button"}
                  className={"choice"}
                  id={"show-twelfths"}
                  aria-pressed={"false"}
                >
                  {"Show equal twelfths"}
                </button>
                <p className={"comp-hint"} role={"status"}></p>
              </div>
              <div>
                <div className={"comparison-pizzas"}>
                  <figure>
                    <img
                      width={"176"}
                      height={"176"}
                      src={"/family-editorial/fractions/compare-quarters.svg"}
                      data-compare={"quarters"}
                      alt={"3 of 4 equal pizza slices included"}
                    />
                    <figcaption>
                      <span
                        className={"reading-number"}
                        aria-label={"3 over 4"}
                        role={"img"}
                      >
                        <span className={"stacked"}>
                          <span>{"3"}</span>
                          <span>{"4"}</span>
                        </span>
                      </span>
                      <span className={"equiv"} hidden>
                        {" = 9/12"}
                      </span>
                    </figcaption>
                  </figure>
                  <figure>
                    <img
                      width={"176"}
                      height={"176"}
                      src={"/family-editorial/fractions/compare-thirds.svg"}
                      data-compare={"thirds"}
                      alt={"2 of 3 equal pizza slices included"}
                    />
                    <figcaption>
                      <span
                        className={"reading-number"}
                        aria-label={"2 over 3"}
                        role={"img"}
                      >
                        <span className={"stacked"}>
                          <span>{"2"}</span>
                          <span>{"3"}</span>
                        </span>
                      </span>
                      <span className={"equiv"} hidden>
                        {" = 8/12"}
                      </span>
                    </figcaption>
                  </figure>
                </div>
                <div className={"fraction-choices"}>
                  <button
                    type={"button"}
                    className={"choice"}
                    data-answer={"a"}
                  >
                    {"Three quarters"}
                  </button>
                  <button
                    type={"button"}
                    className={"choice"}
                    data-answer={"b"}
                  >
                    {"Two thirds"}
                  </button>
                </div>
                <p
                  className={"result"}
                  role={"status"}
                  aria-live={"polite"}
                ></p>
              </div>
            </div>
          </div>
        </section>
        <section className={"section bgwhite"} id={"report"}>
          <div className={"wrap"}>
            <div className={"dual"}>
              <div className={"rolecopy"}>
                <p className={"ey"}>{"IEP support"}</p>
                <h2>
                  {"Bring a concrete observation to your next conversation."}
                </h2>
                <p>
                  {
                    "On Pro and Premium, a parent IEP progress report connects an agreed goal to the practice behind it, with recommendations to discuss with the team."
                  }
                </p>
                <ApprovedLink className={"under"} href={"pricing.html"}>
                  {"Compare report schedules"}
                </ApprovedLink>
              </div>
              <div>
                <div className={"report"}>
                  <p className={"example"}>
                    {"Illustrative parent IEP progress report"}
                  </p>
                  <h3>{"Comparing fractions"}</h3>
                  <div className={"keyrow"}>
                    <strong>{"Goal"}</strong>
                    <span>
                      {"Compare two fractions that refer to the same whole."}
                    </span>
                  </div>
                  <div className={"keyrow"}>
                    <strong>{"Evidence"}</strong>
                    <span>
                      {
                        "Across three items, one comparison was independent and two used a visual hint."
                      }
                    </span>
                  </div>
                  <div className={"keyrow"}>
                    <strong>{"Suggestion"}</strong>
                    <span>
                      {
                        "Offer a fresh pair with the same denominator, then wait before offering a pizza diagram."
                      }
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className={"section bgsage"} id={"team"}>
          <div className={"wrap"}>
            <div className={"dual"}>
              <div className={"rolecopy"}>
                <h2>{"Choose who helps your child."}</h2>
                <p>
                  {
                    "Invite the adults included in your plan. Each adult has a separate sign-in and a view that reflects their role. Your child can begin even if a teacher is unavailable."
                  }
                </p>
                <ApprovedLink className={"under"} href={"pricing.html#seats"}>
                  {"See care-team seats"}
                </ApprovedLink>
              </div>
              <div>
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
              </div>
            </div>
          </div>
        </section>
        <section className={"bandend"}>
          <div className={"wrap"}>
            <h2>{"See where your child can begin."}</h2>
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
              <ApprovedLink href={"how-it-works.html"} aria-current={"page"}>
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
