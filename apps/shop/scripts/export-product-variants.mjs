// Export individual views from approved Aivo colour sheets; never recolour pixels.
import sharp from 'sharp';
import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
const root=process.cwd(),out=path.join(root,'public/images/variants');mkdirSync(out,{recursive:true});
const colours=['navy-sage','ocean-teal','lilac-rose'];
const records={
 pad:{files:Object.fromEntries(colours.map(c=>[c,`AIVO_Pad_${c}_Single_v2.webp`]))},
 vest:{source:'AIVO_Comfort_Vest_Three_Colourways.webp'},
 'vest-connect':{source:'AIVO_Comfort_Vest_Three_Colourways.webp'},
 harness:{source:'AIVO_Walking_Harness_Three_Colourways.webp'},
 hybrid:{source:'AIVO_Comfort_Walk_Three_Colourways.webp',top:0,height:535,back:{top:535,height:489}},
 'hybrid-connect':{source:'AIVO_Comfort_Walk_Three_Colourways.webp',top:0,height:535,back:{top:535,height:489}},
 compact:{source:'AIVO_Backpacks_Three_Colourways.webp',top:610,height:414},
 school:{source:'AIVO_Backpacks_Three_Colourways.webp',top:0,height:605},
 create:{source:'AIVO_create_Colour_Options_v2.webp'},
 crayons:{source:'AIVO_crayons_Colour_Options_v2.webp',top:280,height:390},
 'coloured-pencils':{source:'AIVO_coloured-pencils_Colour_Options_v2.webp',top:280,height:390},
 paint:{source:'AIVO_paint_Colour_Options_v2.webp',top:210,height:480},
 pencils:{source:'AIVO_pencils_Colour_Options_v2.webp'},
 pens:{source:'AIVO_pens_Colour_Options_v2.webp'},
 writing:{source:'AIVO_writing_Colour_Options_v2.webp'},
};
const manifest={};
for(const [id,record] of Object.entries(records)){
 manifest[id]={};
 for(let i=0;i<colours.length;i++){
  const key=colours[i];const file=path.join(root,'public/images',record.files?.[key]||record.source);const meta=await sharp(file).metadata();
  const left=record.files?0:Math.round(i*meta.width/3),right=record.files?meta.width:Math.round((i+1)*meta.width/3);
  const views=[{label:'Product view',suffix:'front',top:record.top||0,height:record.height||meta.height},...(record.back?[{label:'Rear view',suffix:'rear',...record.back}]:[])];
  manifest[id][key]=[];
  for(const view of views){const filename=`${id}-${key}-${view.suffix}.webp`;const width=right-left;
   await sharp(file).extract({left,top:view.top,width,height:view.height}).resize({width:900,withoutEnlargement:true}).webp({quality:91,alphaQuality:100}).toFile(path.join(out,filename));
   const output=await sharp(path.join(out,filename)).metadata();manifest[id][key].push({src:`/images/variants/${filename}`,label:view.label,width:output.width,height:output.height});
  }
 }
}
writeFileSync(path.join(root,'src/lib/product-media.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`Exported ${Object.keys(records).length} products × 3 exact colourways; front and rear views where supplied.`);
