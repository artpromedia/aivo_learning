import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { NovaMathWorkbenchNative } from "./NovaMathWorkbenchNative";
import { NOVA_EXEMPLARS } from "@aivo/content-pack/nova-exemplars";

jest.mock("@mobile/i18n",()=>({useLocale:()=>({locale:"en"}),useTranslations:()=> (key:string,values?:Record<string,unknown>)=>key+(values?.index?` ${values.index}`:"")}));
jest.mock("@mobile/components/SwitchScan",()=>({ScanTarget:({children}:{children:React.ReactNode})=>children}));
jest.mock("expo-speech",()=>({speak:jest.fn(),stop:jest.fn()}));
describe("Nova native tap workbench",()=>{
  it("selects objects and retains them after an unverified check",()=>{
    const submit=jest.fn(),fixture=NOVA_EXEMPLARS[0];
    const screen=render(<NovaMathWorkbenchNative activity={fixture.activity} register="prek2" onSubmit={submit}/>);
    fireEvent.press(screen.getByLabelText("cell 1"));
    fireEvent.press(screen.getByTestId("nova-check"));
    expect(submit).toHaveBeenCalledWith({values:{tagged:1}});
    fireEvent.press(screen.getByLabelText("cell 1"));
    fireEvent.press(screen.getByTestId("nova-check"));
    expect(submit).toHaveBeenLastCalledWith({values:{tagged:0}});
  });
  it("uses select then place rather than requiring drag",()=>{
    const submit=jest.fn(),fixture=NOVA_EXEMPLARS.find(x=>x.id==="shape-sort")!;
    const screen=render(<NovaMathWorkbenchNative activity={fixture.activity} register="g35" onSubmit={submit}/>);
    fireEvent.press(screen.getAllByLabelText("shapes.circle")[0]);
    fireEvent.press(screen.getByLabelText("bin 1"));
    fireEvent.press(screen.getByTestId("nova-check"));
    expect(submit).toHaveBeenCalledWith({values:{item0:0}});
  });
});
