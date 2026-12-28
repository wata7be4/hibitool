export type EvolutionActionType = 'init' | 'add' | 'improve' | 'fix' | 'remove';

export interface EvolutionEntry {
  date: string;
  version: string;
  actionType: EvolutionActionType;
  title: string;
  summary: string;
  touchedModules: string[];
  feedbackRef?: string;
}
