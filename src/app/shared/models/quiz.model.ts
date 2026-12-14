export type Langue = 'fr' | 'en' | 'ar';
export type Texte = string | Record<Langue, string>;
export type Difficulte = 'facile' | 'moyen' | 'difficile';
export interface Question {
  id: string;
  enonce: Texte;
  choix: [Texte, Texte, Texte, Texte];
  bonneReponse: number;
}
export interface Quiz {
  id: string;
  titre: Texte;
  categorie: Texte;
  difficulte: Difficulte;
  questions: Question[];
}
export interface Reponse {
  questionId: string;
  choixIndex: number | null;
}
export interface Resultat {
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
}
export interface EntreeClassement {
  id: string;
  quizId: string;
  pseudo: string;
  score: number;
  total: number;
  date: string;
  debut: string;
}
