// @vitest-environment jsdom
import * as React from "react";
import { afterEach,describe,expect,it,vi } from "vitest";
import { cleanup,fireEvent,render,screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { createP3Scene, P3_MODES } from "@aivo/content-pack/gallery";
import { MathWorkbench } from "./MathWorkbench";
import ar from "../../../../../messages/ar.json";
import en from "../../../../../messages/en.json";
import de from "../../../../../messages/de.json";
import es from "../../../../../messages/es.json";
import fr from "../../../../../messages/fr.json";
import hi from "../../../../../messages/hi.json";
import ja from "../../../../../messages/ja.json";
import ko from "../../../../../messages/ko.json";
import pt from "../../../../../messages/pt.json";
import zh from "../../../../../messages/zh.json";

const CANONICAL_CATALOGS = { ar, de, en, es, fr, hi, ja, ko, pt, zh };

afterEach(cleanup);
function mount(mode:typeof P3_MODES[number],locale="en",locked=false){
  const scene=createP3Scene(mode,"9-12",key=>key);
  if(scene.bandActivity?.kind!=="mathlab") throw new Error("fixture");
  const submit=vi.fn();
  const catalog = locale === "de" ? de : en;
  const messages = {
    learner: { lesson: { stage: { kit: catalog.learner.lesson.stage.kit } } },
    learningPatterns: { p3: catalog.learningPatterns.p3 },
  };
  render(<NextIntlClientProvider locale={locale} messages={messages}><MathWorkbench activity={scene.bandActivity} register="g912" prompt={scene.prompt} locked={locked} onSubmit={submit}/></NextIntlClientProvider>);
  return submit;
}
describe("P3 workbench interactions",()=>{
  it("does not serve gallery worked-example copy before a charged production hint",()=>{
    mount("geometry");
    expect(screen.queryByText("3² + 4² = 5²")).toBeNull();
  });
  it.each(P3_MODES)("renders %s with an accessible work area",mode=>{
    mount(mode);
    expect(screen.getAllByRole("region").length).toBeGreaterThan(0);
    expect(screen.getByRole("button",{name:"Send for checking"})).toBeTruthy();
  });
  it("retains numeric work and reasoning over a break",()=>{
    const submit=mount("ratio");
    fireEvent.change(screen.getByLabelText(/Answer \(round/),{target:{value:"12"}});
    fireEvent.change(screen.getByLabelText("Keep your reasoning here"),{target:{value:"scaled"}});
    fireEvent.click(screen.getByRole("button",{name:"Take a break"}));
    expect(screen.queryByLabelText(/Answer \(round/)).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"Resume"}));
    expect((screen.getByLabelText("Keep your reasoning here") as HTMLTextAreaElement).value).toBe("scaled");
    fireEvent.click(screen.getByRole("button",{name:"Send for checking"}));
    expect(submit).toHaveBeenCalledWith({values:{value:12}});
    expect(screen.getByText("Not checked yet.")).toBeTruthy();
  });
  it("parses decimal commas and Arabic digits without doing client correctness",()=>{
    const submit=mount("probability","de");
    fireEvent.change(screen.getByLabelText(/Antwort/),{target:{value:"0,333"}});
    fireEvent.click(screen.getByRole("button",{name:"Zur Prüfung senden"}));
    expect(submit).toHaveBeenCalledWith({values:{value:0.333}});
  });
  it("submits proof order, never local correct flags",()=>{
    const submit=mount("proof");
    for(const label of ["proofGiven","proofSide","proofConclusion"]) fireEvent.click(screen.getByRole("button",{name:new RegExp(label)}));
    fireEvent.click(screen.getByRole("button",{name:"Send for checking"}));
    expect(submit).toHaveBeenCalledWith({values:{},proofSteps:["given","side","conclusion"]});
  });
  it("locks scored input while awaiting a server response",()=>{
    const submit=mount("ratio","en",true);
    fireEvent.click(screen.getByRole("button",{name:"Send for checking"}));
    expect(submit).not.toHaveBeenCalled();
  });
  it("keeps canonical P3 catalog keys aligned across ten locales",()=>{
    const keys=Object.keys(CANONICAL_CATALOGS.en.learningPatterns.p3);
    expect(Object.keys(CANONICAL_CATALOGS)).toHaveLength(10);
    for(const catalog of Object.values(CANONICAL_CATALOGS)) expect(Object.keys(catalog.learningPatterns.p3)).toEqual(keys);
  });
});
