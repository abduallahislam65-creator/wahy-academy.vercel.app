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

/**
 * دالة تحويل وقت الطالب المحلي إلى توقيت مصر
 * @param studentTime24 الوقت بنظام 24 ساعة (مثال: "14:30")
 * @param uiTimezone المنطقة الزمنية من واجهة المشرف (مثال: "EST")
 * @returns وقت مصر بنظام 24 ساعة (مثال: "21:30")
 */
export function getEgyptTimeFromLocal(studentTime24: string, uiTimezone: string): string {
  if (!studentTime24 || !uiTimezone) return '';

  const ianaZone = TIMEZONE_MAP[uiTimezone] || 'Africa/Cairo';
  
  // معرفة الوقت الحالي لليوم في كلا المنطقتين لحساب فارق الساعات بدقة متناهية (تشمل التوقيت الصيفي)
  const now = new Date();
  const cairoDate = new Date(now.toLocaleString('en-US', { timeZone: 'Africa/Cairo' }));
  const studentDate = new Date(now.toLocaleString('en-US', { timeZone: ianaZone }));
  
  // حساب الفارق بالساعات (مثلاً: +6 أو +7 ساعات)
  const diffHours = (cairoDate.getTime() - studentDate.getTime()) / (1000 * 60 * 60);

  // استخراج الساعات والدقائق من إدخال المشرف
  const [hoursStr, minutesStr] = studentTime24.split(':');
  let hours = parseInt(hoursStr, 10);
  const minutes = minutesStr;

  // إضافة فارق الساعات
  hours = Math.round(hours + diffHours);

  // ضبط الساعات إذا تجاوزت 24 أو قلت عن 0 (تغير اليوم)
  if (hours >= 24) hours -= 24;
  if (hours < 0) hours += 24;

  // إعادة التنسيق لتكون بصيغة "HH:MM" (مثال: 09:30)
  const formattedHours = hours.toString().padStart(2, '0');
  
  return `${formattedHours}:${minutes}`;
}
