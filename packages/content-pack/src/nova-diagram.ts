import type { NovaMathModel } from "./nova-math.js";
export interface NovaVector { kind:"line"|"rect"|"circle"|"text"|"path"; props:Record<string,number|string>; shade?:boolean; text?:string; tickIndex?:number }
export function labelStride(availablePx:number,labelCount:number,minLabelPx:number):number {
  if(!Number.isFinite(availablePx)||availablePx<=0||!Number.isFinite(labelCount)||labelCount<=1||!Number.isFinite(minLabelPx)||minLabelPx<=0)return 1;
  return Math.max(1,Math.ceil(labelCount*minLabelPx/availablePx));
}
export function shouldShowLabel(index:number,labelCount:number,stride:number):boolean {
  return index===0||index===labelCount-1||index%Math.max(1,stride)===0;
}
/** Fixed mathematical coordinates, independent of UI direction or device pixels. */
export function novaDiagram(model:NovaMathModel):NovaVector[] {
  const out:NovaVector[]=[];
  const add=(kind:NovaVector["kind"],props:NovaVector["props"],shade=false,text?:string,tickIndex?:number)=>out.push({kind,props,shade,text,tickIndex});
  const line=(x1:number,y1:number,x2:number,y2:number,tickIndex?:number)=>add("line",{x1,y1,x2,y2},false,undefined,tickIndex);
  const text=(x:number,y:number,value:number|string,tickIndex?:number)=>add("text",{x,y,textAnchor:"middle"},false,String(value),tickIndex);
  if(model.tool==="measure") {
    const {left,right,view}=model;
    if(view==="clock") {
      add("circle",{cx:160,cy:100,r:85});
      for(let i=1;i<=12;i++){const a=i*Math.PI/6;text(160+70*Math.sin(a),106-70*Math.cos(a),i);}
      line(160,100,160+42*Math.sin(left*Math.PI/360),100-42*Math.cos(left*Math.PI/360));
      line(160,100,160+62*Math.sin(left*Math.PI/30),100-62*Math.cos(left*Math.PI/30));
    } else if(view==="protractor") {
      add("path",{d:"M 30 170 A 130 130 0 0 1 290 170"});line(30,170,290,170);
      for(let angle=0;angle<=180;angle+=30){const a=angle*Math.PI/180;line(160+115*Math.cos(a),170-115*Math.sin(a),160+130*Math.cos(a),170-130*Math.sin(a));text(160+102*Math.cos(a),170-102*Math.sin(a),angle);}
      line(160,170,160+125*Math.cos(left*Math.PI/180),170-125*Math.sin(left*Math.PI/180));
    } else if(view==="liquid") {
      add("rect",{x:90,y:20,width:130,height:150});add("rect",{x:90,y:170-Math.min(10,left)*15,width:130,height:Math.min(10,left)*15},true);
      for(let i=0;i<=10;i+=2){line(210,170-i*15,225,170-i*15);text(248,175-i*15,i);}
    } else if(view==="scale"||view==="balance") {
      line(160,160,160,65);line(65,80,255,80);line(65,80,45,125);line(65,80,85,125);line(45,125,85,125);line(255,80,235,125);line(255,80,275,125);line(235,125,275,125);text(65,115,left);text(255,115,right);line(110,160,210,160);
    } else if(view==="coins") {
      for(const [i,value] of [1,5].entries()){add("circle",{cx:100+i*115,cy:90,r:35});text(100+i*115,96,value);}
    } else {
      const max=Math.max(10,left,right);
      add("rect",{x:30,y:30,width:250*left/max,height:30},true);add("rect",{x:30,y:80,width:250*right/max,height:30});
      line(30,145,280,145);
      for(let i=0;i<=10;i++){const x=30+25*i;line(x,135,x,155,i);text(x,180,Number((max*i/10).toFixed(2)),i);}
    }
  } else if(model.tool==="data") {
    if(model.view==="bar"||model.view==="line-plot"){
      line(30,170,300,170);line(30,170,30,20);
      model.data.forEach((n,i)=>{const x=60+i*220/model.data.length;if(model.view==="bar")add("rect",{x,y:170-n*7,width:32,height:n*7},true);else for(let j=0;j<n;j++){line(x-5,163-j*12,x+5,173-j*12);line(x-5,173-j*12,x+5,163-j*12);}text(x+12,195,i+1);});
      for(let n=0;n<=20;n+=5)text(13,175-n*7,n);
    }
  } else if(model.tool==="solid") {
    const x=60,y=45,w=180,h=110;
    add("rect",{x,y,width:w,height:h});
    for(let col=1;col<model.columns;col++)line(x+w*col/model.columns,y,x+w*col/model.columns,y+h);
    for(let row=1;row<model.rows;row++)line(x,y+h*row/model.rows,x+w,y+h*row/model.rows);
    text(x+w/2,185,model.columns);text(35,y+h/2,model.rows);
    if(model.view==="volume"){line(x,y,x+40,y-30);line(x+w,y,x+w+40,y-30);line(x+w,y+h,x+w+40,y+h-30);line(x+40,y-30,x+w+40,y-30);line(x+w+40,y-30,x+w+40,y+h-30);text(x+w+45,y+h/2-15,model.depth);}
  }
  return out;
}
