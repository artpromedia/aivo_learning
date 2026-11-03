import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { NovaMathWorkbenchNative } from "../../components/stage/band/NovaMathWorkbenchNative";
import { NOVA_EXEMPLARS } from "@aivo/content-pack/nova-exemplars";

jest.mock("@mobile/i18n",()=>({useLocale:()=>({locale:"en"}),useTranslations:()=> (key:string)=>key}));
jest.mock("@mobile/components/SwitchScan",()=>({ScanTarget:({children}:{children:React.ReactNode})=>children}));
jest.mock("expo-speech",()=>({speak:jest.fn(),stop:jest.fn()}));

it("thins elapsed-ruler labels at a narrow measured width and retains every tick",()=>{
  const fixture=NOVA_EXEMPLARS.find(x=>x.id==="measure-elapsed")!;
  const screen=render(<NovaMathWorkbenchNative activity={fixture.activity} register="g35" onSubmit={jest.fn()}/>);
  fireEvent(screen.getByTestId("nova-elapsed-ruler"),"layout",{nativeEvent:{layout:{width:280,height:180,x:0,y:0}}});
  expect(screen.getAllByTestId(/^elapsed-tick-mark-/)).toHaveLength(11);
  expect(screen.getAllByTestId(/^elapsed-tick-label-/)).toHaveLength(6);
  for(const index of [0,2,4,6,8,10])expect(screen.getByTestId(`elapsed-tick-label-${index}`)).toBeTruthy();
  expect(screen.getByLabelText("0, 18, 36, 54, 72, 90, 108, 126, 144, 162, 180")).toBeTruthy();
});
