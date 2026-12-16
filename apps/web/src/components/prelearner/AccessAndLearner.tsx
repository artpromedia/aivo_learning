import * as React from "react";
import { Invitation } from "@/components/assessment/AssessmentFrame";
import { Leaf } from "lucide-react";
import { signOutAction } from "@/lib/auth/actions";
import {
  Actions,
  Button,
  Card,
  Heading,
  Note,
  Recovery,
  type Flow,
} from "./UI";
import type { Scope } from "@aivo/prelearner";
export function RequestAccess({
  flow,
  token,
  homeHref,
  copy,
}: {
  copy?: (key: string) => string;
  flow: Pick<Flow, "screen" | "link" | "loading"> & {
    actions: Pick<Flow["actions"], "openLink" | "home">;
  };
  token: string;
  homeHref: string;
}) {
  const a = flow.actions,
    wrong = flow.link?.status === "wrong_account",
    verified = flow.link?.status === "verified" || flow.link?.status === "used";
  const here = "/assessment-request/" + encodeURIComponent(token),
    after = "?returnTo=" + encodeURIComponent(here);
  if (copy && flow.screen === "R0")
    return <Invitation homeHref={homeHref} loading={flow.loading} onOpen={a.openLink} />;
  if (flow.screen === "R0")
    return (
      <>
        <Heading
          eyebrow="Private invitation"
          title="You have an assessment request"
          subtitle="An adult coordinator has requested your observations. Open the request to check your account."
        />
        <Card>
          <div className="eyebrow">Request message</div>
          <h2>AIVO Learning</h2>
          <p>
            We are collecting observations before a learner begins discovery.
            Sign in to see your request. Keep this link private.
          </p>
          <Actions>
            <Button primary disabled={flow.loading} onClick={a.openLink}>
              Open private request
            </Button>
            <a className="btn secondary recovery-link" href={homeHref}>
              Back
            </a>
          </Actions>
        </Card>
      </>
    );
  return (
    <>
      <Heading
        eyebrow={copy?.("private") ?? "Private invitation"}
        title={
          copy ? copy(wrong ? "wrong" : verified ? "verified" : "verify") : wrong
            ? "Use the invited account"
            : verified
              ? "Your account is verified"
              : "Verify your account"
        }
        subtitle={
          copy ? copy(wrong ? "wrongHint" : verified ? "verifiedHint" : "verifyHint") : wrong
            ? "The signed-in account cannot view this request. Open it with the account that received the invitation."
            : verified
              ? "This is the account that received the invitation. Continue to your request."
              : "Sign in with the account that received this message, or create an account and verify the invited address."
        }
      />
      <Card>
        <Actions>
          {wrong ? (
            <form action={signOutAction}>
              <input type="hidden" name="preparationReturn" value={here} />
              <button type="submit" className="btn primary">
                {copy?.("switch") ?? "Switch account"}
              </button>
            </form>
          ) : verified ? (
            <Button primary onClick={a.openLink}>
              {copy?.("continue") ?? "Continue with my account"}
            </Button>
          ) : (
            <>
              <a href={"/signin" + after} className="btn primary recovery-link">
                {copy?.("signIn") ?? "Sign in"}
              </a>
              <a
                href={"/signup" + after}
                className="btn secondary recovery-link"
              >
                {copy?.("create") ?? "Create and verify account"}
              </a>
            </>
          )}
          <Button onClick={a.home}>{copy?.("back") ?? "Back to message"}</Button>
        </Actions>
      </Card>
    </>
  );
}
export function Learner({
  flow,
  scope,
  homeHref,
}: {
  flow: Flow;
  scope: Scope;
  homeHref: string;
}) {
  const { screen, learner, activity, feedback, actions: a } = flow;
  const [hint, setHint] = React.useState("");
  React.useEffect(() => {
    setHint("");
    return () => {
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, [screen, activity?.title]);
  if (screen === "LW1") {
    const ready = learner?.status === "ready",
      started = learner?.status === "started";
    return (
      <section className="learnerhero">
        <span className="empty-icon">
          <Leaf aria-hidden />
        </span>
        <p className="eyebrow">My discovery</p>
        <h1>
          {started
            ? "Your discovery is ready to continue."
            : ready
              ? "Ready when you are."
              : "Your discovery is getting ready."}
        </h1>
        <p>
          {started
            ? "You can go back to your starting activity."
            : ready
              ? "Let’s find out how you like to learn. You can take your time."
              : "You can come back later. There is nothing you need to do right now."}
        </p>
        <Actions>
          <Button
            primary={started || ready}
            disabled={flow.loading}
            onClick={started || ready ? a.start : a.reload}
          >
            {started
              ? "Continue discovery"
              : ready
                ? "Start my discovery"
                : "Check again"}
          </Button>
        </Actions>
      </section>
    );
  }
  if (!activity)
    return (
      <Recovery
        title="Your discovery is getting ready."
        homeHref={homeHref}
        retry={a.reload}
      />
    );
  function speak() {
    const text = activity!.spoken + " " + activity!.prompt;
    setHint("Read-aloud text: " + text);
    if (
      "speechSynthesis" in window &&
      typeof SpeechSynthesisUtterance !== "undefined"
    ) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  }
  const q = new URLSearchParams({
    learnerId: scope.learnerId,
    preparationSource: scope.source,
    preparationCycle: scope.cycleId,
  });
  return (
    <>
      <Heading
        eyebrow="My discovery"
        title={activity.title}
        subtitle="Let’s try one together."
      />
      <section className="card learnerhero">
        <p className="eyebrow">Opening activity</p>
        <h2 aria-hidden="true">{activity.display}</h2>
        <p>
          {activity.spoken} {activity.prompt}
        </p>
        <Actions>
          {activity.options.map((o) => (
            <Button
              primary
              key={o.id}
              disabled={flow.loading}
              onClick={() => void a.answer(o.id)}
            >
              {o.label}
            </Button>
          ))}
        </Actions>
        {feedback && (
          <div role="status">
            <Note>{feedback}</Note>
          </div>
        )}
        <Actions>
          {activity.supports.map((s) => (
            <Button key={s.id} onClick={() => setHint(s.text)}>
              {s.label}
            </Button>
          ))}
          <Button onClick={speak}>Read aloud</Button>
        </Actions>
        {hint && (
          <div role="status">
            <Note>{hint}</Note>
          </div>
        )}
      </section>
      <Actions>
        <Button onClick={a.home}>Back to my discovery</Button>
        {feedback && (
          <a
            className="btn primary recovery-link"
            href={"/learner/baseline?" + q.toString()}
          >
            Continue discovery
          </a>
        )}
      </Actions>
    </>
  );
}
