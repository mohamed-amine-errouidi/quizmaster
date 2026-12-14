import { inject, Injectable } from '@angular/core';
import type { ExamViolation, ViolationKind } from '../exam-violation-queue';
import type { GameMode } from '../game-modes';
import type { Question, Quiz } from '../../shared/models/quiz.model';
import { SupabaseService } from './supabase.service';

export type AssessmentMode = GameMode | 'global-historique';

export const MODE_LABELS: Record<AssessmentMode, string> = {
  classique: 'modeClassicTitle', entrainement: 'trainingMode', examen: 'examMode',
  survie: 'survivalMode', challenge: 'challengeMode', 'chrono-global': 'chronoGlobalMode',
  'global-historique': 'legacyOptionLabel'
};

export interface Assessment {
  id: string;
  title: string;
  mode: AssessmentMode;
  starts_at: string;
  ends_at: string;
  duration_seconds: number;
  points_per_correct: number;
  pass_percent: number;
  max_violations: number;
  server_now: string;
}

export interface ProfessorExam extends Assessment {
  quiz_id: string | null;
  published: boolean;
  release_corrections: boolean;
  access_code: string | null;
  has_attempts: boolean;
}

export interface StudentExam extends Assessment {
  attempt_id: string | null;
  submitted_at: string | null;
}

export type SubmissionReason = 'manual' | 'timeout' | 'violations' | 'complete';
export type ExamQuestion = Omit<Question, 'bonneReponse' | 'explication'>;
export type Correction = Question & {choice: number | null};

export interface Grade {
  attempt_id: string;
  score: number;
  max_score: number;
  correct_count: number;
  question_count: number;
  passed: boolean;
}

export interface Attempt extends StudentExam {
  attempt_id: string;
  deadline: string;
  question_deadline: string | null;
  current_index: number;
  question_count: number;
  questions: ExamQuestion[];
  answers: Record<string, number | null>;
  violations: number;
  reason: SubmissionReason | null;
  result: Grade | null;
}

export interface StudentResult {
  attempt_id: string;
  result: Grade | null;
  title: string;
  mode: AssessmentMode;
  submitted_at: string;
  reason: SubmissionReason;
  corrections_available: boolean;
}

export interface ReportRow {
  attempt_id: string;
  exam_id: string;
  title: string;
  mode: AssessmentMode;
  student_id: string;
  student: string;
  started_at: string;
  submitted_at: string | null;
  reason: SubmissionReason | null;
  result: Grade | null;
  violations: {kind: ViolationKind; created_at: string}[];
}

export type ExamDraft = Omit<Assessment, 'id' | 'server_now'> & {quiz: string; require_code: boolean};

type AttemptAction = {action: 'submit' | 'sync'}
  | {action: 'answer'; question: string; choice: number}
  | ({action: 'violation'} & ExamViolation);

export function isAttempt(value: Assessment | Attempt): value is Attempt {
  return 'deadline' in value;
}

@Injectable({providedIn: 'root'})
export class PlatformService {
  private readonly api = inject(SupabaseService);
  quizzes() { return this.api.rpc<Quiz[]>('qm_quizzes'); }
  saveQuiz(quiz: Quiz, target: string | null = null, sourceId: string | null = null) {
    return this.api.rpc<string>('qm_save_quiz', {target, payload: quiz, source_id: sourceId});
  }
  deleteQuiz(target: string) { return this.api.rpc<void>('qm_delete_quiz', {target}); }
  professorExams() { return this.api.rpc<ProfessorExam[]>('qm_professor_exams'); }
  saveExam(target: string | null, draft: ExamDraft) {
    return this.api.rpc<string>('qm_save_exam', {target, ...draft});
  }
  publish(target: string, publish: boolean) { return this.api.rpc<void>('qm_publish_exam', {target, publish}); }
  release(target: string, release: boolean) { return this.api.rpc<void>('qm_release_corrections', {target, release}); }
  report() { return this.api.rpc<ReportRow[]>('qm_professor_report'); }
  studentExams() { return this.api.rpc<StudentExam[]>('qm_student_exams'); }
  join(code: string) { return this.api.rpc<string>('qm_join_exam', {code}); }
  exam(target: string, start = false) {
    return this.api.rpc<Assessment | Attempt>('qm_exam_state', {target, start_attempt: start});
  }
  attempt(target: string, action: AttemptAction) {
    return this.api.rpc<Attempt>('qm_attempt_action', {target, ...action});
  }
  results() { return this.api.rpc<StudentResult[]>('qm_student_results'); }
  corrections(target: string) { return this.api.rpc<Correction[] | null>('qm_corrections', {target}); }
}
