"use client";

import { useState, useEffect, useMemo, useRef } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { z } from 'zod'; 

// ==========================================
// ⚙️ محرك الوقت الذكي (Time Engine) 
// ==========================================
const TIMEZONE_MAP: Record<string, string> = {
  'EST': 'America/New_York',
  'CST': 'America/Chicago',
  'MST 9': 'America/Denver',
  'MST 10': 'America/Phoenix',
  'PST': 'America/Los_Angeles',
  'UK': 'Europe/London',
  'KSA': 'Asia/Riyadh',
  'EGYPT': 'Africa/Cairo'
};

function getEgyptTimeFromLocal(studentTime24: string, uiTimezone: string): string {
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

  // نضيف الثواني (:00) ليتوافق مع نوع الحقل TIME في قاعدة البيانات
  return `${hours.toString().padStart(2, '0')}:${minutesStr}:00`;
}

// 🕒 أدوات التعامل مع توقيت مصر لتجنب مشاكل فروق التوقيت
function getEgyptDateString(dateObj: Date = new Date()): string {
  // يرجع التاريخ بصيغة YYYY-MM-DD بتوقيت مصر
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(dateObj);
  return `${parts.find(p => p.type === 'year')?.value}-${parts.find(p => p.type === 'month')?.value}-${parts.find(p => p.type === 'day')?.value}`;
}

const EGYPT_TODAY_STR = getEgyptDateString(new Date());

function getRelativeDateLabel(targetDateStr: string): string {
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

function isDateOverdue(dateStr: string) {
  if(!dateStr) return false;
  return dateStr < EGYPT_TODAY_STR; // مقارنة نصوص التواريخ آمنة بصيغة YYYY-MM-DD
}

// خريطة الأيام للجدولة
const WEEK_DAYS = [
  { id: 6, name: 'السبت' },
  { id: 0, name: 'الأحد' },
  { id: 1, name: 'الإثنين' },
  { id: 2, name: 'الثلاثاء' },
  { id: 3, name: 'الأربعاء' },
  { id: 4, name: 'الخميس' },
  { id: 5, name: 'الجمعة' }
];
// ==========================================

const trialSchema = z.object({
  studentInfo: z.string()
    .min(3, { message: 'اسم الطالب يجب أن يكون 3 حروف على الأقل' })
    .max(100, { message: 'الاسم طويل جداً' }),
  subjects: z.string().max(100, { message: 'المواد تتجاوز الحد المسموح' }).optional(),
  teacherId: z.string().min(1, { message: 'يجب اختيار المعلم' }),
  familyGroupLink: z.union([z.literal(''), z.string().url({ message: 'يجب إدخال رابط WhatsApp صحيح' })]).optional(),
  trialDate: z.string().optional(),
  localTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'صيغة وقتنا غير صحيحة، يرجى اختياره من القائمة' }).or(z.literal('')),
  studentTime: z.string().max(50, { message: 'توقيت الطالب طويل جداً' }).optional(),
});

