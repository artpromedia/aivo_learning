import { describe, expect, it } from "vitest";
import { createP3Scene, P3_MODES } from "../scenes/math-workbenches.js";
import { evaluateSceneAnswer } from "../scene-answer.js";
import { projectSceneForClient } from "../scene-client.js";
import { sceneSpecSchema } from "../scene-spec.js";
import { canonicalProofOrder, functionValue, geometryDimensions, geometryMeasure, initialMathWork, mathRows, notationText, probabilityTrials, rounded, sampleFunction, summarizeData, validProofGraph, validProofOrder } from "../math-workbench.js";

const copy=(key:string)=>key;
describe("P3 validated math exemplars",()=>{
  for(const band of ["6-8","9-12"] as const) for(const mode of P3_MODES) {
    it(`validates and scores ${mode} ${band} on the engine, with no client answer keys`,()=>{
      const scene=createP3Scene(mode,band,copy);
      expect(scene.answer.kind).toBe("values");
      if(scene.answer.kind!=="values") return;
      const response={values:scene.answer.expected,...(scene.answer.proofGraph?{proofSteps:canonicalProofOrder(scene.answer.proofGraph)}:{})};
      expect(evaluateSceneAnswer(scene,response)).toBe("correct");
      expect(evaluateSceneAnswer(scene,{values:{value:-999}})).toBe("incorrect");
      const client=projectSceneForClient(scene);
      expect(JSON.stringify(client.answer)).not.toContain("expected");
      expect(JSON.stringify(client.answer)).not.toContain("proofGraph");
      expect(client.bandActivity?.kind).toBe("mathlab");
    });
  }
  it("rejects cyclic and unknown proof prerequisites and out of order or duplicate responses",()=>{
    const graph={nodes:[{id:"a",requires:[]},{id:"b",requires:["a"]}],goals:["b"]};
    expect(validProofGraph(graph)).toBe(true);
    expect(validProofOrder(graph,["a","b"])).toBe(true);
    for(const steps of [["b","a"],["a","a","b"],["a"],["unknown","b"]]) expect(validProofOrder(graph,steps)).toBe(false);
    expect(validProofGraph({...graph,nodes:[{id:"a",requires:["b"]},{id:"b",requires:["a"]}]})).toBe(false);
    expect(validProofGraph({...graph,goals:["missing"]})).toBe(false);
  });
  it("rejects contradictory models rather than repairing generated content",()=>{
    const scene=createP3Scene("probability","6-8",copy);
    expect(sceneSpecSchema.safeParse({...scene,bandActivity:{kind:"mathlab",calculator:"allowed",precision:3,model:{mode:"probability",outcomes:2,favourable:3,seed:1}}}).success).toBe(false);
    const equation=createP3Scene("equation","6-8",copy);
    expect(sceneSpecSchema.safeParse({...equation,bandActivity:{kind:"mathlab",calculator:"allowed",precision:3,model:{mode:"equation",leftCoefficient:2,leftConstant:3,rightCoefficient:2,rightConstant:3}}}).success).toBe(false);
  });
  it("requires three points for quadratic and preserves legacy two-point linear scenes",()=>{
    const scene=createP3Scene("function","9-12",copy);
    expect(sceneSpecSchema.safeParse({...scene,bandActivity:{kind:"funcgraph",family:"quadratic",points:[[0,0],[1,1]]}}).success).toBe(false);
    expect(sceneSpecSchema.safeParse({...scene,bandActivity:{kind:"funcgraph",points:[[0,0],[1,1]]}}).success).toBe(true);
  });
});
describe("dependency-free math models",()=>{
  it.each([["rightTriangle",[3,4]],["circle",[3]],["cylinder",[3,4]],["prism",[3,4,1]]] as const)("describes only meaningful %s dimensions",(shape,expected)=>{
    const model={mode:"geometry" as const,shape,dimensions:[3,4,1] as [number,number,number]};
    expect(geometryDimensions(model)).toEqual(expected);
    expect(mathRows(model,{}).map(row=>row.y)).toEqual(expected);
  });
  it.each([["linear",2,2],["quadratic",2,4],["cubic",2,8],["absolute",-2,2],["exponential",3,8],["logarithmic",8,3],["rational",2,0.5],["sine",0,0],["cosine",0,1]] as const)("evaluates %s",(family,x,y)=>expect(functionValue(family,x)).toBeCloseTo(y));
  it("does not draw across undefined logarithm and rational domains",()=>{
    expect(functionValue("logarithmic",-1)).toBeNull();
    expect(functionValue("rational",0)).toBeNull();
    expect(sampleFunction("rational",1,1,0,0).find(p=>p.x===0)?.y).toBeNull();
  });
  it("summarizes unsorted distributions using median-of-halves quartiles",()=>{
    expect(summarizeData([8,2,3,3,4])).toEqual({mean:4,median:3,mad:1.6,min:2,q1:2.5,q3:6,max:8});
    expect(summarizeData([1,2]).median).toBe(1.5);
  });
  it("replays explicit probability trials deterministically and bounds the work",()=>{
    const first=probabilityTrials(6,7,5);
    expect(probabilityTrials(6,7,6).slice(0,5)).toEqual(first);
    expect(first.every(n=>n>=1&&n<=6)).toBe(true);
    expect(probabilityTrials(6,7,9000)).toHaveLength(1000);
    expect(probabilityTrials(6,7,0)).toEqual([]);
  });
  it("measures geometry and links equations without grading on the client",()=>{
    expect(geometryMeasure({mode:"geometry",shape:"rightTriangle",dimensions:[3,4,1]}).value).toBe(5);
    expect(geometryMeasure({mode:"geometry",shape:"prism",dimensions:[2,3,4]})).toEqual({value:24,surface:52});
    const model={mode:"equation" as const,leftCoefficient:2,leftConstant:3,rightCoefficient:1,rightConstant:7};
    expect(mathRows(model,{x:4}).map(row=>row.y)).toEqual([11,11]);
    expect(initialMathWork(model)).toEqual({x:0});
    expect(rounded(1/3,3)).toBe(0.333);
  });
  it("keeps notation structured instead of evaluating arbitrary learner strings",()=>{
    expect(notationText({kind:"fraction",first:1,second:2})).toBe("(1) / (2)");
    expect(notationText({kind:"root",first:9,second:2})).toBe("√(9)");
  });
});
