import type { AbstractControl, ValidationErrors } from '@angular/forms';
export function requiredTrimmed(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'string' && control.value.trim().length > 0 ? null : {requiredTrimmed: true};
}
export function correctChoice(control: AbstractControl): ValidationErrors | null {
  return Number.isInteger(control.value) && control.value >= 0 && control.value <= 3 ? null : {correctChoice: true};
}
export function minimumQuestions(control: AbstractControl): ValidationErrors | null {
  return Array.isArray(control.value) && control.value.length >= 5 ? null : {minimumQuestions: true};
}
