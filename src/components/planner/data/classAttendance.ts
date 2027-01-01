"use client";

import { registerStore } from "../kv";
import { calendarStore, type CalendarState  } from "./calendar";
import type { ClassSlot } from "./calendar";

export type ClassAttendanceStatus = "Council_Work" | "No class" | "Present" | "Absent" | "Holiday";

export interface ClassAttendanceState {
  records: Record<string, ClassAttendanceStatus>;
}

export const classAttendanceKey = (date: string, classId: string, className: string) => `${date}:${classId}:${className}`;

export const classAttendanceStore = registerStore<ClassAttendanceState>(
  "planner_class_attendance_v1",
  { records: {} },
);

// Move attendance records written by earlier versions out of the Calendar store.
type LegacyCalendarState = CalendarState & { classAttendance?: Record<string, ClassAttendanceStatus> };
const legacyCalendar = calendarStore.get() as LegacyCalendarState;
if (Object.prototype.hasOwnProperty.call(legacyCalendar, "classAttendance")) {
  const legacyRecords = legacyCalendar.classAttendance ?? {};
  if (Object.keys(legacyRecords).length) {
    classAttendanceStore.update((state) => ({ records: { ...legacyRecords, ...state.records } }));
  }
  const cleaned = { ...legacyCalendar } as LegacyCalendarState;
  delete cleaned.classAttendance;
  calendarStore.update(() => cleaned);
}
