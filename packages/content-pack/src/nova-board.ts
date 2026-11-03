import { type NovaMathModel, type NovaDraft, type NovaAction } from "./nova-math.js";

export type NovaLabel = { key: string; values?: Record<string, number | string> };
export type NovaCell = { label: NovaLabel; text: string; active?: boolean; action?: NovaAction; shape?: "circle" | "square" | "triangle" };
export type NovaPanel = { id: string; label: NovaLabel; columns: number; cells: NovaCell[]; kind?: "strip" | "bars" | "clock" | "ruler"; amount?: number };
export type NovaField = { key: string; label: NovaLabel; min: number; max: number; step: number; value: number };
export type NovaBoard = { panels: NovaPanel[]; fields: NovaField[]; actions: { id: string; label: NovaLabel; action: NovaAction; disabled?: boolean }[]; summary: NovaLabel };
export function novaBoard(model: NovaMathModel, draft: NovaDraft): NovaBoard {
  const panels: NovaPanel[] = [], fields: NovaField[] = [], actions: NovaBoard["actions"] = [];
  const label = (key: string, values?: NovaLabel["values"]): NovaLabel => ({ key, values });
  const field = (key: string, min = 0, max = 100, step = 1, value = draft.values[key] ?? 0, name = key) => fields.push({ key, label: label(`fields.${name}`), min, max, step, value });
  const panel = (id: string, cells: NovaCell[], columns = 5, kind?: NovaPanel["kind"], amount?: number) => panels.push({ id, label: label(`panels.${id}`), cells, columns, kind, amount });
  const toggleCell = (index: number, text = "●", active = draft.cells.includes(index)): NovaCell => ({ text, active, label: label("cell", { index: index + 1 }), action: { type: "cell", index } });
  switch (model.tool) {
    case "count": {
      const frame = model.view === "ten-frame" || model.view === "double-frame";
      actions.push({ id: "peek", label: label(draft.peek ? "hide" : "peek"), action: { type: "peek" } });
      if (model.view !== "peek" || draft.peek) panel("objects", Array.from({ length: model.quantity }, (_, i) => model.view==="peek" ? {text:"●",label:label("cell",{index:i+1})} : toggleCell(i)), Math.min(5, model.quantity));
      if (model.view==="peek") field("tagged",0,20,1,draft.values.tagged ?? 0,"answer");
      if (frame) panel("frame", Array.from({ length: model.view === "double-frame" ? 20 : 10 }, (_, i) => toggleCell(i, draft.cells.includes(i) ? "●" : "○")), 5);
      break;
    }
    case "line": {
      const count = Math.min(21, Math.round((model.end - model.start) / model.step) + 1);
      panel("line", Array.from({ length: count }, (_, i) => { const n = Number((model.start + i * model.step).toFixed(4)); return { text: String(n), label: label("position", { value: n }), active: draft.values.position === n, action: { type: "value", key: "position", value: n } }; }), 5, "ruler");
      field("position", model.start, model.end, model.step, draft.values.position ?? model.from);
      field("jump", -(model.end-model.start), model.end-model.start, model.step, draft.values.jump ?? model.step);
      actions.push({ id: "hop", label: label("hop"), action: { type: "value", key: "position", value: Math.max(model.start, Math.min(model.end, (draft.values.position ?? model.from) + (draft.values.jump ?? model.step))) } });
      break;
    }
    case "bond": {
      for (const key of ["left", "right"]) { field(key, 0, model.total); panel(key, Array.from({ length: draft.values[key] ?? 0 }, (_, i) => ({ text: "●", label: label("cell", { index: i + 1 }) }))); }
      panel("whole", [{ text: String(model.total), label: label("whole", { value: model.total }) }], 1);
      break;
    }
    case "place": {
      panel("whole",[{text:String(model.quantity),label:label("whole",{value:model.quantity})}],1);
      for (let p = model.maxPower; p >= model.minPower; p--) {
        const key = `p${p}`, n = draft.values[key] ?? 0;
        fields.push({ key, label: label("power", { power: p, value: 10 ** p }), value: n, min: 0, max: 99, step: 1 });
        panel(`place`, Array.from({ length: Math.min(20, n) }, (_, i) => ({ text: String(10 ** p), label: label("block", { value: 10 ** p, index: i + 1 }) })), 5);
        if (p < model.maxPower) for (const direction of [1,-1] as const) actions.push({ id: `exchange${p}${direction}`, label: label(direction === 1 ? "bundle" : "unbundle", { value: 10 ** p }), action: { type: "exchange", power: p, direction }, disabled: direction === 1 ? n < 10 : (draft.values[`p${p+1}`] ?? 0) < 1 });
      }
      break;
    }
    case "array": {
      panel("array", Array.from({ length: model.rows * model.columns }, (_, i) => toggleCell(i)), model.columns);
      if (model.remainder) panel("remainder", Array.from({ length: model.remainder }, (_, i) => ({ text: "●", label: label("cell", { index: i + 1 }) })));
      field(model.view === "divide" ? "quotient" : "answer", 0, 400);
      if (model.view === "divide") { field("remainder", 0, model.columns - 1); field("partial", 0, model.rows); actions.push({ id: "take", label: label("takeGroups"), action: { type: "value", key: "quotient", value: Math.min(model.rows, (draft.values.quotient ?? 0) + (draft.values.partial ?? 0)) } }); }
      break;
    }
    case "tape": {
      model.parts.forEach((n, i) => panel("tape", Array.from({ length: n }, (_, j) => ({ text: i === model.parts.length - 1 ? "?" : String(n), label: label("part", { index: i + 1, value: j + 1 }) })), n, "strip"));
      field("answer",0,120); break;
    }
    case "fraction": {
      const max = model.view === "decimal-grid" ? 100 : 24;
      const d = draft.values.denominator || model.denominator, n = draft.values.numerator ?? 0;
      panel("target", Array.from({ length: Math.min(100, Math.max(model.numerator, model.denominator)) }, (_, i) => ({ text: i < model.numerator ? "■" : "□", active: i < model.numerator, label: label("part", { index: i + 1, value: model.denominator }) })), model.view === "decimal-grid" ? 10 : model.denominator, "strip");
      if (model.view === "wall") for (const denominator of [2,3,4,6,8,12]) panel("wall", Array.from({ length: denominator }, (_, i) => ({ text: `1/${denominator}`, label: label("fractionPart", { numerator: 1, denominator }) })), denominator, "strip");
      if (model.view === "add" || model.view === "multiply") panel("operation", [{ text: `${model.numerator}/${model.denominator} ${model.view === "add" ? "+" : "×"} ${model.secondNumerator}/${model.secondDenominator}`, label: label("calculation", { a: model.numerator, b: model.denominator, c: model.secondNumerator, d: model.secondDenominator, operation: model.view === "add" ? "+" : "×" }) }], 1);
      panel("fraction", Array.from({ length: Math.min(100, Math.max(d, n)) }, (_, i) => ({ text: i < n ? "■" : "□", active: i < n, label: label("fractionPart", { numerator: i + 1, denominator: d }), ...(d<=12?{action: { type: "value" as const, key: "numerator", value: i + 1 }}:{}) })), model.view === "area" || model.view === "multiply" ? Math.min(5,d) : Math.min(10,d), "strip");
      field("numerator",0,max); field("denominator",1,model.view === "decimal-grid" ? 100 : 24,1,d);
      break;
    }
    case "shape": {
      if (model.view === "sort") {
        panel("shapes", ["●","▲","■","●","■","▲"].map((text,i) => ({ text, label: label(`shapes.${text === "●" ? "circle" : text === "▲" ? "triangle" : "square"}`), active: draft.selected === i, action: { type: "select", index: i } })),3);
        panel("bins", ["●","▲","■"].map((text,i) => ({ text, label: label("bin",{ index: i+1 }), action: { type: "place", target: i } })),3);
      } else {
        panel("grid", Array.from({length:model.rows*model.columns}, (_,i) => ({ ...toggleCell(i, model.view === "coordinate" ? `${i%model.columns},${model.rows-1-Math.floor(i/model.columns)}` : model.given.includes(i) ? draft.cells.includes(i) ? "●" : "◇" : draft.cells.includes(i) ? "●" : "□"), ...(model.view==="symmetry" && model.given.includes(i)?{action:undefined}:{}), active: draft.cells.includes(i), label: label("gridCell",{row: model.rows-1-Math.floor(i/model.columns), column:i%model.columns}) })), model.columns);
      }
      break;
    }
    case "measure": {
      panel(model.view === "clock" ? "clock" : model.view === "balance" ? "balance" : "measure", [{text:String(model.left),label:label("measureValue",{value:model.left,unit:model.unit})},{text:String(model.right),label:label("measureValue",{value:model.right,unit:model.unit})}],2,model.view === "clock" ? "clock" : "ruler", model.left);
      if (model.view === "coins") panel("coins",[1,5,10,25].map(n=>({text:String(n),shape:"circle",label:label("coin",{value:n}),action:{type:"value",key:"answer",value:n}})),2);
      field("answer",0,model.view === "clock" || model.view === "elapsed" ? 720 : 1000,model.step);
      break;
    }
    case "data": {
      panel("data",model.data.map((n,i)=>({text: model.view === "tally" ? "|||| ".repeat(Math.floor(n/5))+"|".repeat(n%5) : "●".repeat(n),label:label("dataRow",{index:i+1,value:n}),active:true})),1,"bars");
      model.data.forEach((_,i)=>field(`row${i}`,0,20,model.step,draft.values[`row${i}`]??0,"row"));
      break;
    }
    case "solid": {
      panel("solid",Array.from({length:model.rows*model.columns},(_,i)=>toggleCell(i,"□")),model.columns);
      field("answer",0,4000); if(model.view === "volume") panel("depth",[{text:String(model.depth),label:label("layers",{value:model.depth})}],1);
      break;
    }
    case "machine": {
      panel("rule",[{text:`${model.operation==="add"?"+":"×"} ${model.operand}`,label:label(`rules.${model.operation}`,{value:model.operand})}],1);
      panel("machine",model.inputs.map((n,i)=>({text:`${n} → ?`,label:label("machineRow",{index:i+1,value:n}),active:true})),1);
      model.inputs.forEach((_,i)=>field(`row${i}`,0,1_000_000,1,draft.values[`row${i}`]??0,"row"));
      break;
    }
  }
  const total = model.tool === "place" ? Object.entries(draft.values).reduce((sum,[key,n])=>sum+n*10**Number(key.slice(1)),0) : draft.cells.length;
  return {panels,fields,actions,summary:label(model.tool === "place" ? "placeState" : "state",{value:Number(total.toFixed(2)), selected:draft.selected === null ? 0 : draft.selected+1, placements:Object.entries(draft.placements).map(([i,v])=>`${Number(i)+1} → ${v+1}`).join("; ") || "—"})};
}
