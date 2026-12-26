export interface ClassSession {
  id: string;
  code: string;
  name: string;
  type: string;
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  time: string;
  room: string;
  building: string;
  instructor: string | null;
  attendancePoints: number;
  checkInOpen: boolean;
  checkInExpiresAt: string | null;
  checkInCode?: string | null;
}

export interface TimetableUnit {
  code: string;
  name: string;
  sessions: string[];
  enrolled: boolean;
}

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const CLASS_QR_PREFIX = 'MUSCLASS';

export const toIsoDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const nextClassDate = (day: ClassSession['day'], from = new Date()) => {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  date.setDate(date.getDate() + ((WEEK.indexOf(day) - date.getDay() + 7) % 7));
  return toIsoDate(date);
};

export const classQrValue = (classId: string, code: string) => `${CLASS_QR_PREFIX}:${classId}:${code}`;

export const parseClassQr = (value: string) => {
  const [prefix, classId, checkInCode] = value.split(':');
  return prefix === CLASS_QR_PREFIX && classId && checkInCode ? { classId, checkInCode } : null;
};
