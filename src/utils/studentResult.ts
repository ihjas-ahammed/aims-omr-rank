export interface StudentResult {
  name: string;
  right: number;
  wrong: number;
  scores: Record<string, number>; // q1 to qN: 1, -1 or 0
}
