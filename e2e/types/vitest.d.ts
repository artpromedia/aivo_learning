declare module "vitest" {
  type Expectation = {
    toBe(expected: unknown): void;
    toContain(expected: unknown): void;
    toThrow(): void;
    not: {
      toThrow(): void;
    };
  };

  export function describe(name: string, body: () => void): void;
  export function it(name: string, body: () => void): void;
  export function expect(value: unknown): Expectation;
}
