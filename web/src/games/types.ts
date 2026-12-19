export type Phase = 'idle' | 'wait' | 'reveal';
export type Outcome = { result: number; choice: number; won: boolean; payout: number; bet: number } | null;
