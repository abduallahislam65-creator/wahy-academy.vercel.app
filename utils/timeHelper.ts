// utils/timeHelper.ts

// خريطة تحويل الأسماء المبسطة للمشرفين إلى مناطق IANA العالمية
export const TIMEZONE_MAP: Record<string, string> = {
  'EST': 'America/New_York',
  'CST': 'America/Chicago',
  'MST 9': 'America/Denver',     // يتأثر بالتوقيت الصيفي
  'MST 10': 'America/Phoenix',   // ثابت لا يتأثر (أريزونا)
  'PST': 'America/Los_Angeles',
  'UK': 'Europe/London',
  'KSA': 'Asia/Riyadh',
  'EGYPT': 'Africa/Cairo'
};

// خريطة الأيام للجدولة
export const WEEK_DAYS = [
  { id: 6, name: 'السبت' },
  { id: 0, name: 'الأحد' },
  { id: 1, name: 'الإثنين' },
  { id: 2, name: 'الثلاثاء' },
  { id: 3, name: 'الأربعاء' },
  { id: 4, name: 'الخميس' },
  { id: 5, name: 'الجمعة' }
];

/**
 * دالة تحويل وقت الطالب المحلي إلى توقيت مصر
 */
export function getEgyptTimeFromLocal(studentTime24: string, uiTimezone: string): string {
  if (!studentTime24 || !uiTimezone) return '';

  const ianaZone = TIMEZONE_MAP[uiTimezone] || 'Africa/Cairo';
  
  const now = new Date();
  const cairoDate = new Date(now.toLocaleString('en-US', { timeZone: 'Africa/Cairo' }));
  const studentDate = new Date(now.toLocaleString('en-US', { timeZone: ianaZone }));
  
  const diffHours = (cairoDate.getTime() - studentDate.getTime()) / (1000 * 60 * 60);

  const [hoursStr, minutesStr] = studentTime24.split(':');
  let hours = parseInt(hoursStr, 10);
  
  hours = Math.round(hours + diffHours);

  if (hours >= 24) hours -= 24;
  if (hours < 0) hours += 24;

  const formattedHours = hours.toString().padStart(2, '0');
  
  // نعيد الوقت بصيغة HH:mm:00 لتتوافق مع قاعدة البيانات
  return `${formattedHours}:${minutesStr}:00`;
}

/**
 * يرجع التاريخ الحالي بتوقيت مصر بصيغة YYYY-MM-DD
 */
export function getEgyptDateString(dateObj: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(dateObj);
  return `${parts.find(p => p.type === 'year')?.value}-${parts.find(p => p.type === 'month')?.value}-${parts.find(p => p.type === 'day')?.value}`;
}

/**
 * يرجع التسمية النسبية للتاريخ (اليوم، غداً، أمس، أو اسم اليوم) بناءً على توقيت مصر
 */
export function getRelativeDateLabel(targetDateStr: string): string {
  if (!targetDateStr) return '';
  
  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo' }));
  today.setHours(0,0,0,0);
  
  const target = new Date(targetDateStr);
  target.setHours(0,0,0,0);
  
  const diffTime = target.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'اليوم';
  if (diffDays === 1) return 'غداً';
  if (diffDays === -1) return 'أمس';
  
  const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  return days[target.getDay()];
}

/**
 * يفحص ما إذا كان التاريخ قد مر بناءً على توقيت مصر
 */
export function isDateOverdue(dateStr: string) {
  if(!dateStr) return false;
  const todayStr = getEgyptDateString(new Date());
  return dateStr < todayStr; 
}

/**
 * يحول وقت بصيغة 24 ساعة إلى 12 ساعة (AM/PM)
 */
export const formatToAMPM = (time24: string) => {
  if (!time24) return '';
  // قد يأتي الوقت مع ثواني مثل 14:30:00، لذلك نأخذ الساعات والدقائق فقط
  const [hourString, minute] = time24.split(':');
  let hour = parseInt(hourString, 10);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12;
  hour = hour ? hour : 12; 
  return `${hour}:${minute} ${ampm}`;
};
