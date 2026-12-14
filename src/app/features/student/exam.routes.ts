import type { Routes } from '@angular/router';
import { leaveExamGuard, StudentExamComponent } from './exam.component';

export const examRoutes: Routes = [{path: '', component: StudentExamComponent, canDeactivate: [leaveExamGuard]}];
