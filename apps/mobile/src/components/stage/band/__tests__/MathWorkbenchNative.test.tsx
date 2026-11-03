import { fireEvent, render } from "@testing-library/react-native";
import { createP3Scene, P3_MODES } from "../../../../../../../packages/content-pack/src/scenes/math-workbenches";
import { MathWorkbenchNative } from "../MathWorkbenchNative";
import { NATIVE_TOKENS } from "@aivo/design-tokens";

describe("P3 native workbench",()=>{
  it("keeps answer and reasoning labels visible and associated with their fields",()=>{
    const scene=createP3Scene("ratio","6-8",key=>key);
    if(scene.bandActivity?.kind!=="mathlab") throw new Error("fixture");
    const ui=render(<MathWorkbenchNative activity={scene.bandActivity} register="g68" prompt={scene.prompt} onSubmit={jest.fn()}/>);
    const answerLabel=ui.getByText("Answer (round to 3 decimal places)");
    expect(ui.getByTestId("math-answer").props.accessibilityLabelledBy).toBe(answerLabel.props.nativeID);
    const noteLabel=ui.getByText("Keep your reasoning here");
    expect(ui.getByLabelText("Keep your reasoning here").props.accessibilityLabelledBy).toBe(noteLabel.props.nativeID);
  });
  it("does not describe the unused triangle dimension as a measurement",()=>{
    const scene=createP3Scene("geometry","6-8",key=>key);
    if(scene.bandActivity?.kind!=="mathlab") throw new Error("fixture");
    const ui=render(<MathWorkbenchNative activity={scene.bandActivity} register="g68" prompt={scene.prompt} onSubmit={jest.fn()}/>);
    expect(ui.getByText("Right triangle: 3 × 4")).toBeTruthy();
    expect(ui.getByRole("image").props.accessibilityLabel).not.toContain("3: 3, 1");
  });
  it("describes the exact function family and targets without relying on a visual graph",()=>{
    const scene=createP3Scene("function","9-12",key=>key);
    if(scene.bandActivity?.kind!=="mathlab") throw new Error("fixture");
    const ui=render(<MathWorkbenchNative activity={scene.bandActivity} register="g912" prompt={scene.prompt} onSubmit={jest.fn()}/>);
    expect(ui.getAllByText(/f\(u\) = u²/).length).toBeGreaterThan(0);
    expect(ui.getByRole("image").props.accessibilityLabel).toContain("Target points");
  });
  for(const register of ["prek2","g35","g68","g912"] as const) for(const mode of P3_MODES){
    it(`renders ${mode} in age register ${register}`,()=>{
      const scene=createP3Scene(mode,register==="g912"?"9-12":"6-8",key=>key);
      if(scene.bandActivity?.kind!=="mathlab") throw new Error("fixture");
      const submit=jest.fn();
      const ui=render(<MathWorkbenchNative activity={scene.bandActivity} register={register} prompt={scene.prompt} onSubmit={submit}/>);
      expect(ui.getByTestId("math-submit").props.style.minHeight).toBe(NATIVE_TOKENS.register[register].target);
      expect(ui.getByTestId("workbench-frame-native")).toBeTruthy();
    });
  }
  it("retains work over break/resume and submits numeric evidence, not a verdict",()=>{
    const scene=createP3Scene("ratio","6-8",key=>key);
    if(scene.bandActivity?.kind!=="mathlab") throw new Error("fixture");
    const submit=jest.fn();
    const ui=render(<MathWorkbenchNative activity={scene.bandActivity} register="g68" prompt={scene.prompt} onSubmit={submit}/>);
    fireEvent.changeText(ui.getByTestId("math-answer"),"12");
    fireEvent.press(ui.getByTestId("math-break"));
    expect(ui.queryByTestId("math-answer")).toBeNull();
    fireEvent.press(ui.getByTestId("math-break"));
    expect(ui.getByTestId("math-answer").props.value).toBe("12");
    fireEvent.press(ui.getByTestId("math-submit"));
    expect(submit).toHaveBeenCalledWith({values:{value:12}});
  });
  it("preserves invalid proof work for engine feedback and supports undo",()=>{
    const scene=createP3Scene("proof","9-12",key=>key);
    if(scene.bandActivity?.kind!=="mathlab") throw new Error("fixture");
    const submit=jest.fn();
    const ui=render(<MathWorkbenchNative activity={scene.bandActivity} register="g912" prompt={scene.prompt} onSubmit={submit}/>);
    fireEvent.press(ui.getByTestId("math-conclusion"));
    fireEvent.press(ui.getByTestId("math-submit"));
    expect(submit).toHaveBeenLastCalledWith({values:{},proofSteps:["conclusion"]});
    fireEvent.press(ui.getByTestId("math-undo"));
    expect(ui.getByTestId("math-submit").props.accessibilityState.disabled).toBe(true);
  });
});
