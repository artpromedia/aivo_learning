"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { ArrowLeft, CircleHelp, Pause, RotateCcw } from "lucide-react";
import s from "./Lesson.module.css";

const beats = [
  [
    "Start",
    "Two people will share this sandwich. How can we give each person the same amount?",
    "Cut the sandwich into 2 equal parts.",
    "Look for two pieces of the same size.",
  ],
  [
    "Watch",
    "Give one half to Ari and one half to Kai.",
    "Give each person one piece.",
    "Choose a person who still needs a half.",
  ],
  [
    "Together",
    "Four people are sharing a new sandwich.",
    "Cut the sandwich into 4 equal parts.",
    "Imagine cutting each half in half again.",
  ],
  [
    "Your turn",
    "Everyone needs one fourth of the sandwich.",
    "Give each person one piece.",
    "Choose someone who has no piece yet.",
  ],
  [
    "Practice",
    "The line shows one whole sandwich.",
    "Where is one fourth?",
    "Start at zero. Count one of the four equal spaces.",
  ],
  [
    "Show",
    "Kai wants to know whether any small piece is one fourth.",
    "Explain one fourth to Kai.",
    "Start with “One fourth is” and tell Kai how many equal parts there are.",
  ],
] as const;
const phrases = ["equal parts.", "One fourth is", "one of four"];
const friends = ["Ari", "Kai", "Jo", "Sam"];
function Lesson({ leave }: { leave: () => void }) {
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState<number[]>([]);
  const [message, setMessage] = useState("");
  const [hint, setHint] = useState(false);
  const [rest, setRest] = useState<"break" | "adult" | null>(null);
  const [right, setRight] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const focus = () => requestAnimationFrame(() => heading.current?.focus());
  const reset = () => {
    setChoice([]);
    setMessage("");
    setHint(false);
    setRight(false);
  };
  const pick = (i: number, multi = false) => {
    setMessage("");
    setChoice((prev) => (!multi ? [i] : prev.includes(i) ? prev.filter((n) => n !== i) : [...prev, i]));
  };
  const share = step === 1 || step === 3;
  const parts = step < 2 ? 2 : 4;
  const beat = beats[step] ?? beats[5];
  const check = () => {
    if (right) {
      reset();
      setStep(step + 1);
      focus();
      return;
    }
    const ok = share
      ? choice.length === parts
      : step === 5
        ? choice.join() === "1,2,0"
        : choice[0] === (step === 4 ? 1 : parts);
    setRight(ok);
    setMessage(
      ok
        ? [
            "You made two equal halves.",
            "Ari and Kai each have one half.",
            "Four equal pieces make one whole.",
            "Everyone has one fourth.",
            "One fourth is the first mark after zero.",
            "One fourth is one of four equal parts.",
          ][step]!
        : "Take another look. Try a different choice or ask for a hint.",
    );
  };
  if (rest || step === 6)
    return (
      <div className={s.pause}>
        <h2 ref={heading} tabIndex={-1}>
          {rest === "adult"
            ? "What this lesson shows"
            : rest
              ? "Take a break"
              : "You shared a sandwich!"}
        </h2>
        <p>
          {rest === "adult"
            ? "This example checks whether a learner can make equal shares, place one fourth on a number line and explain what it means. Responses stay in this activity and disappear when you leave."
            : rest
              ? "Come back when you feel ready. Your choices are here."
              : "One fourth means one of four equal parts. What else could you share four ways?"}
        </p>
        <button
          className={s.next}
          onClick={() => {
            if (!rest) {
              reset();
              setStep(0);
            }
            setRest(null);
            focus();
          }}
        >
          {rest ? "Continue lesson" : "Try again"}
        </button>
        <button onClick={leave}>Leave lesson</button>
      </div>
    );
  const options = share
    ? friends.slice(0, parts)
    : step === 4
      ? ["0", "¼", "½", "¾", "1"]
      : step === 5
        ? phrases
        : ["2 parts", "3 parts", "4 parts"];
  return (
    <>
      <div className={s.teacher}>
        <strong>Nova · Math</strong>
        <button
          onClick={() => {
            setRest("adult");
            focus();
          }}
        >
          Adult view
        </button>
      </div>
      <ol>
        {beats.map(([label], i) => (
          <li key={label} aria-current={i === step ? "step" : undefined}>
            <b>{i + 1}</b>
            <span>{label}</span>
          </li>
        ))}
      </ol>
      <div className={s.stage}>
        <aside>
          <Image unoptimized alt="Nova" src="/gate3/family/nova.webp" width={130} height={130} />
          <p>{beat[1]}</p>
        </aside>
        <section>
          <h2 tabIndex={-1} ref={heading}>
            {beat[2]}
          </h2>
          {step < 4 && (
            <div className={s.food}>
              <Image
                alt={
                  share
                    ? parts + " equal pieces"
                    : choice.length
                      ? choice[0] + " equal pieces"
                      : "One whole sandwich"
                }
                src={"/gate3/lunch-" + (share ? parts : (choice[0] ?? 1)) + ".svg"}
                unoptimized
                width={536}
                height={142}
              />
            </div>
          )}
          {step === 5 && (
            <p aria-live="polite">
              {choice.map((i) => phrases[i]).join(" ") || "Choose the words in order."}
            </p>
          )}
          <div className={step === 4 ? s.line : s.choices}>
            {options.map((v, i) => {
              const n = !share && step < 4 ? i + 2 : i;
              return (
                <button
                  key={v}
                  disabled={right}
                  aria-pressed={choice.includes(n)}
                  onClick={() => pick(n, share || step === 5)}
                >
                  {v}
                  {share && choice.includes(n) ? " ✓" : ""}
                </button>
              );
            })}
          </div>
          <div role="status">
            {share && !message && <p>{parts - choice.length} pieces left</p>}
            {message && <p>{message}</p>}
            {hint && !right && <p>{beat[3]}</p>}
          </div>
          <button onClick={reset}>
            <RotateCcw size={16} aria-hidden /> Reset
          </button>
        </section>
      </div>
      <div className={s.bottom}>
        <button
          onClick={() => {
            setRest("break");
            focus();
          }}
        >
          <Pause size={17} aria-hidden /> I need a break
        </button>
        <button disabled={right} aria-pressed={hint} onClick={() => setHint(!hint)}>
          <CircleHelp size={17} aria-hidden /> Hint
        </button>
        <button className={s.next} onClick={check} disabled={!choice.length}>
          {right ? (step === 5 ? "Finish" : "Next") : "Check"}
        </button>
      </div>
    </>
  );
}

export default function LessonButton({
  children = "Try a lesson",
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  const locale = useLocale();
  const preview = useTranslations("marketing.watchDemo")("preview");
  const previewId = useId();
  const modal = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(false);
  function close() {
    modal.current?.close();
  }
  return (
    <>
      <button
        className={className || s.launch}
        type="button"
        aria-haspopup="dialog"
        aria-describedby={previewId}
        onClick={() => {
          setActive(true);
          modal.current?.showModal();
        }}
      >
        {children}<bdi aria-hidden="true" lang={locale}> ({preview})</bdi>
      </button>
      <dialog
        ref={modal}
        className={s.modal}
        lang="en"
        dir="ltr"
        aria-label="Share a sandwich with Nova"
        aria-describedby={previewId}
        onClose={() => setActive(false)}
      >
        <div className={s.top}>
          <button onClick={close}>
            <ArrowLeft size={18} aria-hidden /> Leave lesson
          </button>
          <div>
            <bdi id={previewId} lang={locale}>{preview}</bdi> · <span>English lesson</span>
          </div>
        </div>
        {active && <Lesson leave={close} />}
      </dialog>
    </>
  );
}
