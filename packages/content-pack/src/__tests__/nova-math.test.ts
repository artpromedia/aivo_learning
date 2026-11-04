import { describe, it, expect } from "vitest";
import { NOVA_EXEMPLARS, novaExemplarScene } from "../nova-exemplars.js";
import { createNovaDraft, novaReduce, novaResponse, novaFractionCorrect, novaMathActivitySchema } from "../nova-math.js";
import { labelStride, shouldShowLabel } from "../nova-diagram.js";
import { novaBoard } from "../nova-board.js";
import { projectSceneForClient } from "../scene-client.js";
import { evaluateSceneAnswer } from "../scene-answer.js";

const copy={prompt:"Synthetic task",recovery:"Keep your work",complete:"Done"};
describe("Nova mathematical contracts",()=>{
  it("thins crowded ruler labels while retaining both endpoints",()=>{
    const stride=labelStride(320,11,32);
    expect(stride).toBeGreaterThanOrEqual(2);
    expect(labelStride(480,11,32)).toBe(1);
    expect(Array.from({length:11},(_,index)=>index).filter(index=>shouldShowLabel(index,11,stride))).toEqual([0,2,4,6,8,10]);
  });
  it.each(NOVA_EXEMPLARS)("validates and projects $id without keys",fixture=>{
    const scene=novaExemplarScene(fixture,copy);
    const wire=projectSceneForClient(scene);
    expect(wire.answer).toEqual({kind:"values"});
    expect(wire).not.toHaveProperty("win");
    expect(JSON.stringify(wire)).not.toContain('"expected"');
    const board=novaBoard(fixture.activity.model,createNovaDraft(fixture.activity.model));
    if(fixture.id==="count-peek") { expect(board.panels).toHaveLength(0); expect(board.actions[0].id).toBe("peek"); }
    else expect(board.panels.length).toBeGreaterThan(0);
    if(!["bond","place"].includes(fixture.activity.model.tool)) expect(evaluateSceneAnswer(scene,{values:fixture.expected})).toBe("correct");
  });
  it("tags once, untags, and never accepts off-board cell IDs",()=>{
    const model=NOVA_EXEMPLARS[0].activity.model;
    let draft=createNovaDraft(model);
    draft=novaReduce(model,draft,{type:"cell",index:0});
    expect(novaResponse(model,draft).values.tagged).toBe(1);
    draft=novaReduce(model,draft,{type:"cell",index:0});
    expect(novaResponse(model,draft).values.tagged).toBe(0);
    expect(novaReduce(model,draft,{type:"cell",index:20})).toBe(draft);
  });
  it("keeps peek learner controlled, never timed",()=>{
    const model=NOVA_EXEMPLARS[1].activity.model, draft=createNovaDraft(model);
    expect(novaBoard(model,draft).panels).toHaveLength(0);
    expect(novaBoard(model,novaReduce(model,draft,{type:"peek"})).panels).toHaveLength(1);
  });
  it("uses select then place and allows re-sorting without losing other items",()=>{
    const model=NOVA_EXEMPLARS.find(x=>x.id==="shape-sort")!.activity.model;
    let draft=createNovaDraft(model);
    expect(novaReduce(model,draft,{type:"place",target:0})).toBe(draft);
    for(const [index,target] of [[0,0],[1,1],[0,2]]) {
      draft=novaReduce(model,draft,{type:"select",index});
      draft=novaReduce(model,draft,{type:"place",target});
    }
    expect(draft.placements).toEqual({"0":2,"1":1});
    expect(draft.selected).toBeNull();
  });
  it("preserves value through regroup/unbundle and rejects impossible exchanges",()=>{
    const model=NOVA_EXEMPLARS.find(x=>x.id==="base-ten")!.activity.model;
    let draft=createNovaDraft(model);
    expect(novaReduce(model,draft,{type:"exchange",power:0,direction:1})).toBe(draft);
    draft=novaReduce(model,draft,{type:"value",key:"p0",value:13});
    draft=novaReduce(model,draft,{type:"exchange",power:0,direction:1});
    expect(draft.values).toEqual({p0:3,p1:1});
    expect(novaResponse(model,draft).values.total).toBe(13);
    expect(novaReduce(model,draft,{type:"exchange",power:0,direction:-1}).values).toEqual({p0:13,p1:0});
    const fixture=NOVA_EXEMPLARS.find(x=>x.id==="base-ten")!;
    expect(evaluateSceneAnswer(novaExemplarScene(fixture,copy),{values:draft.values})).toBe("correct");
    expect(evaluateSceneAnswer(novaExemplarScene(fixture,copy),{values:{total:13,p0:0,p1:0}})).toBe("incorrect");
  });
  it.each([[1,2,2,4,true],[2,4,1,2,true],[5,4,10,8,true],[1,2,1,0,false],[1,2,1.5,3,false],[1,2,0,2,false],[1,2,Infinity,2,false],[1,2,2,-4,false]])("checks equivalence %s/%s against %s/%s",(a,b,c,d,expected)=>{
    expect(novaFractionCorrect({numerator:Number(a),denominator:Number(b)},{numerator:Number(c),denominator:Number(d)})).toBe(expected);
  });
  it("accepts multiple part-whole partitions but never a forged computed sum",()=>{
    const fixture=NOVA_EXEMPLARS.find(x=>x.id==="number-bond")!,scene=novaExemplarScene(fixture,copy);
    expect(evaluateSceneAnswer(scene,{values:{left:2,right:3}})).toBe("correct");
    expect(evaluateSceneAnswer(scene,{values:{left:4,right:1}})).toBe("correct");
    expect(evaluateSceneAnswer(scene,{values:{sum:5}})).toBe("incorrect");
    expect(evaluateSceneAnswer(scene,{values:{left:-1,right:6}})).toBe("incorrect");
  });
  it("rejects invalid authored geometry and unsupported fields",()=>{
    expect(novaMathActivitySchema.safeParse({kind:"novaMath",density:"g35",model:{tool:"line",view:"open",start:5,end:1,step:1,from:3}}).success).toBe(false);
    const fixture=NOVA_EXEMPLARS[0];
    expect(novaMathActivitySchema.safeParse({...fixture.activity,correct:5}).success).toBe(false);
  });
});