export default function Trials() {
  const [supabase] = useState(() =>
    createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  );

  const [rawTrials, setRawTrials] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<string>('مجهول');
  const [currentUserId, setCurrentUserId] = useState<string>(''); 
  const [isMaster, setIsMaster] = useState(false);
  const [supervisorsList, setSupervisorsList] = useState<any[]>([]);
  const [selectedSupFilter, setSelectedSupFilter] = useState<string>('all');
  const [showTrash, setShowTrash] = useState(false);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterTeacher, setFilterTeacher] = useState('all');
  const [filterDate, setFilterDate] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 25;

  const [selectedTrials, setSelectedTrials] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  // UI States
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [isTableOpen, setIsTableOpen] = useState(true);

  const [rawMessage, setRawMessage] = useState('');
  const [studentInfo, setStudentInfo] = useState(''); 
  const [subjects, setSubjects] = useState(''); 
  const [trialDay, setTrialDay] = useState('اليوم'); 
  const [studentTime, setStudentTime] = useState(''); 
  const [localTime, setLocalTime] = useState(''); 
  const [teacherId, setTeacherId] = useState('');
  // 💡 التصحيح: افتراضياً يتم وضع تاريخ اليوم بتوقيت مصر
  const [trialDate, setTrialDate] = useState(EGYPT_TODAY_STR);
  const [familyGroupLink, setFamilyGroupLink] = useState(''); 

  const [loading, setLoading] = useState(false);
  const [generatedMessages, setGeneratedMessages] = useState<any>(null);
  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | null}>({msg: '', type: null});

  const [accountingLink, setAccountingLink] = useState('');
  const [showAccountingInput, setShowAccountingInput] = useState(false);

  const [teacherSearch, setTeacherSearch] = useState('');
  const [isTeacherDropdownOpen, setIsTeacherDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  
  const [activeTeacherStats, setActiveTeacherStats] = useState<{students: number, hours: number, trials: number} | null>(null);

  // ==========================================
  // حالات نافذة تأكيد الاشتراك والجدولة الجديدة
  // ==========================================
  const [subscribingTrial, setSubscribingTrial] = useState<any>(null);
  const [sessionsCount, setSessionsCount] = useState('');
  const [sessionDuration, setSessionDuration] = useState('30');
  const [hourlyRate, setHourlyRate] = useState('');
  // 💡 التصحيح: افتراضياً يتم وضع تاريخ اليوم بتوقيت مصر
  const [subscriptionDate, setSubscriptionDate] = useState(EGYPT_TODAY_STR);
  const [accountMessage, setAccountMessage] = useState('');
  
  // حالات الجدول التلقائي داخل النافذة (تم التعديل لتشمل أوقاتاً متعددة)
  const [studentTimezone, setStudentTimezone] = useState('EST');
  const [scheduleDays, setScheduleDays] = useState<number[]>([]);
  const [scheduleTimes, setScheduleTimes] = useState<{ [key: number]: string }>({}); // <-- التعديل هنا: وقت لكل يوم
  // ==========================================

  const [invoiceData, setInvoiceData] = useState<any>(null);
  const [isSavingInvoice, setIsSavingInvoice] = useState(false);

  const [editingTrial, setEditingTrial] = useState<any | null>(null);
  const [editStudentInfo, setEditStudentInfo] = useState('');
  const [editSubjects, setEditSubjects] = useState('');
  const [editTeacherId, setEditTeacherId] = useState('');
  const [editFamilyGroupLink, setEditFamilyGroupLink] = useState('');
  const [editTrialDate, setEditTrialDate] = useState('');
  const [editLocalTime, setEditLocalTime] = useState(''); 
  const [editStudentTime, setEditStudentTime] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  
  const [editTeacherSearch, setEditTeacherSearch] = useState('');
  const [isEditTeacherDropdownOpen, setIsEditTeacherDropdownOpen] = useState(false);
  const editDropdownRef = useRef<HTMLDivElement>(null);

  const [viewingMessages, setViewingMessages] = useState<any>(null);

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission();
      }
    }
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel('trials-realtime-page')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'trials' },
        (payload) => {
          fetchTrialsData(currentUserId, isMaster);
          if (payload.eventType === 'INSERT') {
            showToast('🔔 تم استلام ترايل جديد في النظام!', 'success');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, currentUserId, isMaster]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsTeacherDropdownOpen(false);
      }
      if (editDropdownRef.current && !editDropdownRef.current.contains(event.target as Node)) {
        setIsEditTeacherDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    fetchInitialData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTrash]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedTrials([]);
  }, [searchQuery, filterStatus, filterTeacher, filterDate, showTrash, selectedSupFilter]);

  useEffect(() => {
    if (!currentUserId) return;
    const draft = localStorage.getItem(`wahy_trial_draft_${currentUserId}`);
    if (draft) {
      try {
        const parsed = JSON.parse(draft);
        setRawMessage(parsed.rawMessage || '');
        setStudentInfo(parsed.studentInfo || '');
        setSubjects(parsed.subjects || '');
        setTrialDay(parsed.trialDay || 'اليوم');
        setStudentTime(parsed.studentTime || '');
        setLocalTime(parsed.localTime || '');
        setTeacherId(parsed.teacherId || '');
        setTrialDate(parsed.trialDate || '');
        setFamilyGroupLink(parsed.familyGroupLink || '');
      } catch(e) {}
    }
  }, [currentUserId]);

  useEffect(() => {
    if (!currentUserId) return;
    const draft = { rawMessage, studentInfo, subjects, trialDay, trialDate, studentTime, localTime, teacherId, familyGroupLink };
    localStorage.setItem(`wahy_trial_draft_${currentUserId}`, JSON.stringify(draft));
  }, [rawMessage, studentInfo, subjects, trialDay, trialDate, studentTime, localTime, teacherId, familyGroupLink, currentUserId]);

  useEffect(() => {
    if (teacherId && teachers.length > 0) {
      const selected = teachers.find(t => t.id === teacherId);
      if (selected) {
        setTeacherSearch(selected.full_name);
        fetchTeacherStats(teacherId);
      }
    } else {
        setActiveTeacherStats(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teacherId, teachers]);

  const fetchTeacherStats = async (tid: string) => {
    const { data: teacherStudents } = await supabase
      .from('students')
      .select('sessions_count, session_duration')
      .eq('teacher_id', tid)
      .eq('status', 'active')
      .eq('is_deleted', false);

    let totalHours = 0;
    let studentsCount = 0;
    
    if (teacherStudents) {
      studentsCount = teacherStudents.length;
      totalHours = teacherStudents.reduce((acc, curr) => acc + ((curr.sessions_count || 0) * (curr.session_duration || 0)) / 60, 0);
    }

    const { count: trialsCount } = await supabase
      .from('trials')
      .select('*', { count: 'exact', head: true })
      .eq('teacher_id', tid)
      .eq('status', 'pending')
      .eq('is_deleted', false);

    setActiveTeacherStats({
      students: studentsCount,
      hours: Number(totalHours.toFixed(1)),
      trials: trialsCount || 0
    });
  };

  // 💡 التصحيح: حساب التواريخ للأيام المحددة يتم بتوقيت مصر وليس متصفح المستخدم
  useEffect(() => {
    if (!trialDay) return;
    const cairoNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo' }));
    let targetDate = new Date(cairoNow);

    if (trialDay === 'غدًا') {
      targetDate.setDate(cairoNow.getDate() + 1);
    } else if (trialDay !== 'اليوم') {
      const daysMap: { [key: string]: number } = { 'الأحد':0, 'الإثنين':1, 'الثلاثاء':2, 'الأربعاء':3, 'الخميس':4, 'الجمعة':5, 'السبت':6 };
      const targetDayNum = daysMap[trialDay];
      if (targetDayNum !== undefined) {
        const currentDayNum = cairoNow.getDay();
        let daysToAdd = (targetDayNum - currentDayNum + 7) % 7;
        if (daysToAdd === 0) daysToAdd = 7; 
        targetDate.setDate(cairoNow.getDate() + daysToAdd);
      }
    }
    setTrialDate(getEgyptDateString(targetDate));
  }, [trialDay]); 

  const fetchInitialData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    setCurrentUserId(user.id);
    const { data: profile } = await supabase.from('profiles').select('full_name, role, accounting_whatsapp_link').eq('id', user.id).single();
    const masterStatus = profile?.role === 'master' || profile?.role === 'admin';
    setIsMaster(masterStatus);
    setCurrentUser(profile?.full_name || 'موظف');
    setAccountingLink(profile?.accounting_whatsapp_link || '');

    if (masterStatus) {
      const { data: sups } = await supabase.from('profiles').select('id, full_name').in('role', ['supervisor', 'master', 'admin']);
      if (sups) setSupervisorsList(sups);
    }

    await fetchTrialsData(user.id, masterStatus);
  };

  const fetchTrialsData = async (userId: string, masterStatus: boolean) => {
    let trialsQuery = supabase
      .from('trials')
      .select('*, teachers(full_name, gender, zoom_link, whatsapp_group_link), supervisor_id')
      .eq('is_deleted', showTrash)
      .order('trial_date', { ascending: false });

    if (!masterStatus) {
      trialsQuery = trialsQuery.eq('supervisor_id', userId);
    }

    let teachersQuery = supabase
      .from('teachers')
      .select('id, full_name, gender, zoom_link, whatsapp_group_link, supervisor_id')
      .eq('is_active', true)
      .eq('is_deleted', false);

    if (!masterStatus) {
      teachersQuery = teachersQuery.eq('supervisor_id', userId);
    }

    const [tDataRes, teachRes] = await Promise.all([trialsQuery, teachersQuery]);

    if (tDataRes.data) setRawTrials(tDataRes.data);
    if (teachRes.data) setTeachers(teachRes.data);
  };

  const trials = useMemo(() => {
    if (isMaster && selectedSupFilter !== 'all') {
      return rawTrials.filter(t => t.supervisor_id === selectedSupFilter);
    }
    return rawTrials;
  }, [rawTrials, isMaster, selectedSupFilter]);

  const teacherTrialCounts = useMemo(() => {
    const counts: { [key: string]: number } = {};
    trials.forEach(t => {
      if (t.status === 'pending' && !t.is_deleted && t.teacher_id) {
        counts[t.teacher_id] = (counts[t.teacher_id] || 0) + 1;
      }
    });
    return counts;
  }, [trials]);

  const handleSaveAccountingLink = async () => {
    if (!accountingLink) return showToast('يرجى إدخال الرابط أولاً', 'error');
    const { error } = await supabase.from('profiles').update({ accounting_whatsapp_link: accountingLink }).eq('id', currentUserId);
    if (!error) {
      showToast('تم حفظ رابط جروب الحسابات الخاص بك بنجاح! 💾', 'success');
      setShowAccountingInput(false);
    } else {
      showToast('حدث خطأ أثناء حفظ الرابط', 'error');
    }
  };

  const filteredTrials = useMemo(() => {
    let filtered = trials;
    if (searchQuery) filtered = filtered.filter(t => t.student_name?.toLowerCase().includes(searchQuery.toLowerCase()));
    if (filterStatus !== 'all') filtered = filtered.filter(t => t.status === filterStatus);
    if (filterTeacher !== 'all') filtered = filtered.filter(t => t.teacher_id === filterTeacher);
    if (filterDate) filtered = filtered.filter(t => t.trial_date === filterDate);
    return filtered;
  }, [trials, searchQuery, filterStatus, filterTeacher, filterDate]);

  const paginatedTrials = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredTrials.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredTrials, currentPage]);

  const totalPages = Math.ceil(filteredTrials.length / ITEMS_PER_PAGE) || 1;

  const filteredTeachersCombobox = useMemo(() => {
    if (!teacherSearch) return teachers;
    return teachers.filter(t => t.full_name.toLowerCase().includes(teacherSearch.toLowerCase()));
  }, [teachers, teacherSearch]);

  const filteredEditTeachersCombobox = useMemo(() => {
    if (!editTeacherSearch) return teachers;
    return teachers.filter(t => t.full_name.toLowerCase().includes(editTeacherSearch.toLowerCase()));
  }, [teachers, editTeacherSearch]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedTrials(paginatedTrials.map(t => t.id));
    } else {
      setSelectedTrials([]);
    }
  };

  const handleSelectTrial = (trialId: string) => {
    setSelectedTrials(prev => 
      prev.includes(trialId) ? prev.filter(id => id !== trialId) : [...prev, trialId]
    );
  };

  const handleBulkStatusUpdate = async (newStatus: string) => {
    if (selectedTrials.length === 0) return;
    const statusNames: any = { 'pending': 'في الانتظار', 'failed': 'فشل' };
    
    if (!confirm(`هل أنت متأكد من تغيير حالة ${selectedTrials.length} ترايل إلى "${statusNames[newStatus]}"؟`)) return;
    
    setBulkLoading(true);
    const { error } = await supabase.from('trials').update({ status: newStatus }).in('id', selectedTrials);

    if (!error) {
      showToast(`تم تحديث حالة ${selectedTrials.length} ترايل بنجاح!`, 'success');
      setSelectedTrials([]);
      fetchTrialsData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ أثناء التحديث الجماعي.', 'error');
    }
    setBulkLoading(false);
  };

  const handleBulkDeleteToggle = async () => {
    if (selectedTrials.length === 0) return;
    const actionText = showTrash ? 'استرجاع' : 'نقل للسلة';
    
    if (!confirm(`هل أنت متأكد من ${actionText} ${selectedTrials.length} ترايل؟`)) return;

    setBulkLoading(true);
    const { error } = await supabase.from('trials').update({ is_deleted: !showTrash }).in('id', selectedTrials);

    if (!error) {
      showToast(`تم ${actionText} ${selectedTrials.length} ترايل بنجاح!`, 'success');
      setSelectedTrials([]);
      fetchTrialsData(currentUserId, isMaster);
    } else {
      showToast(`حدث خطأ أثناء الإجراء الجماعي.`, 'error');
    }
    setBulkLoading(false);
  };

  const handleEmptyTrash = async () => {
    if (!confirm('🚨 تحذير: سيتم مسح الترايلات المحذوفة نهائياً من قاعدة البيانات. الاستمرار؟')) return;
    if (!confirm('تأكيد أخير: هل أنت متأكد من تنظيف السلة؟ 🧨')) return;
    
    setBulkLoading(true);
    const { error } = await supabase.from('trials').delete().eq('is_deleted', true);
    
    if (!error) {
      showToast('تم تنظيف السلة بالكامل! 🧹', 'success');
      fetchTrialsData(currentUserId, isMaster);
      setSelectedTrials([]);
    } else {
      showToast('حدث خطأ أثناء التنظيف.', 'error');
    }
    setBulkLoading(false);
  };

  const handleHardDeleteSingle = async (trialId: string) => {
    if (!confirm('⚠️ تحذير: سيتم مسح هذا الترايل نهائياً. هل أنت متأكد؟')) return;
    const { error } = await supabase.from('trials').delete().eq('id', trialId);
    if (!error) {
      showToast('تم الحذف النهائي بنجاح 🧹', 'success');
      fetchTrialsData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ أثناء الحذف.', 'error');
    }
  };

  const parseSafeString = (val: any) => {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (Array.isArray(val)) return val.map(item => typeof item === 'object' ? Object.values(item).join(' ') : item).join(' و ');
    if (typeof val === 'object') return Object.values(val).join(' - ');
    return String(val);
  };

  const formatToAMPM = (time24: string) => {
    if (!time24) return '';
    const [hourString, minute] = time24.split(':');
    let hour = parseInt(hourString, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12;
    hour = hour ? hour : 12; 
    return `${hour}:${minute} ${ampm}`;
  };

  const handleSmartParse = async () => {
    if (!rawMessage) return showToast("يرجى لصق رسالة الترايل أولاً!", "error");
    setLoading(true);
    try {
      const enhancedPrompt = `استخرج البيانات من الرسالة. ملاحظة هامة جداً: أرجع "وقتنا/localTime" بصيغة 24 ساعة (HH:mm) فقط ليتوافق مع input type time. بينما "وقت الطالب/studentTime" أرجعه كما هو مع الـ AM/PM والمنطقة الزمنية (مثال: 7:00 PM EST).\nالرسالة: ${rawMessage}`;
      
      const response = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawMessage: enhancedPrompt })
      });
      
      const parsed = await response.json();
      if (!response.ok) throw new Error(parsed.error || "تعذر الاتصال بالذكاء الاصطناعي");

      if(parsed.studentInfo) setStudentInfo(parseSafeString(parsed.studentInfo));
      if(parsed.subjects) setSubjects(parseSafeString(parsed.subjects));
      if(parsed.studentTime) setStudentTime(parseSafeString(parsed.studentTime));
      if(parsed.localTime) setLocalTime(parseSafeString(parsed.localTime));
      if(parsed.trialDay) setTrialDay(parseSafeString(parsed.trialDay));

      if (parsed.teacherName) {
        const safeTeacherName = parseSafeString(parsed.teacherName);
        const matched = teachers.find(t => t.full_name.includes(safeTeacherName) || safeTeacherName.includes(t.full_name.split(' ')[0]));
        if (matched) {
          setTeacherId(matched.id);
          setTeacherSearch(matched.full_name);
        }
      }

      showToast("🤖 تمت القراءة والتفريغ بنجاح!", "success");
    } catch (error: any) {
      showToast("تعذر التحليل: " + error.message, "error");
    }
    setLoading(false);
  };

  const handleAddTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const validation = trialSchema.safeParse({
      studentInfo,
      subjects,
      teacherId,
      familyGroupLink: familyGroupLink.trim(),
      trialDate,
      localTime,
      studentTime
    });

    if (!validation.success) {
      showToast(validation.error.issues[0].message, 'error');
      setLoading(false);
      return;
    }

    const validatedData = validation.data;
    const uniqueId = `TR-${Date.now()}`; 
    const selectedTeacher = teachers.find(t => t.id === validatedData.teacherId);

    const { error } = await supabase.from('trials').insert([{ 
      id: uniqueId, 
      supervisor_id: currentUserId || null,
      student_name: validatedData.studentInfo,
      subjects: validatedData.subjects || '',
      teacher_id: validatedData.teacherId, 
      trial_date: validatedData.trialDate || EGYPT_TODAY_STR,
      family_group_link: validatedData.familyGroupLink || '',
      created_by_user: currentUser,
      status: 'pending',
      local_time: validatedData.localTime || '',
      student_time: validatedData.studentTime || '',
      is_deleted: false
    }]);

    if (error) {
      showToast('حدث خطأ أثناء الإضافة.', 'error');
    } else {
      const zoomLink = selectedTeacher?.zoom_link || '[يرجى إضافة رابط زووم للمعلم]';
      const titleEn = selectedTeacher?.gender === 'female' ? 'Ms.' : 'Mr.';
      const formattedLocalTime = formatToAMPM(validatedData.localTime || '');

      const teacherMsg = `السلام عليكم ورحمة الله وبركاته،\nيوجد حصة تجريبية جديدة:\nالطلاب: ${validatedData.studentInfo}\nالمادة: ${validatedData.subjects}\nيوم الحصة: ${trialDay}\nالموعد بتوقيت الطالب: ${validatedData.studentTime}\nالموعد بتوقيتنا: ${formattedLocalTime}\nمناسب مع حضرتك؟`;
      
      const familyMsg = `You have been scheduled with teacher ${titleEn} ${selectedTeacher?.full_name}, and your session is ${trialDay}, in shaa Allah, at ${validatedData.studentTime} your time. Please join using the permanent link below — this link will be used for all future sessions👇\n${zoomLink}`;
      
      setGeneratedMessages({ teacherMsg, familyMsg, teacherWhatsApp: selectedTeacher?.whatsapp_group_link, familyWhatsApp: validatedData.familyGroupLink });
      
      localStorage.removeItem(`wahy_trial_draft_${currentUserId}`);
      setRawMessage(''); setStudentInfo(''); setSubjects(''); setFamilyGroupLink(''); setTeacherSearch(''); setTeacherId(''); setLocalTime(''); setStudentTime('');
      showToast('تم حجز الترايل بنجاح!', 'success');
      fetchTrialsData(currentUserId, isMaster);
      setIsAddFormOpen(false); 
    }
    setLoading(false);
  };

  const sendToWhatsApp = (text: string, link: string) => {
    navigator.clipboard.writeText(text);
    if(link && link.includes('http')) {
      window.open(link, '_blank');
      showToast('تم النسخ وفتح الجروب! 🚀', 'success');
    } else {
      showToast('تم النسخ! (رابط الجروب غير متوفر)', 'error');
    }
  };

  const openEditModal = (trial: any) => {
    setEditingTrial(trial);
    setEditStudentInfo(trial.student_name || '');
    setEditSubjects(trial.subjects || '');
    setEditTeacherId(trial.teacher_id || '');
    setEditFamilyGroupLink(trial.family_group_link || '');
    setEditTrialDate(trial.trial_date || '');
    setEditLocalTime(trial.local_time || ''); 
    setEditStudentTime(trial.student_time || trial.studentTime || '');
    
    if (trial.teacher_id) {
      const selected = teachers.find(t => t.id === trial.teacher_id);
      if (selected) setEditTeacherSearch(selected.full_name);
    } else {
      setEditTeacherSearch('');
    }
  };

  const handleGenerateSavedMessages = (trial: any) => {
      if (!trial) return;
      
      const teacher = teachers.find(t => t.id === trial.teacher_id);
      const zoomLink = teacher?.zoom_link || '[يرجى إضافة رابط زووم للمعلم]';
      const titleEn = teacher?.gender === 'female' ? 'Ms.' : 'Mr.';
      const formattedLocalTime = formatToAMPM(trial.local_time || '');
      
      // 💡 التصحيح: استخدام دالة تسمية الأيام بدقة بدلاً من اسم اليوم فقط
      const dayName = getRelativeDateLabel(trial.trial_date);

      const teacherMsg = `السلام عليكم ورحمة الله وبركاته،\nيوجد حصة تجريبية جديدة:\nالطلاب: ${trial.student_name}\nالمادة: ${trial.subjects}\nيوم الحصة: ${dayName}\nالموعد بتوقيت الطالب: ${trial.student_time}\nالموعد بتوقيتنا: ${formattedLocalTime}\nمناسب مع حضرتك؟`;
      
      const familyMsg = `You have been scheduled with teacher ${titleEn} ${teacher?.full_name || 'N/A'}, and your session is ${dayName}, in shaa Allah, at ${trial.student_time} your time. Please join using the permanent link below — this link will be used for all future sessions👇\n${zoomLink}`;

      setViewingMessages({
          teacherMsg, 
          familyMsg, 
          teacherWhatsApp: teacher?.whatsapp_group_link, 
          familyWhatsApp: trial.family_group_link,
          studentName: trial.student_name
      });
  };

  const handleUpdateTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrial) return;
    setEditLoading(true);

    const validation = trialSchema.safeParse({
      studentInfo: editStudentInfo,
      subjects: editSubjects,
      teacherId: editTeacherId,
      familyGroupLink: editFamilyGroupLink.trim(),
      trialDate: editTrialDate,
      localTime: editLocalTime,
      studentTime: editStudentTime
    });

    if (!validation.success) {
      showToast(validation.error.issues[0].message, 'error');
      setEditLoading(false);
      return;
    }

    const validatedData = validation.data;

    const { error } = await supabase
      .from('trials')
      .update({
        student_name: validatedData.studentInfo,
        subjects: validatedData.subjects || '',
        teacher_id: validatedData.teacherId,
        family_group_link: validatedData.familyGroupLink || '',
        trial_date: validatedData.trialDate || '',
        local_time: validatedData.localTime || '',
        student_time: validatedData.studentTime || ''
      })
      .eq('id', editingTrial.id);

    if (error) {
      showToast('حدث خطأ أثناء التحديث', 'error');
    } else {
      showToast('تم تحديث بيانات الترايل بنجاح!', 'success');
      setEditingTrial(null);
      fetchTrialsData(currentUserId, isMaster);
    }
    setEditLoading(false);
  };

  const handleToggleDelete = async (trialId: string, currentDeletedState: boolean) => {
    const actionText = currentDeletedState ? 'استرجاع' : 'نقل للسلة';
    if (!confirm(`هل أنت متأكد من ${actionText}؟`)) return;

    const { error } = await supabase
      .from('trials')
      .update({ is_deleted: !currentDeletedState })
      .eq('id', trialId);

    if (!error) {
      showToast(`تم ${actionText} بنجاح`, 'success');
      fetchTrialsData(currentUserId, isMaster);
    } else {
      showToast(`حدث خطأ أثناء الإجراء`, 'error');
    }
  };

  const toggleScheduleDay = (id: number) => {
    setScheduleDays(prev => prev.includes(id) ? prev.filter(d => d !== id) : [...prev, id]);
  };

  // ==========================================
  // دالة تأكيد الاشتراك + إضافة الجدول (Dual Insertion)
  // ==========================================
  const handleConfirmSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionsCount || !hourlyRate) return showToast('يرجى إكمال التفاصيل المالية', 'error');
    if (scheduleDays.length === 0) return showToast('يرجى تحديد أيام الحصص في الجدول', 'error');
    
    // التعديل الذكي: التحقق من إدخال الوقت لكل يوم تم اختياره
    const hasMissingTimes = scheduleDays.some(day => !scheduleTimes[day]);
    if (hasMissingTimes) return showToast('يرجى تحديد وقت لكل يوم من الأيام المختارة', 'error');
    
    // 1. إضافة الطالب في جدول students
    const { data: insertedStudents, error: studentError } = await supabase.from('students').insert([{
      supervisor_id: currentUserId || null, 
      student_name: subscribingTrial.student_name || 'بدون اسم',
      family_name: subscribingTrial.student_name || 'بدون اسم',
      age: '',
      subjects: subscribingTrial.subjects || '',
      teacher_id: subscribingTrial.teacher_id,
      family_group_link: subscribingTrial.family_group_link || '',
      subscription_date: subscriptionDate,
      sessions_count: parseInt(sessionsCount),
      session_duration: parseInt(sessionDuration),
      hourly_rate: parseFloat(hourlyRate),
      billing_status: 'paid',
      status: 'active',
      timezone: studentTimezone, // حفظ المنطقة الزمنية
      is_deleted: false
    }]).select();

    if(studentError || !insertedStudents || insertedStudents.length === 0) {
      console.error(studentError);
      return showToast('حدث خطأ أثناء إنشاء ملف الطالب', 'error');
    }

    const newStudent = insertedStudents[0];

    // 2. تحديث حالة الترايل إلى نجاح
    await supabase.from('trials').update({ 
      status: 'success',
      student_id: newStudent.id,
      sessions_count: parseInt(sessionsCount),
      session_duration: parseInt(sessionDuration),
      hourly_rate: parseFloat(hourlyRate),
      subscription_date: subscriptionDate,
      timezone: studentTimezone // لتحديث المنطقة الزمنية للترايل القديم
    }).eq('id', subscribingTrial.id);

    // 3. الأتمتة المزدوجة: توزيع الحصص على جدول schedules بمرونة كاملة لكل يوم بوقته
    const schedulePayload = scheduleDays.map(dayId => {
      const dayObj = WEEK_DAYS.find(d => d.id === dayId);
      const dailyLocalTime = scheduleTimes[dayId]; // أخذ الوقت الخاص بهذا اليوم تحديداً
      const timeEgypt = getEgyptTimeFromLocal(dailyLocalTime, studentTimezone);
      
      return {
          student_id: newStudent.id,
          teacher_id: subscribingTrial.teacher_id,
          supervisor_id: currentUserId || null,
          day_of_week: dayObj?.name || 'غير محدد',
          day_number: dayId,
          time_egypt: timeEgypt,
          student_local_time: dailyLocalTime,
          duration: parseInt(sessionDuration),
          timezone: studentTimezone,
          is_active: true
      };
    });

    const { error: scheduleError } = await supabase.from('schedules').insert(schedulePayload);
    if (scheduleError) {
      console.error("Schedule Error:", scheduleError);
      showToast('تمت إضافة الطالب ولكن حدث خطأ في الجدول!', 'error');
    } else {
      showToast('تم الاشتراك وجدولة الحصص بنجاح! 🎉', 'success');
    }
    
    // إنشاء رسالة الحسابات
    const titleAr = subscribingTrial.teachers?.gender === 'female' ? 'أستاذة' : 'أستاذ';
    const msg = `🍀 اسم الأسرة:  ${subscribingTrial.student_name}\n🍀 المعلم: ${titleAr} ${subscribingTrial.teachers?.full_name}\n🍀 عدد الحصص: ${sessionsCount} (شهري)\n🍀 مدة كل حصة: ${sessionDuration} دقيقة\n🍀 سعر الساعه: ${hourlyRate}\n🍀 تاريخ الاشتراك: ${new Date(subscriptionDate).toLocaleDateString('en-GB')}`;
    
    setInvoiceData({
      student_id: newStudent.id,
      student_name: subscribingTrial.student_name || 'بدون اسم',
      teachers: subscribingTrial.teachers,
      sessions_count: parseInt(sessionsCount),
      session_duration: parseInt(sessionDuration),
      hourly_rate: parseFloat(hourlyRate),
      subscription_date: subscriptionDate
    });

    setAccountMessage(msg);
    
    // تفريغ البيانات لضمان عدم تداخلها
    setSubscribingTrial(null);
    setScheduleDays([]);
    setScheduleTimes({}); // مسح كل الأوقات
    setStudentTimezone('EST');

    fetchTrialsData(currentUserId, isMaster); 
  };
  // ==========================================

  const handleFailTrial = async (trialId: string) => {
    if(confirm('هل أنت متأكد أن الترايل لم ينجح؟')) {
      await supabase.from('trials').update({ status: 'failed' }).eq('id', trialId);
      showToast('تم تحديث الحالة.', 'success');
      fetchTrialsData(currentUserId, isMaster);
    }
  };

  const handleExportCSV = () => {
    if (filteredTrials.length === 0) {
      showToast('لا توجد بيانات لتصديرها', 'error');
      return;
    }

    const headers = ['اسم الطالب / الأسرة', 'المعلم', 'المادة', 'تاريخ الحصة', 'توقيتنا (المحلي)', 'توقيت الطالب', 'الحالة', 'رابط WhatsApp', 'تم الإنشاء بواسطة'];
    
    const rows = filteredTrials.map(t => [
      `"${(t.student_name || '').replace(/"/g, '""')}"`,
      `"${(t.teachers?.full_name || 'غير محدد').replace(/"/g, '""')}"`,
      `"${(t.subjects || '').replace(/"/g, '""')}"`,
      `"${t.trial_date || ''}"`,
      `"${t.local_time || ''}"`,
      `"${(t.student_time || t.studentTime || '').replace(/"/g, '""')}"`,
      t.status === 'pending' ? 'في الانتظار' : t.status === 'success' ? 'اشترك' : 'فشل',
      `"${(t.family_group_link || '').replace(/"/g, '""')}"`,
      `"${(t.created_by_user || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Wahy_Trials_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('تم تصدير ملف إكسل الترايلات بنجاح! 📊', 'success');
  };

  const generatePDF = async () => {
    if (!invoiceData) return;
    setIsSavingInvoice(true);

    const hours = (invoiceData.sessions_count * invoiceData.session_duration) / 60;
    const total = hours * invoiceData.hourly_rate;

    if (invoiceData.student_id) {
      await supabase.from('student_invoices').insert([{
        student_id: invoiceData.student_id,
        supervisor_id: currentUserId || null,
        invoice_date: new Date().toISOString().split('T')[0],
        total_hours: hours,
        hourly_rate: invoiceData.hourly_rate || 0,
        total_amount: total,
        currency: 'USD',
        status: 'paid'
      }]);
    }

    setIsSavingInvoice(false);

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('يرجى السماح بفتح النوافذ المنبثقة لطباعة الفاتورة', 'error');
      return;
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="en" dir="ltr">
      <head>
        <meta charset="UTF-8">
        <title>Invoice - ${invoiceData.student_name}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 40px; color: #333; max-width: 800px; margin: auto; }
          .header { text-align: center; border-bottom: 2px solid #C5A059; padding-bottom: 20px; margin-bottom: 30px; }
          .logo { max-width: 90px; height: auto; margin-bottom: 12px; }
          .header h1 { color: #C5A059; margin: 0; font-size: 28px; }
          .header p { color: #666; margin: 5px 0 0; font-size: 14px; }
          .details { margin-bottom: 30px; }
          .details table { width: 100%; border-collapse: collapse; }
          .details th, .details td { padding: 12px; border-bottom: 1px solid #ddd; text-align: left; font-size: 14px; }
          .details th { background-color: #f9f9f9; color: #444; }
          .total { text-align: right; font-size: 18px; font-weight: bold; margin-top: 30px; color: #12151c; }
          .footer { text-align: center; margin-top: 50px; font-size: 12px; color: #888; border-top: 1px solid #eee; padding-top: 20px; }
        </style>
      </head>
      <body>
        <div class="header">
          <img src="/Logo.png" alt="Wahy Academy Logo" class="logo" onerror="this.style.display='none'" />
          <h1>Wahy Academy</h1>
          <p>Educational Subscription Invoice</p>
        </div>
        <div class="details">
          <table>
            <tr><th>Description</th><th>Details</th></tr>
            <tr><td>Student Name</td><td><b>${invoiceData.student_name}</b></td></tr>
            <tr><td>Teacher Name</td><td>${invoiceData.teachers?.full_name || 'N/A'}</td></tr>
            <tr><td>Subscription Start Date</td><td>${invoiceData.subscription_date ? new Date(invoiceData.subscription_date).toLocaleDateString('en-GB') : 'N/A'}</td></tr>
            <tr><td>Invoice Duration</td><td>One Month</td></tr>
            <tr><td>Total Monthly Sessions</td><td>${invoiceData.sessions_count || 0} sessions</td></tr>
            <tr><td>Duration of Each Session</td><td>${invoiceData.session_duration || 0} minutes (${hours.toFixed(1)} hours total)</td></tr>
            <tr><td>Hourly Rate</td><td>$${invoiceData.hourly_rate || 0} USD</td></tr>
          </table>
        </div>
        <div class="total">
          Total Amount Due: $${total.toFixed(2)} USD
        </div>
        <div class="footer">
          <p>Thank you for choosing Wahy Academy. Jazakumullahu khairan!</p>
        </div>
        <script>
          window.onload = function() { window.print(); }
        </script>
      </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
    showToast('تم حفظ الفاتورة وطباعتها بنجاح 📄', 'success');
  };

  return (
    <div className="p-4 md:p-6 space-y-6 pb-24 scroll-smooth">
      <style dangerouslySetInnerHTML={{__html: `
        input[type="date"], input[type="time"] { color-scheme: dark; }
        input[type="date"]::-webkit-calendar-picker-indicator, input[type="time"]::-webkit-calendar-picker-indicator { cursor: pointer; opacity: 0.8; transition: 0.2s; }
        input[type="date"]::-webkit-calendar-picker-indicator:hover, input[type="time"]::-webkit-calendar-picker-indicator:hover { opacity: 1; }
        @keyframes slideInDown { from { transform: translateY(-100%); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .toast-enter { animation: slideInDown 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
      `}} />
      
      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm toast-enter flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

      {selectedTrials.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#161a22] border border-[#C5A059] shadow-[0_10px_40px_rgba(0,0,0,0.6)] rounded-2xl px-4 py-3 flex items-center justify-between sm:justify-center gap-3 sm:gap-6 w-[95%] sm:w-auto overflow-x-auto whitespace-nowrap">
          <span className="bg-[#C5A059] text-[#12151c] font-bold px-3 py-1.5 rounded-lg text-sm">
            {selectedTrials.length} محدد
          </span>
          
          {!showTrash ? (
            <div className="flex gap-2">
              <button disabled={bulkLoading} onClick={() => handleBulkStatusUpdate('pending')} className="bg-blue-900/40 text-blue-400 hover:bg-blue-600 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-blue-900/50">في الانتظار ⏳</button>
              <button disabled={bulkLoading} onClick={() => handleBulkStatusUpdate('failed')} className="bg-red-900/40 text-red-400 hover:bg-red-600 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-red-900/50">فشل ❌</button>
              <div className="w-px bg-[#232936] mx-1"></div>
              <button disabled={bulkLoading} onClick={handleBulkDeleteToggle} className="bg-red-900/20 text-red-400 hover:bg-red-700 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors">نقل للسلة 🗑️</button>
            </div>
          ) : (
            <button disabled={bulkLoading} onClick={handleBulkDeleteToggle} className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white px-4 py-1.5 rounded-lg text-xs font-bold transition-colors">
              استرجاع للكل ♻️
            </button>
          )}
        </div>
      )}

      {/* شريط العنوان والفلتر التنفيذي للمدير */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-[#161a22] border border-[#232936] p-4 rounded-xl shadow-sm">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-200">
            {showTrash ? '🗑️ سلة محذوفات الترايلات' : 'نظام حجز الترايلات'}
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            {showTrash ? 'ترايلات تم نقلها للسلة (يمكن استرجاعها)' : `أتمتة الحصص التجريبية والمراسلات (${filteredTrials.length} ترايل معروض)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          {isMaster && (
            <div className="flex items-center gap-2 bg-[#0d1015] border border-[#232936] px-3 py-1.5 rounded-lg">
              <span className="text-xs font-bold text-[#C5A059]">عرض بيانات المشرف:</span>
              <select
                value={selectedSupFilter}
                onChange={(e) => setSelectedSupFilter(e.target.value)}
                className="bg-[#0d1015] text-white text-xs font-bold outline-none cursor-pointer border border-[#232936] rounded px-2 py-1"
              >
                <option value="all" className="bg-[#161a22] text-white">كل المشرفين (رؤية شاملة)</option>
                {supervisorsList.map(sup => (
                  <option key={sup.id} value={sup.id} className="bg-[#161a22] text-white">{sup.full_name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex gap-2">
            {!showTrash && !isMaster && (
              <button
                onClick={() => setIsAddFormOpen(!isAddFormOpen)}
                className="px-4 py-2.5 rounded-lg font-bold text-sm transition-all bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/50 hover:bg-[#C5A059] hover:text-[#12151c] flex items-center gap-2"
              >
                <span>{isAddFormOpen ? '➖ إغلاق النموذج' : '➕ إضافة ترايل جديد'}</span>
              </button>
            )}
            {!showTrash && (
              <button
                onClick={handleExportCSV}
                className="px-4 py-2.5 rounded-lg font-bold text-sm transition-all bg-emerald-600/20 text-emerald-400 border border-emerald-600/50 hover:bg-emerald-600 hover:text-white flex items-center gap-2"
              >
                <span>📊 تصدير Excel</span>
              </button>
            )}
            {showTrash && trials.length > 0 && (
              <button
                onClick={handleEmptyTrash}
                disabled={bulkLoading}
                className="px-4 py-2.5 rounded-lg font-bold text-sm transition-all bg-red-600/20 text-red-400 border border-red-600/50 hover:bg-red-600 hover:text-white flex items-center gap-2"
              >
                <span>🧨 تنظيف السلة</span>
              </button>
            )}
            <button
              onClick={() => setShowTrash(!showTrash)}
              className={`px-4 py-2.5 rounded-lg font-bold text-sm transition-all flex items-center gap-2 ${
                showTrash 
                  ? 'bg-blue-600/20 text-blue-400 border border-blue-600/50 hover:bg-blue-600 hover:text-white' 
                  : 'bg-[#232936] text-gray-300 border border-[#232936] hover:bg-[#1b212b]'
              }`}
            >
              <span>{showTrash ? '📝 عرض الترايلات الحالية' : '🗑️ سلة المحذوفات'}</span>
            </button>
          </div>
        </div>
      </div>

      {!showTrash && isAddFormOpen && !isMaster && (
        <div className="animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-gradient-to-r from-[#161a22] to-[#1b212b] border border-blue-900/50 rounded-xl p-4 sm:p-6 shadow-[0_0_15px_rgba(59,130,246,0.1)] relative overflow-hidden mb-6">
            <div className="absolute top-0 right-0 w-1.5 h-full bg-blue-500"></div>
            <h2 className="text-base sm:text-lg font-bold text-blue-400 mb-3 flex items-center gap-2">🤖 المحلل الذكي (Groq Systems)</h2>
            <div className="flex flex-col md:flex-row gap-4">
              <textarea 
                value={rawMessage} onChange={(e) => setRawMessage(e.target.value)}
                placeholder="انسخ رسالة أ. مصطفى هنا... وسيقوم الذكاء الاصطناعي بتفريغها فوراً!"
                className="w-full h-24 bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-blue-500 resize-none leading-relaxed"
              />
              <button type="button" onClick={handleSmartParse} disabled={loading} className="md:w-32 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/50 font-bold rounded-lg transition-colors flex flex-col items-center justify-center gap-1 p-3">
                <span className="text-2xl">⚡</span><span className="text-sm">{loading ? 'يقرأ...' : 'تحليل سريع'}</span>
              </button>
            </div>
          </div>

          <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl p-4 sm:p-6 shadow-lg">
            <h2 className="text-base sm:text-lg font-bold text-white mb-4 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#C5A059]"></span> بيانات الترايل (الحفظ التلقائي يعمل 💾)
            </h2>
            <form onSubmit={handleAddTrial} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-start">
              <div className="col-span-1 md:col-span-2">
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">أسماء الطلاب والأعمار</label>
                <input type="text" value={studentInfo} onChange={(e) => setStudentInfo(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" required />
              </div>
              <div className="col-span-1">
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">المادة المطلوبة</label>
                <input type="text" value={subjects} onChange={(e) => setSubjects(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
              </div>
              
              <div className="col-span-1 relative" ref={dropdownRef}>
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">تعيين المعلم</label>
                <div className="relative">
                  <input
                    type="text"
                    value={teacherSearch}
                    onChange={(e) => {
                      setTeacherSearch(e.target.value);
                      if(teacherId) setTeacherId('');
                      setIsTeacherDropdownOpen(true);
                    }}
                    onFocus={(e) => {
                      setIsTeacherDropdownOpen(true);
                      e.target.select();
                    }}
                    placeholder="ابحث عن معلم..."
                    className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059] pr-8"
                    required
                  />
                  {teacherId && (
                    <button 
                      type="button" 
                      onClick={() => { setTeacherId(''); setTeacherSearch(''); setIsTeacherDropdownOpen(true); }}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-red-400 text-lg transition-colors"
                      title="مسح الاختيار"
                    >
                      ✖
                    </button>
                  )}
                </div>

                {activeTeacherStats && teacherId && (
                  <div className="mt-2 bg-[#0d1015] border border-[#232936] rounded-md p-2 flex justify-between items-center text-[10px] sm:text-xs">
                    <span className="text-emerald-400 font-bold">{activeTeacherStats.students} طلاب</span>
                    <span className="text-blue-400 font-bold">{activeTeacherStats.hours} ساعة</span>
                    <span className="text-orange-400 font-bold">{activeTeacherStats.trials} ترايلات</span>
                  </div>
                )}

                {isTeacherDropdownOpen && filteredTeachersCombobox.length > 0 && (
                  <ul className="absolute z-20 w-full mt-1 bg-[#1b212b] border border-[#232936] rounded-lg max-h-48 overflow-y-auto shadow-xl text-sm">
                    {filteredTeachersCombobox.map((t) => {
                      const count = teacherTrialCounts[t.id] || 0;
                      return (
                        <li
                          key={t.id}
                          onClick={() => {
                            setTeacherId(t.id);
                            setTeacherSearch(t.full_name);
                            setIsTeacherDropdownOpen(false);
                          }}
                          className="px-4 py-2 hover:bg-[#232936] cursor-pointer text-white flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2">
                            <span className={`text-[9px] px-1.5 py-0.5 rounded ${t.gender === 'female' ? 'bg-pink-900/30 text-pink-400' : 'bg-blue-900/30 text-blue-400'}`}>
                              {t.gender === 'female' ? 'أستاذة' : 'أستاذ'}
                            </span>
                            <span>{t.full_name}</span>
                          </div>
                          <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                            count === 0 ? 'bg-emerald-900/40 text-emerald-400' :
                            count < 3 ? 'bg-blue-900/40 text-blue-400' :
                            'bg-orange-900/40 text-orange-400'
                          }`}>
                            {count} ترايل نشط
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              
              <div className="col-span-1 md:col-span-2">
                <label className="block text-emerald-400 text-xs sm:text-sm font-bold mb-2">رابط جروب الأسرة (WhatsApp)</label>
                <input type="text" value={familyGroupLink} onChange={(e) => setFamilyGroupLink(e.target.value)} placeholder="https://chat.whatsapp.com/..." className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-emerald-500" dir="ltr" />
              </div>
              
              <div className="col-span-1">
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">يوم الحصة</label>
                <select value={trialDay} onChange={(e) => setTrialDay(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2.5 rounded-lg text-sm appearance-none focus:border-[#C5A059]">
                  <option value="اليوم">اليوم</option><option value="غدًا">غدًا</option><option value="السبت">السبت</option><option value="الأحد">الأحد</option><option value="الإثنين">الإثنين</option><option value="الثلاثاء">الثلاثاء</option><option value="الأربعاء">الأربعاء</option><option value="الخميس">الخميس</option><option value="الجمعة">الجمعة</option>
                </select>
              </div>
              <div className="col-span-1">
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">تاريخ النظام</label>
                <input type="date" lang="en-GB" value={trialDate} onChange={(e) => setTrialDate(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
              </div>
              <div className="col-span-1">
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">توقيت الطالب (نص حر)</label>
                <input type="text" value={studentTime} onChange={(e) => setStudentTime(e.target.value)} placeholder="مثال: 7:00 PM EST" className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" dir="ltr" />
              </div>
              <div className="col-span-1">
                <label className="block text-blue-400 text-xs sm:text-sm font-bold mb-2">توقيتنا (24 ساعة)</label>
                <input type="time" value={localTime} onChange={(e) => setLocalTime(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" dir="ltr" required />
              </div>
              
              <div className="col-span-1 md:col-span-4 mt-2">
                <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3.5 rounded-lg flex items-center justify-center gap-2 text-sm sm:text-base">
                  <span>💾</span> حجز الترايل وإنشاء المراسلات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {generatedMessages && !showTrash && (
        <div className="bg-[#1b212b] border border-emerald-900/50 rounded-xl p-4 sm:p-6 shadow-xl animate-in fade-in slide-in-from-top-4">
          <div className="flex justify-between items-center mb-4 border-b border-emerald-900/30 pb-2">
            <h2 className="text-base sm:text-lg font-bold text-emerald-400">
              🚀 الأتمتة جاهزة! بضغطة زر أرسل الرسائل:
            </h2>
            <button onClick={() => setGeneratedMessages(null)} className="text-gray-400 hover:text-white text-xs bg-[#232936] px-2 py-1 rounded">إغلاق</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg flex flex-col justify-between">
              <h3 className="text-sm font-bold text-[#9BA5B5] mb-2">رسالة المعلم (عربي)</h3>
              <textarea readOnly value={generatedMessages.teacherMsg} className="w-full h-32 bg-transparent text-white text-sm resize-none outline-none mb-3" />
              <button onClick={() => sendToWhatsApp(generatedMessages.teacherMsg, generatedMessages.teacherWhatsApp)} className="w-full bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-600/50 font-bold py-2.5 rounded-lg transition-colors text-sm">
                نسخ وفتح جروب المعلم 📱
              </button>
            </div>
            <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg flex flex-col justify-between">
              <h3 className="text-sm font-bold text-[#9BA5B5] mb-2">رسالة الأسرة (إنجليزي)</h3>
              <textarea readOnly value={generatedMessages.familyMsg} className="w-full h-32 bg-transparent text-white text-sm resize-none outline-none mb-3 text-left" dir="ltr" />
              <button onClick={() => sendToWhatsApp(generatedMessages.familyMsg, generatedMessages.familyWhatsApp)} className="w-full bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/50 font-bold py-2.5 rounded-lg transition-colors text-sm">
                نسخ وفتح جروب الأسرة 📱
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-[#161a22] border border-[#232936] rounded-xl p-4 sm:p-6 shadow-lg space-y-4">
        <div className="flex justify-between items-center border-b border-[#232936] pb-3">
          <h3 className="text-sm font-bold text-[#9BA5B5] flex items-center gap-2">
            <span className="text-lg">🎛️</span> أدوات الفلترة والبحث
          </h3>
          {(searchQuery || filterStatus !== 'all' || filterTeacher !== 'all' || filterDate) && (
            <button 
              onClick={() => { setSearchQuery(''); setFilterStatus('all'); setFilterTeacher('all'); setFilterDate(''); }} 
              className="text-xs bg-red-900/20 text-red-400 hover:bg-red-600 hover:text-white px-3 py-1.5 rounded-lg font-bold transition-colors"
            >
              ❌ مسح الفلاتر
            </button>
          )}
        </div>
        <div className="flex flex-col lg:flex-row items-center gap-3">
          <div className="flex-1 w-full flex items-center gap-3 bg-[#0d1015] border border-[#232936] px-4 py-2.5 rounded-lg focus-within:border-[#C5A059] transition-colors">
            <span className="text-lg">🔍</span>
            <input 
              type="text" 
              value={searchQuery} 
              onChange={(e) => setSearchQuery(e.target.value)} 
              placeholder="ابحث باسم الطالب أو الأسرة..." 
              className="w-full bg-transparent border-none text-white focus:outline-none text-sm placeholder-gray-500" 
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-[#C5A059] flex-1 sm:w-32">
              <option value="all">كل الحالات</option>
              <option value="pending">⏳ في الانتظار</option>
              <option value="success">✅ اشترك</option>
              <option value="failed">❌ فشل</option>
            </select>
            <select value={filterTeacher} onChange={(e) => setFilterTeacher(e.target.value)} className="bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-[#C5A059] flex-1 sm:w-40">
              <option value="all">👨‍🏫 كل المعلمين</option>
              {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
            <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-[#C5A059] flex-1 sm:w-36" />
          </div>
        </div>
      </div>

      <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg overflow-hidden transition-all duration-300">
        <div 
          className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center cursor-pointer hover:bg-[#1b212b] transition-colors"
          onClick={() => setIsTableOpen(!isTableOpen)}
        >
          <h3 className="font-bold text-xs sm:text-sm text-[#9BA5B5] select-none">
            {showTrash ? 'الترايلات المحذوفة' : 'سجل الترايلات'} ({filteredTrials.length})
          </h3>
          <button className="text-[#C5A059] font-bold text-sm select-none">
            {isTableOpen ? '➖ إخفاء السجل' : '➕ عرض السجل'}
          </button>
        </div>
        
        {isTableOpen && (
          <div className="animate-in fade-in duration-200">
            <div className="overflow-x-auto">
              <table className="w-full text-right min-w-[850px] text-xs sm:text-sm">
                <thead className="bg-[#0d1015] text-[#6B7A90]">
                  <tr>
                    <th className="p-4 w-12 text-center">
                      <input 
                        type="checkbox" 
                        onChange={handleSelectAll} 
                        checked={selectedTrials.length === paginatedTrials.length && paginatedTrials.length > 0} 
                        className="w-4 h-4 rounded border-[#232936] bg-[#0d1015] accent-[#C5A059] cursor-pointer" 
                      />
                    </th>
                    <th className="p-4">الأسرة / الطالب</th>
                    <th className="p-4">المعلم</th>
                    <th className="p-4">التاريخ والوقت</th>
                    <th className="p-4 text-center">الحالة</th>
                    <th className="p-4 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232936]">
                  {paginatedTrials.map((trial) => {
                    // 👇 التصحيح: استخدام دوال الوقت الدقيقة لتقييم حالة الترايل (اليوم/غداً/متأخر)
                    const isOverdueNow = trial.status === 'pending' && (!trial.trial_date || trial.trial_date < getEgyptDateString()) && !showTrash;
                    
                    let displayDayStr = '';
                    if (trial.trial_date) {
                      const todayStr = getEgyptDateString();
                      
                      // حساب تاريخ الغد
                      const tomorrowObj = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo' }));
                      tomorrowObj.setDate(tomorrowObj.getDate() + 1);
                      const tomorrowStr = getEgyptDateString(tomorrowObj);
                      
                      // حساب تاريخ الأمس
                      const yesterdayObj = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo' }));
                      yesterdayObj.setDate(yesterdayObj.getDate() - 1);
                      const yesterdayStr = getEgyptDateString(yesterdayObj);

                      if (trial.trial_date === todayStr) {
                        displayDayStr = 'اليوم';
                      } else if (trial.trial_date === tomorrowStr) {
                        displayDayStr = 'غداً';
                      } else if (trial.trial_date === yesterdayStr) {
                        displayDayStr = 'أمس';
                      } else {
                        // طباعة اسم اليوم لباقي التواريخ
                        const daysMap = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
                        const d = new Date(trial.trial_date);
                        displayDayStr = daysMap[d.getDay()];
                      }
                    }

                    return (
                      <tr key={trial.id} className={`hover:bg-[#1b212b]/50 ${selectedTrials.includes(trial.id) ? 'bg-[#C5A059]/10' : ''}`}>
                        <td className="p-4 text-center">
                          <input 
                            type="checkbox" 
                            checked={selectedTrials.includes(trial.id)} 
                            onChange={() => handleSelectTrial(trial.id)} 
                            className="w-4 h-4 rounded border-[#232936] bg-[#0d1015] accent-[#C5A059] cursor-pointer" 
                          />
                        </td>
                        <td className="p-4 cursor-pointer" onClick={() => handleSelectTrial(trial.id)}>
                          <div className="font-bold text-white whitespace-nowrap">{trial.student_name}</div>
                          <div className="text-[10px] sm:text-xs text-gray-500 mt-1 whitespace-nowrap">بواسطة: {trial.created_by_user || 'غير معروف'}</div>
                        </td>
                        <td className="p-4 text-[#C5A059] font-semibold whitespace-nowrap flex items-center gap-1 h-full pt-6">
                          <span className={`text-[9px] px-1.5 py-0.5 rounded ${trial.teachers?.gender === 'female' ? 'bg-pink-900/30 text-pink-400' : 'bg-blue-900/30 text-blue-400'}`}>
                            {trial.teachers?.gender === 'female' ? 'أستاذة' : 'أستاذ'}
                          </span>
                          {trial.teachers?.full_name}
                        </td>
                        <td className={`p-4 font-semibold whitespace-nowrap ${isOverdueNow ? 'text-red-400' : 'text-gray-300'}`}>
                          {displayDayStr && <span className="bg-[#232936] px-2 py-0.5 rounded text-[10px] ml-2 text-white">{displayDayStr}</span>}
                          {trial.trial_date} <br/>
                          <span className="text-[10px] text-gray-400">{formatToAMPM(trial.local_time)}</span>
                          {trial.student_time && <span className="text-[10px] text-gray-500 block">({trial.student_time})</span>}
                          {isOverdueNow && <span className="text-[10px] sm:text-xs block text-red-400 font-bold">⚠️ متأخر</span>}
                        </td>
                        <td className="p-4 text-center whitespace-nowrap">
                          {trial.status === 'pending' && <span className="bg-blue-900/40 text-blue-400 px-2 py-1 rounded text-xs font-bold border border-blue-900/50">في الانتظار</span>}
                          {trial.status === 'success' && <span className="bg-emerald-900/40 text-emerald-400 px-2 py-1 rounded text-xs font-bold border border-emerald-900/50">اشترك</span>}
                          {trial.status === 'failed' && <span className="bg-red-900/40 text-red-400 px-2 py-1 rounded text-xs font-bold border border-red-900/50">فشل</span>}
                        </td>
                        <td className="p-4 flex justify-center gap-2 whitespace-nowrap">
                          {!showTrash ? (
                            <>
                              {trial.status === 'pending' && (
                                <button onClick={() => handleGenerateSavedMessages(trial)} title="عرض وإرسال الرسائل" className="bg-blue-900/20 hover:bg-blue-600 text-blue-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">
                                  رسائل 💬
                                </button>
                              )}
                              <button onClick={() => openEditModal(trial)} title="تعديل بيانات الترايل" className="bg-[#C5A059]/20 hover:bg-[#C5A059] text-[#C5A059] hover:text-[#12151c] px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">✏️</button>
                              
                              {trial.status === 'pending' && (
                                <>
                                  <button onClick={() => {
                                    setSubscribingTrial(trial);
                                    setScheduleTimes({}); // تهيئة وتفريغ الأوقات قبل الفتح
                                  }} className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">نجح 🍀</button>
                                  <button onClick={() => handleFailTrial(trial.id)} className="bg-orange-600/20 hover:bg-orange-600 text-orange-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">فشل ❌</button>
                                </>
                              )}
                              <button onClick={() => handleToggleDelete(trial.id, false)} title="نقل للسلة" className="bg-red-900/20 hover:bg-red-700 text-red-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">🗑️</button>
                            </>
                          ) : (
                            <>
                              <button onClick={() => handleToggleDelete(trial.id, true)} className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white px-3 py-1.5 rounded-lg font-bold transition-colors text-xs">♻️ استرجاع</button>
                              <button onClick={() => handleHardDeleteSingle(trial.id)} className="bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">❌ حذف نهائي</button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {paginatedTrials.length === 0 && (
                <div className="p-8 text-center text-gray-500 font-bold text-sm">
                  لا توجد بيانات مطابقة للبحث أو الفلتر المختار.
                </div>
              )}
            </div>
            
            {totalPages > 1 && (
              <div className="p-4 border-t border-[#232936] flex justify-between items-center bg-[#0d1015]">
                <button 
                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} 
                  disabled={currentPage === 1} 
                  className="bg-[#1b212b] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-bold border border-[#232936] hover:bg-[#232936] transition-colors"
                >
                  السابق
                </button>
                <span className="text-sm font-bold text-[#9BA5B5]">
                  صفحة {currentPage} من {totalPages}
                </span>
                <button 
                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} 
                  disabled={currentPage === totalPages} 
                  className="bg-[#1b212b] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-bold border border-[#232936] hover:bg-[#232936] transition-colors"
                >
                  التالي
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {viewingMessages && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-blue-900/50 rounded-2xl p-6 w-full max-w-4xl shadow-[0_0_30px_rgba(59,130,246,0.15)] max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-6 border-b border-[#232936] pb-3">
              <h2 className="text-lg font-bold text-blue-400 flex items-center gap-2">
                💬 رسائل المراسلة لـ ({viewingMessages.studentName})
              </h2>
              <button onClick={() => setViewingMessages(null)} className="text-gray-400 hover:text-white bg-[#232936] hover:bg-red-900/50 px-3 py-1.5 rounded-lg transition-colors text-sm font-bold">
                إغلاق ✖
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg flex flex-col justify-between">
                <h3 className="text-sm font-bold text-[#9BA5B5] mb-2">رسالة المعلم (عربي)</h3>
                <textarea readOnly value={viewingMessages.teacherMsg} className="w-full h-40 bg-transparent text-white text-sm resize-none outline-none mb-3" />
                <button onClick={() => sendToWhatsApp(viewingMessages.teacherMsg, viewingMessages.teacherWhatsApp)} className="w-full bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-600/50 font-bold py-2.5 rounded-lg transition-colors text-sm">
                  نسخ وفتح جروب المعلم 📱
                </button>
              </div>
              <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-lg flex flex-col justify-between">
                <h3 className="text-sm font-bold text-[#9BA5B5] mb-2">رسالة الأسرة (إنجليزي)</h3>
                <textarea readOnly value={viewingMessages.familyMsg} className="w-full h-40 bg-transparent text-white text-sm resize-none outline-none mb-3 text-left" dir="ltr" />
                <button onClick={() => sendToWhatsApp(viewingMessages.familyMsg, viewingMessages.familyWhatsApp)} className="w-full bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/50 font-bold py-2.5 rounded-lg transition-colors text-sm">
                  نسخ وفتح جروب الأسرة 📱
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editingTrial && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-lg shadow-[0_0_30px_rgba(197,160,89,0.25)] max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-[#C5A059] mb-4 flex items-center gap-2">
              ✏️ تعديل بيانات الترايل
            </h2>
            <form onSubmit={handleUpdateTrial} className="space-y-4">
              <div>
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">اسم الطالب / الأسرة</label>
                <input 
                  type="text" 
                  value={editStudentInfo} 
                  onChange={(e) => setEditStudentInfo(e.target.value)} 
                  className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" 
                  required 
                />
              </div>
              <div className="flex gap-4">
                <div className="w-1/2">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">تاريخ الحصة</label>
                  <input 
                    type="date" 
                    value={editTrialDate} 
                    onChange={(e) => setEditTrialDate(e.target.value)} 
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" 
                  />
                </div>
                <div className="w-1/2">
                  <label className="block text-blue-400 text-xs sm:text-sm font-bold mb-2">توقيتنا (24 ساعة)</label>
                  <input 
                    type="time" 
                    value={editLocalTime} 
                    onChange={(e) => setEditLocalTime(e.target.value)} 
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-blue-500" 
                    dir="ltr"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">توقيت الطالب (نص حر)</label>
                <input 
                  type="text" 
                  value={editStudentTime} 
                  onChange={(e) => setEditStudentTime(e.target.value)} 
                  className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" 
                  dir="ltr"
                />
              </div>
              
              <div className="relative" ref={editDropdownRef}>
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">تغيير المعلم</label>
                <div className="relative">
                  <input
                    type="text"
                    value={editTeacherSearch}
                    onChange={(e) => {
                      setEditTeacherSearch(e.target.value);
                      if(editTeacherId) setEditTeacherId('');
                      setIsEditTeacherDropdownOpen(true);
                    }}
                    onFocus={(e) => {
                      setIsEditTeacherDropdownOpen(true);
                      e.target.select();
                    }}
                    placeholder="ابحث عن معلم..."
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059] pr-8"
                    required
                  />
                  {editTeacherId && (
                    <button 
                      type="button" 
                      onClick={() => { setEditTeacherId(''); setEditTeacherSearch(''); setIsEditTeacherDropdownOpen(true); }}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-red-400 text-lg transition-colors"
                      title="مسح الاختيار"
                    >
                      ✖
                    </button>
                  )}
                </div>
                {isEditTeacherDropdownOpen && filteredEditTeachersCombobox.length > 0 && (
                  <ul className="absolute z-10 w-full mt-1 bg-[#1b212b] border border-[#232936] rounded-lg max-h-48 overflow-y-auto shadow-xl text-sm">
                    {filteredEditTeachersCombobox.map((t) => {
                      const count = teacherTrialCounts[t.id] || 0;
                      return (
                        <li
                          key={t.id}
                          onClick={() => {
                            setEditTeacherId(t.id);
                            setEditTeacherSearch(t.full_name);
                            setIsEditTeacherDropdownOpen(false);
                          }}
                          className="px-4 py-2 hover:bg-[#232936] cursor-pointer text-white flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2">
                            <span className={`text-[9px] px-1.5 py-0.5 rounded ${t.gender === 'female' ? 'bg-pink-900/30 text-pink-400' : 'bg-blue-900/30 text-blue-400'}`}>
                              {t.gender === 'female' ? 'أستاذة' : 'أستاذ'}
                            </span>
                            <span>{t.full_name}</span>
                          </div>
                          <span className="text-[10px] bg-blue-900/40 text-blue-400 px-2 py-0.5 rounded font-bold">
                            {count} نشط
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="flex gap-3 pt-3">
                <button type="submit" disabled={editLoading} className="flex-1 bg-gradient-to-r from-[#C5A059] to-[#D4AF37] text-[#12151c] font-bold py-2.5 rounded-lg text-sm">
                  {editLoading ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
                <button type="button" onClick={() => setEditingTrial(null)} className="flex-1 bg-gray-800 hover:bg-gray-700 text-white font-bold py-2.5 rounded-lg text-sm">
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {subscribingTrial && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-2xl shadow-[0_0_30px_rgba(197,160,89,0.3)] max-h-[95vh] overflow-y-auto animate-in zoom-in-95 duration-200">
            <h2 className="text-xl font-bold text-[#C5A059] mb-4 text-center">تأكيد اشتراك الأسرة وجدولة الحصص 🍀</h2>
            <form onSubmit={handleConfirmSubscription} className="space-y-5">
              
              {/* القسم الأول: التفاصيل المالية */}
              <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-xl space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2"><span className="text-emerald-400">💰</span> التفاصيل المالية</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[#9BA5B5] text-xs font-bold mb-2">عدد الحصص شهرياً</label>
                    <input type="number" value={sessionsCount} onChange={(e) => setSessionsCount(e.target.value)} className="w-full bg-[#1b212b] border border-[#232936] text-white px-4 py-2 rounded-lg text-sm" required />
                  </div>
                  <div>
                    <label className="block text-[#9BA5B5] text-xs font-bold mb-2">مدة الحصة</label>
                    <input type="number" value={sessionDuration} onChange={(e) => setSessionDuration(e.target.value)} className="w-full bg-[#1b212b] border border-[#232936] text-white px-4 py-2 rounded-lg text-sm" required />
                  </div>
                  <div>
                    <label className="block text-[#9BA5B5] text-xs font-bold mb-2">سعر الساعة</label>
                    <input type="number" step="0.5" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} className="w-full bg-[#1b212b] border border-[#232936] text-white px-4 py-2 rounded-lg text-sm" dir="ltr" required />
                  </div>
                  <div>
                    <label className="block text-[#9BA5B5] text-xs font-bold mb-2">تاريخ الاشتراك</label>
                    <input type="date" value={subscriptionDate} onChange={(e) => setSubscriptionDate(e.target.value)} className="w-full bg-[#1b212b] border border-[#232936] text-white px-4 py-2 rounded-lg text-sm" required />
                  </div>
                </div>
              </div>

              {/* القسم الثاني: إعدادات الجدول الآلي الشامل */}
              <div className="bg-[#1b212b]/50 border border-blue-900/50 p-4 rounded-xl space-y-4 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-1.5 h-full bg-blue-500"></div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2"><span className="text-blue-400">⏱️</span> إعدادات الجدول التلقائي</h3>
                <p className="text-[10px] text-gray-400 mb-2">سيتم إضافة الطالب لجدول المعلم والجدول المركزي فوراً بعد الحفظ.</p>
                
                <div className="mb-4">
                  <label className="block text-[#9BA5B5] text-xs font-bold mb-2">المنطقة الزمنية للطالب</label>
                  <select value={studentTimezone} onChange={(e) => setStudentTimezone(e.target.value)} className="w-full sm:w-1/2 bg-[#0d1015] border border-[#232936] text-white px-4 py-2 rounded-lg text-sm outline-none focus:border-blue-500">
                    <option value="EST">EST - شرق أمريكا</option>
                    <option value="CST">CST - وسط أمريكا</option>
                    <option value="MST 9">MST 9 - الجبلي (متغير صيفاً)</option>
                    <option value="MST 10">MST 10 - أريزونا (ثابت)</option>
                    <option value="PST">PST - المحيط الهادئ</option>
                    <option value="UK">UK - بريطانيا</option>
                    <option value="KSA">KSA - السعودية</option>
                    <option value="EGYPT">EGYPT - مصر</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#9BA5B5] text-xs font-bold mb-2">أيام وأوقات الحصص</label>
                  <div className="flex flex-wrap gap-2 mb-4">
                    {WEEK_DAYS.map(day => (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => {
                          toggleScheduleDay(day.id);
                          if (scheduleDays.includes(day.id)) {
                            const newTimes = {...scheduleTimes};
                            delete newTimes[day.id];
                            setScheduleTimes(newTimes);
                          }
                        }}
                        className={`px-3 py-2 rounded-lg text-xs font-bold transition-all border ${
                          scheduleDays.includes(day.id) 
                            ? 'bg-blue-600 text-white border-blue-500 shadow-md' 
                            : 'bg-[#0d1015] text-gray-400 border-[#232936] hover:border-gray-500'
                        }`}
                      >
                        {scheduleDays.includes(day.id) ? '✓ ' : ''}{day.name}
                      </button>
                    ))}
                  </div>

                  {scheduleDays.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3 bg-[#0d1015] border border-[#232936] rounded-lg">
                      {scheduleDays.map(dayId => {
                        const dayName = WEEK_DAYS.find(d => d.id === dayId)?.name;
                        return (
                          <div key={dayId} className="flex flex-col gap-1">
                            <label className="text-[10px] text-blue-400 font-bold">وقت يوم {dayName}</label>
                            <input 
                              type="time" 
                              value={scheduleTimes[dayId] || ''} 
                              onChange={(e) => setScheduleTimes({...scheduleTimes, [dayId]: e.target.value})} 
                              className="w-full bg-[#1b212b] border border-[#232936] text-white px-2 py-1.5 rounded text-xs focus:border-blue-500" 
                              dir="ltr" 
                              required 
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <button type="submit" className="flex-1 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-bold py-3 rounded-lg text-sm shadow-lg">تأكيد وأتمتة الجدول 🚀</button>
                <button type="button" onClick={() => setSubscribingTrial(null)} className="flex-1 bg-gray-700 hover:bg-gray-600 text-white font-bold py-3 rounded-lg text-sm">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {accountMessage && !showTrash && (
        <div className="bg-[#1b212b] border border-[#C5A059]/50 rounded-xl p-4 sm:p-6 shadow-xl animate-in zoom-in-95">
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-sm font-bold text-[#C5A059]">رسالة الحسابات جاهزة!</h3>
            <button onClick={() => setShowAccountingInput(!showAccountingInput)} className="text-xs text-gray-400 hover:text-white transition-colors">
              ⚙️ تعديل رابط الحسابات
            </button>
          </div>
          
          <textarea readOnly value={accountMessage} className="w-full h-32 bg-[#0d1015] border border-[#232936] rounded-lg p-4 text-white text-sm resize-none outline-none mb-3 text-right" />
          
          {(!accountingLink || showAccountingInput) ? (
            <div className="flex flex-col sm:flex-row gap-2 mb-3">
              <input 
                type="url" 
                value={accountingLink} 
                onChange={(e) => setAccountingLink(e.target.value)} 
                placeholder="ضع رابط جروب الحسابات الخاص بك هنا..." 
                className="flex-1 bg-[#0d1015] border border-emerald-900/50 text-white px-3 py-2 rounded-lg text-sm outline-none focus:border-emerald-500" 
                dir="ltr"
              />
              <button onClick={handleSaveAccountingLink} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors">
                حفظ الرابط
              </button>
            </div>
          ) : null}

          <div className="flex flex-col sm:flex-row gap-3 mt-4">
            <button onClick={() => sendToWhatsApp(accountMessage, accountingLink)} className="flex-1 bg-[#C5A059]/20 hover:bg-[#C5A059] text-[#C5A059] hover:text-[#12151c] py-3 rounded-lg font-bold text-sm transition-colors">
              نسخ وفتح جروب الحسابات 💰
            </button>
            <button 
              onClick={generatePDF} 
              disabled={isSavingInvoice}
              className="flex-1 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/50 py-3 rounded-lg font-bold text-sm transition-colors"
            >
              {isSavingInvoice ? 'جاري الأرشفة...' : '🧾 طباعة وحفظ الفاتورة (PDF)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
هذا هو الكود المحدث في صفحة الترايلز ولكنه لم يعالج مشكلة 
اليوم 
وغدًا 
والمتأخر هل يمكنك أن تحلل المشكلة لماذا لم تعالج المشكلة على الرغم من أنني وضعت الكود الخاص بك
