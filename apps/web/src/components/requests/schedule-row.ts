import { cardDates, type RequestStatus } from '@creative-hub/core';

/** A request as the calendar and the timeline need it. */
export interface ScheduleRow {
  id: string;
  title: string | null;
  workType: string;
  status: RequestStatus;
  brandCode: string | null;
  createdAt: Date;
  submittedAt: Date | null;
  firstDraftOn: string | null;
  finalFilesOn: string | null;
  teamPhase: string | null;
  teamStatusLabel: string | null;
  teamStatusColor: string | null;
  teamDraftDue: string | null;
  teamFinalDeadline: string | null;
  teamItemName: string | null;
}

const texasDay = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'America/Chicago',
});

/** The day the final files are due: the team's date once they set one, else the requester's. */
export const dueDay = (r: ScheduleRow, today: string) => cardDates(r, today).finalFiles?.date;

/** The day the work started for the requester: when it was sent, or begun while a draft. */
export const startDay = (r: ScheduleRow) => texasDay.format(r.submittedAt ?? r.createdAt);
