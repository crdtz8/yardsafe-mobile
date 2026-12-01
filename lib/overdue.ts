// How many training assignments are overdue, counted the same way as the
// website's dashboard (src/lib/utils.js → countOverdueAssignments):
//
//   one overdue item = one person + one training, where that person has not
//   completed it and its due date has passed. The due date is the one set on
//   the assignment, or the training's own due date if the assignment has none.
//
// Archived employees are never counted: pass only current employees' ids.

import { toISODate } from './dates';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Has this due date passed? A plain date is overdue the day AFTER it. */
export function isPastDue(due: string | null | undefined, now: Date = new Date()): boolean {
  if (!due) return false;
  if (DATE_ONLY.test(due)) return due < toISODate(now);
  const d = new Date(due);
  return !isNaN(d.getTime()) && d < now;
}

export type TrainingForOverdue = {
  due_date: string | null;
  training_assignments: { user_id: string; due_date: string | null }[] | null;
  training_completions: { user_id: string }[] | null;
};

export function countOverdueAssignments(
  trainings: TrainingForOverdue[] | null | undefined,
  currentEmployeeIds: Set<string>,
  now: Date = new Date(),
): number {
  let n = 0;
  for (const tr of trainings ?? []) {
    const done = new Set((tr.training_completions ?? []).map(c => c.user_id));
    for (const a of tr.training_assignments ?? []) {
      if (!currentEmployeeIds.has(a.user_id)) continue;   // archived, or not in this company
      if (done.has(a.user_id)) continue;
      if (isPastDue(a.due_date || tr.due_date, now)) n++;
    }
  }
  return n;
}
