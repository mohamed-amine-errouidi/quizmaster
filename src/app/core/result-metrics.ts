import type { Resultat } from '../shared/models/quiz.model';

/** Success rate measures correct answers, independently of each mode's score. */
export function resultMetrics(result: Resultat): {correct:number; wrong:number; unanswered:number; percentage:number; durationSeconds:number} {
  let correct = 0, wrong = 0, unanswered = 0;
  for (const question of result.quiz.questions) {
    const answer = result.reponses.find(item => item.questionId === question.id);
    if (!answer || answer.choixIndex === null) unanswered++;
    else if (answer.choixIndex === question.bonneReponse) correct++;
    else wrong++;
  }
  return {correct, wrong, unanswered, percentage: result.total ? Math.round(100 * correct / result.total) : 0,
    durationSeconds: Math.max(0, Math.floor((Date.parse(result.date) - Date.parse(result.debut)) / 1000))};
}
