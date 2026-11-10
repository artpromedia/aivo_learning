import { box, oval, path, line, type WorkshopMark } from "./muse-workshop.js";

export function picture(subject: string, x: number, y: number, w: number, h: number): WorkshopMark[] {
  if (subject === "Cat") return [oval(x, y + h * .25, w, h * .7, "#fbbf24"), path("M" + x + " " + (y + h * .4) + " L" + x + " " + y + " L" + (x + w * .35) + " " + (y + h * .3) + " M" + (x + w * .65) + " " + (y + h * .3) + " L" + (x + w) + " " + y + " L" + (x + w) + " " + (y + h * .4)), oval(x + w * .25, y + h * .5, 3, 3, "#172554"), oval(x + w * .65, y + h * .5, 3, 3, "#172554")];
  if (subject === "Boat") return [path("M" + x + " " + (y + h * .7) + " L" + (x + w) + " " + (y + h * .7) + " L" + (x + w * .8) + " " + (y + h) + " L" + (x + w * .2) + " " + (y + h) + " Z", "#172554", 1, "#60a5fa"), line(x + w * .5, y, x + w * .5, y + h * .7), path("M" + (x + w * .5) + " " + y + " L" + (x + w * .95) + " " + (y + h * .6) + " L" + (x + w * .5) + " " + (y + h * .6) + " Z", "#172554", 1, "#fbbf24")];
  if (subject === "Apple") return [oval(x, y + h * .2, w, h * .8, "#f87171"), line(x + w * .5, y + h * .25, x + w * .6, y)];
  if (subject === "Kite") return [path("M" + (x + w * .5) + " " + y + " L" + (x + w) + " " + (y + h * .4) + " L" + (x + w * .5) + " " + (y + h * .8) + " L" + x + " " + (y + h * .4) + " Z", "#172554", 1, "#a78bfa"), line(x + w * .5, y + h * .8, x + w * .7, y + h)];
  if (subject === "Umbrella") return [path("M" + x + " " + (y + h * .45) + " Q" + (x + w * .5) + " " + (y - h * .3) + " " + (x + w) + " " + (y + h * .45) + " Z", "#172554", 1, "#fb7185"), path("M" + (x + w * .5) + " " + (y + h * .45) + " L" + (x + w * .5) + " " + (y + h * .9) + " Q" + (x + w * .3) + " " + (y + h * 1.1) + " " + (x + w * .25) + " " + (y + h * .8))];
  return [box(x + w * .15, y + h * .15, w * .7, h * .65, "#fde68a"), line(x + w * .15, y + h * .15, x + w * .5, y), line(x + w * .5, y, x + w * .85, y + h * .15), line(x + w * .5, y + h * .8, x + w * .5, y + h)];
}

export function settingPicture(setting: string, x: number, y: number, w: number, h: number): WorkshopMark[] {
  if (setting === "Tree") return [box(x + w * .4, y + h * .4, w * .2, h * .6, "#92400e"), oval(x, y, w, h * .6, "#86efac")];
  if (setting === "Tent") return [path("M" + x + " " + (y + h) + " L" + (x + w * .5) + " " + y + " L" + (x + w) + " " + (y + h) + " Z", "#172554", 1, "#c4b5fd"), line(x + w * .5, y + h * .3, x + w * .5, y + h)];
  if (setting === "Lighthouse") return [box(x + w * .25, y + h * .15, w * .5, h * .85, "#f8fafc"), box(x, y + h * .1, w, h * .15, "#fde68a"), line(x, y + h * .1, x + w * .5, y), line(x + w * .5, y, x + w, y + h * .1), box(x + w * .25, y + h * .5, w * .5, h * .2, "#fb7185")];
  if (setting === "Stall") return [box(x, y + h * .65, w, h * .35, "#d6a77a"), ...[0, 1, 2, 3].map(i => box(x + i * w / 4, y, w / 4, h * .3, i % 2 ? "#f8fafc" : "#fb7185")), line(x, y + h * .3, x, y + h * .65), line(x + w, y + h * .3, x + w, y + h * .65)];
  return [box(x, y + h * .25, w, h * .75, "#cbd5e1"), line(x, y + h * .25, x + w * .5, y), line(x + w * .5, y, x + w, y + h * .25), box(x + w * .6, y + h * .4, w * .3, h * .25, "#93c5fd"), ...(setting === "Building" ? [box(x + w * .1, y + h * .4, w * .3, h * .25, "#93c5fd")] : [])];
}
