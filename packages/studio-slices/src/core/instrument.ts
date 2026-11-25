export type Instrument =
  | { kind: 'protractor'; outerDegrees: number }
  | { kind: 'evidence'; sources: number[] }
  | { kind: 'rainfall'; columns: { id: string; season: string }[] }
  | {
      kind: 'melody';
      mode: 'names' | 'degrees';
      prefix: string[];
      parts: { field: string; label: string }[];
    };
