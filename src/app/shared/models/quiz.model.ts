export type Langue = 'fr' | 'en' | 'ar';
export type Texte = string | Record<Langue, string>;
export type Difficulte = 'facile' | 'moyen' | 'difficile';
export interface Question {
  id: string;
  enonce: Texte;
  choix: [Texte, Texte, Texte, Texte];
  bonneReponse: number;
  explication?: Texte;
  langueEtudiee?: Langue;
  niveau?: Difficulte;
}
export interface Quiz {
  id: string;
  titre: Texte;
  categorie: Texte;
  categoryId?: string;
  difficulte: Difficulte;
  questions: Question[];
}
export interface Reponse {
  questionId: string;
  choixIndex: number | null;
  remainingMs?: number;
}
export interface Resultat {
  mode?: 'classique' | 'global-historique' | 'entrainement' | 'examen' | 'survie' | 'challenge' | 'chrono-global';
  id: string;
  quizId: string;
  quiz: Quiz;
  pseudo: string;
  score: number;
  total: number;
  date: string;
  debut: string;
  reponses: Reponse[];
  chronoGlobal: boolean;
  tempsGlobalExpire: boolean;
  penalite?: number;
  survie?: { correct: number; wrong: number; unanswered: number; lives: number; bestStreak: number; durationMs: number; maxDifficulty: Difficulte; };
}
export interface EntreeClassement {
  mode?: 'classique' | 'global-historique' | 'examen' | 'survie' | 'challenge' | 'chrono-global';
  id: string;
  quizId: string;
  pseudo: string;
  score: number;
  total: number;
  date: string;
  debut: string;
}
