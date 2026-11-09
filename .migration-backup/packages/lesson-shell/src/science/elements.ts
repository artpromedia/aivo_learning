export interface ElementRecord {
  atomicNumber: number;
  symbol: string;
  period: number;
  group: number;
  commonMassNumber: number;
  electronegativity: number | null;
  atomicRadiusPm: number;
  firstIonizationKJmol: number;
}

// Common isotopes follow IUPAC tables; Pauling electronegativities use standard
// tabulations, covalent radii are rounded from Cordero et al. (2008), and
// first ionization energies are from the NIST Chemistry WebBook.
export const ELEMENTS: readonly ElementRecord[] = [
  [1,"H",1,1,1,2.20,53,1312], [2,"He",1,18,4,null,31,2372],
  [3,"Li",2,1,7,0.98,167,520], [4,"Be",2,2,9,1.57,112,900],
  [5,"B",2,13,11,2.04,87,801], [6,"C",2,14,12,2.55,67,1086],
  [7,"N",2,15,14,3.04,56,1402], [8,"O",2,16,16,3.44,48,1314],
  [9,"F",2,17,19,3.98,42,1681], [10,"Ne",2,18,20,null,38,2081],
  [11,"Na",3,1,23,0.93,190,496], [12,"Mg",3,2,24,1.31,145,738],
  [13,"Al",3,13,27,1.61,118,578], [14,"Si",3,14,28,1.90,111,787],
  [15,"P",3,15,31,2.19,98,1012], [16,"S",3,16,32,2.58,88,1000],
  [17,"Cl",3,17,35,3.16,79,1251], [18,"Ar",3,18,40,null,71,1521],
  [19,"K",4,1,39,0.82,243,419], [20,"Ca",4,2,40,1.00,194,590],
  [21,"Sc",4,3,45,1.36,184,633], [22,"Ti",4,4,48,1.54,176,659],
  [23,"V",4,5,51,1.63,171,651], [24,"Cr",4,6,52,1.66,166,653],
  [25,"Mn",4,7,55,1.55,161,717], [26,"Fe",4,8,56,1.83,156,763],
  [27,"Co",4,9,59,1.88,152,760], [28,"Ni",4,10,58,1.91,149,737],
  [29,"Cu",4,11,63,1.90,145,746], [30,"Zn",4,12,64,1.65,142,906],
  [31,"Ga",4,13,69,1.81,136,579], [32,"Ge",4,14,74,2.01,125,762],
  [33,"As",4,15,75,2.18,114,947], [34,"Se",4,16,80,2.55,103,941],
  [35,"Br",4,17,79,2.96,94,1140], [36,"Kr",4,18,84,3.00,88,1351],
].map(([atomicNumber, symbol, period, group, commonMassNumber, electronegativity, atomicRadiusPm, firstIonizationKJmol]) => ({
  atomicNumber: Number(atomicNumber),
  symbol: String(symbol),
  period: Number(period),
  group: Number(group),
  commonMassNumber: Number(commonMassNumber),
  electronegativity: electronegativity === null ? null : Number(electronegativity),
  atomicRadiusPm: Number(atomicRadiusPm),
  firstIonizationKJmol: Number(firstIonizationKJmol),
}));

export function elementByAtomicNumber(atomicNumber: number): ElementRecord | undefined {
  return ELEMENTS[atomicNumber - 1];
}

export function elementBySymbol(symbol: string): ElementRecord | undefined {
  return ELEMENTS.find((element) => element.symbol === symbol);
}
