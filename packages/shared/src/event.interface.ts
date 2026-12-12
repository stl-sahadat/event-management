export interface Event {
  id: string;
  title: string;
  content?: string;
  type?: string;
  objective?: string;
  scheduleStart?: string;
  scheduleEnd?: string;
  venue?: string;
  duration?: string;
  eligibility?: string;
  seats?: number;
  applicationWindowStart?: string;
  applicationWindowEnd?: string;
  instructions?: string;
  bannerUrl?: string;
  state?: string;
  attendeeCount?: number;
  reportText?: string;
  updatedAt?: string;
  createdAt?: string;
  [key: string]: unknown;
}
