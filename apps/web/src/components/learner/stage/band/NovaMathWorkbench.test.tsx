// @vitest-environment jsdom
import * as React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NOVA_EXEMPLARS, novaExemplarScene } from "@aivo/content-pack/gallery";
import { evaluateSceneAnswer } from "@aivo/content-pack/scene-answer";
import { createNovaDraft } from "@aivo/content-pack/nova-math";
import { NovaMathWorkbench } from "./NovaMathWorkbench";

vi.mock("next-intl",()=>({useLocale:()=>"en",useTranslations:()=> (key:string,values?:Record<string,unknown>)=>key+(values?.index?` ${values.index}`:"")}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
describe("Nova keyboard and tap alternatives",()=>{
  it("thins elapsed-ruler labels at the measured width and retains every tick and accessible value",()=>{
    class ResizeObserverMock {
      constructor(private callback:ResizeObserverCallback) {}
      observe() { this.callback([{contentRect:{width:280}} as ResizeObserverEntry],this as unknown as ResizeObserver); }
      disconnect() {}
      unobserve() {}
    }
    vi.stubGlobal("ResizeObserver",ResizeObserverMock);
    const fixture=NOVA_EXEMPLARS.find(x=>x.id==="measure-elapsed")!;
    render(<NovaMathWorkbench activity={fixture.activity} register="g35" onSubmit={vi.fn()}/>);
    expect(screen.getAllByTestId(/^elapsed-tick-mark-/)).toHaveLength(11);
    expect(screen.getAllByTestId(/^elapsed-tick-label-/).map(node=>node.textContent)).toEqual(["0","36","72","108","144","180"]);
    expect(screen.getAllByRole("listitem").map(node=>node.textContent)).toEqual(["0","18","36","54","72","90","108","126","144","162","180"]);
  });
  it("counts with keyboard only, retains work after check, and untags",async()=>{
    const user=userEvent.setup(),submit=vi.fn(),fixture=NOVA_EXEMPLARS[0];
    render(<NovaMathWorkbench activity={fixture.activity} register="prek2" onSubmit={submit}/>);
    const first=screen.getByRole("button",{name:"cell 1"});
    first.focus();await user.keyboard("{Enter}");
    await user.click(screen.getByRole("button",{name:"check"}));
    expect(submit).toHaveBeenLastCalledWith({values:{tagged:1}});
    expect(first.getAttribute("aria-pressed")).toBe("true");
    await user.click(first);await user.click(screen.getByRole("button",{name:"check"}));
    expect(submit).toHaveBeenLastCalledWith({values:{tagged:0}});
  });
  it("sorts using select then place with native button semantics and no drag",async()=>{
    const user=userEvent.setup(),submit=vi.fn(),fixture=NOVA_EXEMPLARS.find(x=>x.id==="shape-sort")!;
    render(<NovaMathWorkbench activity={fixture.activity} register="g35" onSubmit={submit}/>);
    await user.click(screen.getAllByRole("button",{name:"shapes.circle"})[0]);
    await user.click(screen.getByRole("button",{name:"bin 1"}));
    await user.click(screen.getByRole("button",{name:"check"}));
    expect(submit).toHaveBeenLastCalledWith({values:{item0:0}});
  });
  it("submits a fraction equivalent to the target through the engine",async()=>{
    const user=userEvent.setup(),submit=vi.fn(),fixture=NOVA_EXEMPLARS.find(x=>x.id==="fraction-strip")!;
    render(<NovaMathWorkbench activity={fixture.activity} register="g35" onSubmit={submit}/>);
    const numerator=screen.getByRole("textbox",{name:"fields.numerator"}),denominator=screen.getByRole("textbox",{name:"fields.denominator"});
    await user.clear(numerator);await user.type(numerator,"2");
    await user.clear(denominator);await user.type(denominator,"4");
    await user.click(screen.getByRole("button",{name:"check"}));
    const response=submit.mock.calls[0][0];
    expect(evaluateSceneAnswer(novaExemplarScene(fixture,{prompt:"Synthetic",recovery:"Keep it",complete:"Done"}),response)).toBe("correct");
  });
  it("restores an explicit draft and prevents submission while unavailable",()=>{
    const fixture=NOVA_EXEMPLARS[0],draft={...createNovaDraft(fixture.activity.model),cells:[0,1]};
    const submit=vi.fn();
    render(<NovaMathWorkbench activity={fixture.activity} register="g35" disabled initialDraft={draft} onSubmit={submit}/>);
    expect(screen.getByRole("button",{name:"cell 1"}).getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByRole("button",{name:"check"}) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("region",{name:"panels.objects"}).tabIndex).toBe(0);
    expect(submit).not.toHaveBeenCalled();
  });
  it("offers learner-controlled partner scanning without a timer",async()=>{
    const user=userEvent.setup(),submit=vi.fn();
    render(<NovaMathWorkbench activity={NOVA_EXEMPLARS[0].activity} register="prek2" level="NON_VERBAL" onSubmit={submit}/>);
    await user.click(screen.getByRole("button",{name:"nextChoice"}));
    await user.click(screen.getByRole("button",{name:"selectChoice"}));
    await user.click(screen.getByRole("button",{name:"check"}));
    expect(submit).toHaveBeenLastCalledWith({values:{tagged:1}});
  });
});
