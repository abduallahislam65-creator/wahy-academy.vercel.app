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

  return `${hours.toString().padStart(2, '0')}:${minutesStr}:00`;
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

const studentSchema = z.object({
  fullName: z.string()
    .min(3, { message: 'اسم الطالب يجب أن يكون 3 حروف على الأقل' })
    .max(50, { message: 'الاسم طويل جداً، الحد الأقصى 50 حرف' }),
  age: z.string().max(20, { message: 'العمر المدخل غير منطقي' }).optional(),
  subjects: z.string().max(100, { message: 'المواد المدخلة تتجاوز الحد المسموح' }).optional(),
  teacherId: z.string().min(1, { message: 'يجب اختيار المعلم' }),
  familyGroupLink: z.union([
    z.literal(''),
    z.string().url({ message: 'يجب إدخال رابط صحيح يبدأ بـ http أو https' })
  ]).optional(),
  
  sessionsCount: z.coerce.number().min(0).default(0),
  sessionDuration: z.coerce.number().min(0).default(0),
  hourlyRate: z.coerce.number().min(0).default(0),
  billingStatus: z.enum(['paid', 'unpaid']).default('paid'),
  subscriptionDate: z.string().optional(),
});

export default function Students() {
  const [supabase] = useState(() =>
    createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  );

  const [rawStudents, setRawStudents] = useState<any[]>([]);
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
  const [filterBilling, setFilterBilling] = useState('all');

  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 25;

  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  // UI States
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [isTableOpen, setIsTableOpen] = useState(true);

  // الإضافة اليدوية
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [subjects, setSubjects] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [familyGroupLink, setFamilyGroupLink] = useState('');
  const [sessionsCount, setSessionsCount] = useState('');
  const [sessionDuration, setSessionDuration] = useState('30');
  const [hourlyRate, setHourlyRate] = useState('');
  const [subscriptionDate, setSubscriptionDate] = useState(new Date().toISOString().split('T')[0]);
  const [billingStatus, setBillingStatus] = useState('paid');
  
  // حالات الجدول للإضافة اليدوية
  const [studentTimezone, setStudentTimezone] = useState('EST');
  const [scheduleDays, setScheduleDays] = useState<number[]>([]);
  const [scheduleTimes, setScheduleTimes] = useState<{ [key: number]: string }>({});

  const [loading, setLoading] = useState(false);
  
  const [teacherSearch, setTeacherSearch] = useState('');
  const [isTeacherDropdownOpen, setIsTeacherDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [activeTeacherStats, setActiveTeacherStats] = useState<{students: number, hours: number, trials: number} | null>(null);

  // نافذة التعديل
  const [editingStudent, setEditingStudent] = useState<any | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editAge, setEditAge] = useState('');
  const [editSubjects, setEditSubjects] = useState('');
  const [editTeacherId, setEditTeacherId] = useState('');
  const [editFamilyGroupLink, setEditFamilyGroupLink] = useState('');
  const [editSessionsCount, setEditSessionsCount] = useState('');
  const [editSessionDuration, setEditSessionDuration] = useState('');
  const [editHourlyRate, setEditHourlyRate] = useState('');
  const [editSubscriptionDate, setEditSubscriptionDate] = useState('');
  const [editBillingStatus, setEditBillingStatus] = useState('paid');
  const [editTimezone, setEditTimezone] = useState('EST'); // تعديل المنطقة الزمنية
  const [editLoading, setEditLoading] = useState(false);

  const [invoiceStudent, setInvoiceStudent] = useState<any | null>(null);
  const [invoiceMessage, setInvoiceMessage] = useState('');
  const [isSavingInvoice, setIsSavingInvoice] = useState(false);

  // حالات التوقف المؤقت
  const [pausingStudent, setPausingStudent] = useState<any | null>(null);
  const [pauseStartDate, setPauseStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [pauseExpectedReturn, setPauseExpectedReturn] = useState('');
  const [pauseReason, setPauseReason] = useState('');
  const [pauseLoading, setPauseLoading] = useState(false);

  const [editTeacherSearch, setEditTeacherSearch] = useState('');
  const [isEditTeacherDropdownOpen, setIsEditTeacherDropdownOpen] = useState(false);
  const editDropdownRef = useRef<HTMLDivElement>(null);

  // ==========================================
  // حالات مدير الجداول الذكي (Schedule Manager)
  // ==========================================
  const [scheduleManagerStudent, setScheduleManagerStudent] = useState<any | null>(null);
  const [studentSchedules, setStudentSchedules] = useState<any[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  // إضافة يوم جديد للطالب
  const [newScheduleDayId, setNewScheduleDayId] = useState<string>('');
  const [newScheduleTime, setNewScheduleTime] = useState<string>('');
  // نقل الطالب لمعلم جديد
  const [transferTeacherId, setTransferTeacherId] = useState<string>('');
  // ==========================================

  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | null}>({msg: '', type: null});

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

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
    setSelectedStudents([]);
  }, [searchQuery, filterStatus, filterTeacher, filterBilling, showTrash, selectedSupFilter]);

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

  const fetchInitialData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    setCurrentUserId(user.id);
    const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single();
    const masterStatus = profile?.role === 'master' || profile?.role === 'admin';
    setIsMaster(masterStatus);
    setCurrentUser(profile?.full_name || 'موظف');

    if (masterStatus) {
      const { data: sups } = await supabase.from('profiles').select('id, full_name').in('role', ['supervisor', 'master', 'admin']);
      if (sups) setSupervisorsList(sups);
    }

    await fetchStudentsData(user.id, masterStatus);
  };

  const fetchStudentsData = async (userId: string, masterStatus: boolean) => {
    let studentsQuery = supabase
      .from('students')
      .select('*, teachers(full_name, gender), supervisor_id')
      .eq('is_deleted', showTrash)
      .order('created_at', { ascending: false });

    if (!masterStatus) {
      studentsQuery = studentsQuery.eq('supervisor_id', userId);
    }

    let teachersQuery = supabase
      .from('teachers')
      .select('id, full_name, gender, supervisor_id')
      .eq('is_active', true)
      .eq('is_deleted', false);

    if (!masterStatus) {
      teachersQuery = teachersQuery.eq('supervisor_id', userId);
    }

    const [sRes, tRes] = await Promise.all([studentsQuery, teachersQuery]);

    if (sRes.data) setRawStudents(sRes.data);
    if (tRes.data) setTeachers(tRes.data);
  };

  const students = useMemo(() => {
    if (isMaster && selectedSupFilter !== 'all') {
      return rawStudents.filter(s => s.supervisor_id === selectedSupFilter);
    }
    return rawStudents;
  }, [rawStudents, isMaster, selectedSupFilter]);

  const filteredStudents = useMemo(() => {
    let filtered = students;
    if (searchQuery) filtered = filtered.filter(s => s.student_name?.toLowerCase().includes(searchQuery.toLowerCase()));
    if (filterStatus !== 'all') filtered = filtered.filter(s => s.status === filterStatus);
    if (filterTeacher !== 'all') filtered = filtered.filter(s => s.teacher_id === filterTeacher);
    if (filterBilling !== 'all') filtered = filtered.filter(s => s.billing_status === filterBilling);
    return filtered;
  }, [students, searchQuery, filterStatus, filterTeacher, filterBilling]);

  const paginatedStudents = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredStudents.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredStudents, currentPage]);

  const totalPages = Math.ceil(filteredStudents.length / ITEMS_PER_PAGE) || 1;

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
      setSelectedStudents(paginatedStudents.map(s => s.id));
    } else {
      setSelectedStudents([]);
    }
  };

  const handleSelectStudent = (studentId: string) => {
    setSelectedStudents(prev => 
      prev.includes(studentId) ? prev.filter(id => id !== studentId) : [...prev, studentId]
    );
  };

  const handleBulkStatusUpdate = async (newStatus: string) => {
    if (selectedStudents.length === 0) return;
    const statusNames: any = { 'active': 'نشط', 'paused': 'متوقف', 'stopped': 'منسحب' };
    
    if (!confirm(`هل أنت متأكد من تغيير حالة ${selectedStudents.length} طالب إلى "${statusNames[newStatus]}"؟`)) return;
    
    setBulkLoading(true);
    
    // الأتمتة: تزامن الحالة المجمعة مع جدول الحصص المركزي
    const isActiveInSchedule = newStatus === 'active';
    await supabase.from('schedules').update({ is_active: isActiveInSchedule }).in('student_id', selectedStudents);
    
    const { error } = await supabase.from('students').update({ status: newStatus }).in('id', selectedStudents);

    if (!error) {
      showToast(`تم تحديث حالة ${selectedStudents.length} طالب بنجاح!`, 'success');
      setSelectedStudents([]);
      fetchStudentsData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ أثناء التحديث الجماعي.', 'error');
    }
    setBulkLoading(false);
  };

  const handleBulkDeleteToggle = async () => {
    if (selectedStudents.length === 0) return;
    const actionText = showTrash ? 'استرجاع' : 'نقل للسلة';
    
    if (!confirm(`هل أنت متأكد من ${actionText} ${selectedStudents.length} طالب؟`)) return;

    setBulkLoading(true);
    const { error } = await supabase.from('students').update({ is_deleted: !showTrash }).in('id', selectedStudents);
    
    // إذا نقل للسلة، إخفاء الحصص. إذا تم استرجاعه، اجعله حسب حالته
    if (!showTrash) {
      await supabase.from('schedules').update({ is_active: false }).in('student_id', selectedStudents);
    }

    if (!error) {
      showToast(`تم ${actionText} ${selectedStudents.length} طالب بنجاح!`, 'success');
      setSelectedStudents([]);
      fetchStudentsData(currentUserId, isMaster);
    } else {
      showToast(`حدث خطأ أثناء الإجراء الجماعي.`, 'error');
    }
    setBulkLoading(false);
  };

  const toggleScheduleDay = (id: number) => {
    setScheduleDays(prev => prev.includes(id) ? prev.filter(d => d !== id) : [...prev, id]);
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const validation = studentSchema.safeParse({
      fullName, age, subjects, teacherId,
      familyGroupLink: familyGroupLink.trim(),
      sessionsCount, sessionDuration, hourlyRate, billingStatus, subscriptionDate
    });

    if (!validation.success) {
      showToast(validation.error.issues[0].message, 'error');
      setLoading(false); return;
    }

    // التحقق من الأوقات المختارة للأيام
    const hasMissingTimes = scheduleDays.some(day => !scheduleTimes[day]);
    if (hasMissingTimes) {
      showToast('يرجى تحديد وقت الحصة لكل يوم تم اختياره', 'error');
      setLoading(false); return;
    }

    const validatedData = validation.data;

    // 1. إضافة الطالب
    const { data: insertedStudents, error: studentError } = await supabase.from('students').insert([{
      supervisor_id: currentUserId || null,
      student_name: validatedData.fullName,
      family_name: validatedData.fullName,
      age: validatedData.age || '', 
      subjects: validatedData.subjects || '',
      teacher_id: validatedData.teacherId,
      family_group_link: validatedData.familyGroupLink || '',
      sessions_count: validatedData.sessionsCount,
      session_duration: validatedData.sessionDuration,
      hourly_rate: validatedData.hourlyRate,
      subscription_date: validatedData.subscriptionDate || null,
      billing_status: validatedData.billingStatus,
      timezone: studentTimezone,
      status: 'active',
      is_deleted: false
    }]).select();

    if (studentError || !insertedStudents || insertedStudents.length === 0) {
      showToast('حدث خطأ أثناء تسجيل الطالب', 'error');
      setLoading(false); return;
    }

    const newStudent = insertedStudents[0];

    // 2. الجدولة التلقائية (Dual Insertion)
    if (scheduleDays.length > 0) {
      const schedulePayload = scheduleDays.map(dayId => {
        const dayObj = WEEK_DAYS.find(d => d.id === dayId);
        const dailyLocalTime = scheduleTimes[dayId];
        const timeEgypt = getEgyptTimeFromLocal(dailyLocalTime, studentTimezone);
        
        return {
            student_id: newStudent.id,
            teacher_id: validatedData.teacherId,
            supervisor_id: currentUserId || null,
            day_of_week: dayObj?.name || 'غير محدد',
            day_number: dayId,
            time_egypt: timeEgypt,
            student_local_time: dailyLocalTime,
            duration: validatedData.sessionDuration,
            timezone: studentTimezone,
            is_active: true
        };
      });

      await supabase.from('schedules').insert(schedulePayload);
    }

    showToast('تم تسجيل الطالب وبناء جدوله بنجاح! 🎉', 'success');
    setFullName(''); setAge(''); setSubjects(''); setTeacherId(''); setTeacherSearch(''); setFamilyGroupLink('');
    setSessionsCount(''); setHourlyRate(''); setSubscriptionDate(new Date().toISOString().split('T')[0]);
    setScheduleDays([]); setScheduleTimes({}); setStudentTimezone('EST');
    setIsAddFormOpen(false);
    fetchStudentsData(currentUserId, isMaster);
    
    setLoading(false);
  };

  const handleUpdateStatus = async (studentId: string, newStatus: string) => {
    if (newStatus === 'paused') {
      const targetStudent = students.find(s => s.id === studentId);
      if (targetStudent) {
        setPausingStudent(targetStudent);
        setPauseStartDate(new Date().toISOString().split('T')[0]);
        setPauseExpectedReturn(targetStudent.pause_expected_return || '');
        setPauseReason(targetStudent.pause_reason || '');
        return;
      }
    }

    // الأتمتة: تزامن الحالة الفردية مع جدول الحصص (إخفاء الحصص لو منسحب أو متوقف)
    const isActiveInSchedule = newStatus === 'active';
    await supabase.from('schedules').update({ is_active: isActiveInSchedule }).eq('student_id', studentId);

    const { error } = await supabase.from('students').update({ 
      status: newStatus,
      pause_start_date: null,
      pause_expected_return: null,
      pause_reason: null
    }).eq('id', studentId);

    if (!error) {
      showToast('تم تحديث حالة الطالب وجدوله بنجاح.', 'success');
      fetchStudentsData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ أثناء التحديث.', 'error');
    }
  };

  const handleConfirmPause = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pausingStudent) return;
    setPauseLoading(true);

    // الأتمتة: إخفاء الحصص من الجدول المركزي للمعلم عند التوقف المؤقت
    await supabase.from('schedules').update({ is_active: false }).eq('student_id', pausingStudent.id);

    const { error } = await supabase.from('students').update({
      status: 'paused',
      pause_start_date: pauseStartDate,
      pause_expected_return: pauseExpectedReturn || null,
      pause_reason: pauseReason || null
    }).eq('id', pausingStudent.id);

    if (!error) {
      showToast('تم تسجيل التوقف وإخفاء الجداول مؤقتاً ⏸️', 'success');
      setPausingStudent(null);
      fetchStudentsData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ أثناء تسجيل التوقف.', 'error');
    }
    setPauseLoading(false);
  };

  const handleUpdateBilling = async (studentId: string, newBilling: string) => {
    const { error } = await supabase.from('students').update({ billing_status: newBilling }).eq('id', studentId);
    if (!error) {
      showToast('تم تحديث حالة الفاتورة.', 'success');
      fetchStudentsData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ.', 'error');
    }
  };

  const openEditModal = (student: any) => {
    setEditingStudent(student);
    setEditFullName(student.student_name || ''); 
    setEditAge(student.age || '');
    setEditSubjects(student.subjects || '');
    setEditTeacherId(student.teacher_id || '');
    setEditFamilyGroupLink(student.family_group_link || '');
    setEditSessionsCount(student.sessions_count?.toString() || '0');
    setEditSessionDuration(student.session_duration?.toString() || '30');
    setEditHourlyRate(student.hourly_rate?.toString() || '0');
    setEditSubscriptionDate(student.subscription_date || '');
    setEditBillingStatus(student.billing_status || 'paid');
    setEditTimezone(student.timezone || 'EST');
    
    if (student.teacher_id) {
      const selected = teachers.find(t => t.id === student.teacher_id);
      if (selected) setEditTeacherSearch(selected.full_name);
    } else {
      setEditTeacherSearch('');
    }
  };

  const handleUpdateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setEditLoading(true);

    const validation = studentSchema.safeParse({
      fullName: editFullName, age: editAge, subjects: editSubjects, teacherId: editTeacherId,
      familyGroupLink: editFamilyGroupLink.trim(),
      sessionsCount: editSessionsCount, sessionDuration: editSessionDuration,
      hourlyRate: editHourlyRate, subscriptionDate: editSubscriptionDate, billingStatus: editBillingStatus
    });

    if (!validation.success) {
      showToast(validation.error.issues[0].message, 'error');
      setEditLoading(false); return;
    }

    const validatedData = validation.data;

    const { error } = await supabase.from('students').update({
        student_name: validatedData.fullName, 
        family_name: validatedData.fullName,
        age: validatedData.age || '',
        subjects: validatedData.subjects || '',
        teacher_id: validatedData.teacherId,
        family_group_link: validatedData.familyGroupLink || '',
        sessions_count: validatedData.sessionsCount,
        session_duration: validatedData.sessionDuration,
        hourly_rate: validatedData.hourlyRate,
        subscription_date: validatedData.subscriptionDate || null,
        billing_status: validatedData.billingStatus,
        timezone: editTimezone // حفظ المنطقة الزمنية المحدثة
    }).eq('id', editingStudent.id);

    if (!error) {
      // الأتمتة العبقرية: تحديث مواقيت كل حصص الطالب في حالة تغيير المنطقة الزمنية
      if (editTimezone !== editingStudent.timezone) {
        const { data: schedules } = await supabase.from('schedules').select('id, student_local_time').eq('student_id', editingStudent.id);
        if (schedules && schedules.length > 0) {
          for (const sched of schedules) {
            const newEgyptTime = getEgyptTimeFromLocal(sched.student_local_time, editTimezone);
            await supabase.from('schedules').update({
              time_egypt: newEgyptTime,
              timezone: editTimezone
            }).eq('id', sched.id);
          }
        }
      }

      showToast('تم تحديث بيانات الطالب (والجدول إن لزم الأمر) بنجاح!', 'success');
      setEditingStudent(null);
      fetchStudentsData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ أثناء تحديث البيانات', 'error');
    }
    setEditLoading(false);
  };

  const handleToggleDelete = async (studentId: string, currentDeletedState: boolean) => {
    const actionText = currentDeletedState ? 'استرجاع' : 'نقل للسلة';
    if (!confirm(`هل أنت متأكد من ${actionText}؟`)) return;

    const { error } = await supabase.from('students').update({ is_deleted: !currentDeletedState }).eq('id', studentId);

    // الأتمتة للحصص
    if (!currentDeletedState) {
      await supabase.from('schedules').update({ is_active: false }).eq('student_id', studentId);
    }

    if (!error) {
      showToast(`تم ${actionText} بنجاح`, 'success');
      fetchStudentsData(currentUserId, isMaster);
    } else {
      showToast(`حدث خطأ أثناء الإجراء`, 'error');
    }
  };

  const handleHardDeleteSingle = async (studentId: string) => {
    if (!confirm('⚠️ تحذير: سيتم مسح هذا الطالب نهائياً من قاعدة البيانات. هل أنت متأكد؟')) return;
    await supabase.from('schedules').delete().eq('student_id', studentId);
    const { error } = await supabase.from('students').delete().eq('id', studentId);
    
    if (!error) {
      showToast('تم الحذف النهائي بنجاح 🧹', 'success');
      fetchStudentsData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ أثناء الحذف النهائي.', 'error');
    }
  };

  const handleEmptyTrash = async () => {
    if (!confirm('🚨 تحذير خطير: سيتم مسح جميع الطلاب في السلة نهائياً ولا يمكن استرجاعهم! هل تريد الاستمرار؟')) return;
    if (!confirm('تأكيد أخير: هل أنت متأكد 100% من تنظيف السلة بالكامل؟ 🧨')) return;
    
    setBulkLoading(true);
    const { error } = await supabase.from('students').delete().eq('is_deleted', true);
    
    if (!error) {
      showToast('تم تنظيف السلة بالكامل! 🧹', 'success');
      fetchStudentsData(currentUserId, isMaster);
      setSelectedStudents([]);
    } else {
      showToast('حدث خطأ أثناء تنظيف السلة.', 'error');
    }
    setBulkLoading(false);
  };

  const openWhatsApp = (link: string) => {
    if (link && link.includes('http')) {
      window.open(link, '_blank');
    } else {
      showToast('رابط الجروب غير صالح أو غير مسجل.', 'error');
    }
  };

  const openInvoiceModal = (student: any) => {
    const msg = `🍀 اسم الأسرة: ${student.student_name}\n🍀 اسم المعلم : ${student.teachers?.full_name || 'غير محدد'}\n🍀 عدد الحصص : ${student.sessions_count || 0} (شهري)\n🍀 مدة كل حصة : ${student.session_duration || 0} دقيقة\n🍀 سعر الساعه : ${student.hourly_rate || 0}\n🍀 تاريخ الاشتراك : ${student.subscription_date ? new Date(student.subscription_date).toLocaleDateString('en-GB') : 'غير محدد'}`;
    setInvoiceMessage(msg);
    setInvoiceStudent(student);
  };

  const handleExportCSV = () => {
    if (filteredStudents.length === 0) {
      showToast('لا توجد بيانات لتصديرها', 'error');
      return;
    }

    const headers = ['اسم الطالب / الأسرة', 'المعلم', 'المواد', 'الأعمار', 'عدد الحصص', 'المدة (دقيقة)', 'سعر الساعة', 'تاريخ الاشتراك', 'حالة الدفع', 'الحالة', 'جروب WhatsApp', 'تاريخ بدء التوقف', 'تاريخ العودة المتوقع', 'سبب التوقف'];
    
    const rows = filteredStudents.map(s => [
      `"${(s.student_name || '').replace(/"/g, '""')}"`,
      `"${(s.teachers?.full_name || 'غير محدد').replace(/"/g, '""')}"`,
      `"${(s.subjects || '').replace(/"/g, '""')}"`,
      `"${(s.age || '').replace(/"/g, '""')}"`,
      s.sessions_count || 0,
      s.session_duration || 0,
      s.hourly_rate || 0,
      `"${s.subscription_date || ''}"`,
      s.billing_status === 'paid' ? 'خالص' : 'متأخر',
      s.status === 'active' ? 'نشط' : s.status === 'paused' ? 'متوقف' : 'منسحب',
      `"${(s.family_group_link || '').replace(/"/g, '""')}"`,
      `"${s.pause_start_date || ''}"`,
      `"${s.pause_expected_return || ''}"`,
      `"${(s.pause_reason || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Wahy_Students_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('تم تصدير ملف الإكسل بنجاح! 📊', 'success');
  };

  const generatePDF = async () => {
    if (!invoiceStudent) return;
    setIsSavingInvoice(true);

    const hours = (invoiceStudent.sessions_count * invoiceStudent.session_duration) / 60;
    const total = hours * invoiceStudent.hourly_rate;

    const { error } = await supabase.from('student_invoices').insert([{
      student_id: invoiceStudent.id,
      supervisor_id: currentUserId || null,
      invoice_date: new Date().toISOString().split('T')[0],
      total_hours: hours,
      hourly_rate: invoiceStudent.hourly_rate || 0,
      total_amount: total,
      currency: 'USD',
      status: invoiceStudent.billing_status || 'unpaid'
    }]);

    setIsSavingInvoice(false);

    if (error) {
      showToast('تنبيه: حدث خطأ أثناء أرشفة الفاتورة، سيتم فتح الطباعة', 'error');
    } else {
      showToast('تم تسجيل الفاتورة في سجل الحسابات بنجاح! 💾', 'success');
    }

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
        <title>Invoice - ${invoiceStudent.student_name}</title>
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
            <tr><td>Student Name</td><td><b>${invoiceStudent.student_name}</b></td></tr>
            <tr><td>Teacher Name</td><td>${invoiceStudent.teachers?.full_name || 'N/A'}</td></tr>
            <tr><td>Subscription Start Date</td><td>${invoiceStudent.subscription_date ? new Date(invoiceStudent.subscription_date).toLocaleDateString('en-GB') : 'N/A'}</td></tr>
            <tr><td>Invoice Duration</td><td>One Month</td></tr>
            <tr><td>Total Monthly Sessions</td><td>${invoiceStudent.sessions_count || 0} sessions</td></tr>
            <tr><td>Duration of Each Session</td><td>${invoiceStudent.session_duration || 0} minutes (${hours.toFixed(1)} hours total)</td></tr>
            <tr><td>Hourly Rate</td><td>$${invoiceStudent.hourly_rate || 0} USD</td></tr>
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
  };

  const isReturnOverdue = (expectedReturnStr?: string) => {
    if (!expectedReturnStr) return false;
    const returnDate = new Date(expectedReturnStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return returnDate <= today;
  };

  const getSubscriptionStatus = (subDateStr?: string) => {
    if (!subDateStr) return null;
    const subDate = new Date(subDateStr);
    const nextRenewal = new Date(subDate);
    nextRenewal.setDate(nextRenewal.getDate() + 30);
    
    const today = new Date();
    today.setHours(0,0,0,0);
    nextRenewal.setHours(0,0,0,0);
    
    const diffTime = nextRenewal.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) return { label: 'متأخر 🔴', color: 'text-red-400 border-red-900', days: `متأخر ${Math.abs(diffDays)} يوم` };
    if (diffDays <= 5) return { label: 'تجديد قريب 🟠', color: 'text-orange-400 border-orange-900', days: `باقي ${diffDays} أيام` };
    return { label: 'ساري 🟢', color: 'text-emerald-400 border-emerald-900', days: `يجدد في ${nextRenewal.toLocaleDateString('en-GB')}` };
  };

  // ==========================================
  // وظائف مدير الجداول الذكي (Schedule Manager)
  // ==========================================
  const openScheduleManager = async (student: any) => {
    setScheduleManagerStudent(student);
    setScheduleLoading(true);
    setNewScheduleDayId('');
    setNewScheduleTime('');
    setTransferTeacherId('');
    
    const { data } = await supabase.from('schedules').select('*').eq('student_id', student.id);
    setStudentSchedules(data || []);
    setScheduleLoading(false);
  };

  const formatTimeAMPM = (time24: string) => {
    if (!time24) return '';
    const [hourString, minute] = time24.split(':');
    let hour = parseInt(hourString, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12;
    hour = hour ? hour : 12; 
    return `${hour}:${minute} ${ampm}`;
  };

  const handleUpdateScheduleTime = async (scheduleId: string, newLocalTime: string) => {
    if (!newLocalTime) return;
    const timeEgypt = getEgyptTimeFromLocal(newLocalTime, scheduleManagerStudent.timezone || 'EST');
    const { error } = await supabase.from('schedules').update({
      student_local_time: newLocalTime,
      time_egypt: timeEgypt
    }).eq('id', scheduleId);
    
    if (!error) {
      showToast('تم تعديل وقت الحصة بنجاح', 'success');
      setStudentSchedules(prev => prev.map(s => s.id === scheduleId ? { ...s, student_local_time: newLocalTime, time_egypt: timeEgypt } : s));
    } else {
      showToast('خطأ أثناء تعديل الوقت', 'error');
    }
  };

  const handleDeleteScheduleDay = async (scheduleId: string) => {
    if (!confirm('هل تريد حذف هذه الحصة نهائياً من الجدول؟')) return;
    const { error } = await supabase.from('schedules').delete().eq('id', scheduleId);
    if (!error) {
      showToast('تم مسح الحصة', 'success');
      setStudentSchedules(prev => prev.filter(s => s.id !== scheduleId));
    }
  };

  const handleAddNewScheduleDay = async () => {
    if (!newScheduleDayId || !newScheduleTime) return showToast('يرجى تحديد اليوم والوقت', 'error');
    
    const dayObj = WEEK_DAYS.find(d => d.id.toString() === newScheduleDayId);
    const timeEgypt = getEgyptTimeFromLocal(newScheduleTime, scheduleManagerStudent.timezone || 'EST');
    
    const payload = {
      student_id: scheduleManagerStudent.id,
      teacher_id: scheduleManagerStudent.teacher_id,
      supervisor_id: scheduleManagerStudent.supervisor_id,
      day_of_week: dayObj?.name,
      day_number: parseInt(newScheduleDayId),
      time_egypt: timeEgypt,
      student_local_time: newScheduleTime,
      duration: scheduleManagerStudent.session_duration || 30,
      timezone: scheduleManagerStudent.timezone || 'EST',
      is_active: scheduleManagerStudent.status === 'active'
    };

    const { data, error } = await supabase.from('schedules').insert([payload]).select();
    if (!error && data) {
      showToast('تمت إضافة الحصة للجدول بنجاح!', 'success');
      setStudentSchedules(prev => [...prev, data[0]]);
      setNewScheduleDayId('');
      setNewScheduleTime('');
    } else {
      showToast('حدث خطأ أثناء الإضافة', 'error');
    }
  };

  const handleTransferTeacher = async () => {
    if (!transferTeacherId) return showToast('اختر المعلم الجديد أولاً', 'error');
    if (!confirm('سيتم نقل الطالب بجميع حصصه الحالية إلى هذا المعلم. متأكد؟')) return;

    setScheduleLoading(true);
    await supabase.from('students').update({ teacher_id: transferTeacherId }).eq('id', scheduleManagerStudent.id);
    await supabase.from('schedules').update({ teacher_id: transferTeacherId }).eq('student_id', scheduleManagerStudent.id);
    
    showToast('تم نقل الطالب وجدوله بالكامل للمعلم الجديد! 🔄', 'success');
    setScheduleManagerStudent(null);
    fetchStudentsData(currentUserId, isMaster);
    setScheduleLoading(false);
  };
  // ==========================================

  return (
    <div className="space-y-6 pb-24">
      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

      {selectedStudents.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#161a22] border border-[#C5A059] shadow-[0_10px_40px_rgba(0,0,0,0.6)] rounded-2xl px-4 py-3 flex items-center justify-between sm:justify-center gap-3 sm:gap-6 w-[95%] sm:w-auto overflow-x-auto whitespace-nowrap">
          <span className="bg-[#C5A059] text-[#12151c] font-bold px-3 py-1.5 rounded-lg text-sm">
            {selectedStudents.length} محدد
          </span>
          {!showTrash ? (
            <div className="flex gap-2">
              <button disabled={bulkLoading} onClick={() => handleBulkStatusUpdate('active')} className="bg-emerald-900/40 text-emerald-400 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-emerald-900/50">نشط 🟢</button>
              <button disabled={bulkLoading} onClick={() => handleBulkStatusUpdate('paused')} className="bg-orange-900/40 text-orange-400 hover:bg-orange-600 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-orange-900/50">متوقف 🟠</button>
              <button disabled={bulkLoading} onClick={() => handleBulkStatusUpdate('stopped')} className="bg-red-900/40 text-red-400 hover:bg-red-600 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-red-900/50">منسحب 🔴</button>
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

      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-[#161a22] border border-[#232936] p-4 rounded-xl shadow-sm">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-200">
            {showTrash ? '🗑️ سلة محذوفات الطلاب' : 'سجلات الطلاب وإدارة الاشتراكات'}
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            {showTrash ? 'الطلاب المحذوفين مؤقتاً (يمكن استرجاعهم)' : `إدارة بيانات الطلاب (${filteredStudents.length} طالب معروض)`}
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
              <button onClick={() => setIsAddFormOpen(!isAddFormOpen)} className="px-4 py-2.5 rounded-lg font-bold text-sm transition-all bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/50 hover:bg-[#C5A059] hover:text-[#12151c] flex items-center gap-2">
                <span>{isAddFormOpen ? '➖ إغلاق النموذج' : '➕ إضافة طالب وجدول جديد'}</span>
              </button>
            )}
            {!showTrash && (
              <button onClick={handleExportCSV} className="px-4 py-2.5 rounded-lg font-bold text-sm transition-all bg-emerald-600/20 text-emerald-400 border border-emerald-600/50 hover:bg-emerald-600 hover:text-white flex items-center gap-2">
                <span>📊 تصدير Excel</span>
              </button>
            )}
            {showTrash && students.length > 0 && (
              <button onClick={handleEmptyTrash} disabled={bulkLoading} className="px-4 py-2.5 rounded-lg font-bold text-sm transition-all bg-red-600/20 text-red-400 border border-red-600/50 hover:bg-red-600 hover:text-white flex items-center gap-2">
                <span>🧨 تنظيف السلة</span>
              </button>
            )}
            <button onClick={() => setShowTrash(!showTrash)} className={`px-4 py-2.5 rounded-lg font-bold text-sm transition-all flex items-center gap-2 ${showTrash ? 'bg-blue-600/20 text-blue-400 border border-blue-600/50 hover:bg-blue-600 hover:text-white' : 'bg-[#232936] text-gray-300 border border-[#232936] hover:bg-[#1b212b]'}`}>
              <span>{showTrash ? '🎓 عرض الطلاب النشطين' : '🗑️ سلة المحذوفات'}</span>
            </button>
          </div>
        </div>
      </div>
      
      {!showTrash && isAddFormOpen && !isMaster && (
        <div className="animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-[#161a22] border border-[#232936] rounded-xl p-4 sm:p-6 shadow-lg mb-6">
            <h2 className="text-base sm:text-lg font-bold text-[#C5A059] mb-4 flex items-center gap-2">
              ➕ تسجيل طالب وجدول جديد
            </h2>
            <form onSubmit={handleAddStudent} className="space-y-6">
              
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div className="col-span-1 md:col-span-2">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">اسم الطالب / الأسرة</label>
                  <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="مثال: عائلة محمد" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" required />
                </div>
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">الأعمار</label>
                  <input type="text" value={age} onChange={(e) => setAge(e.target.value)} placeholder="مثال: 9, 12" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">المسار / المواد</label>
                  <input type="text" value={subjects} onChange={(e) => setSubjects(e.target.value)} placeholder="مثال: قرآن" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
                
                <div className="col-span-1 md:col-span-2 relative" ref={dropdownRef}>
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
                      className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059] pr-8"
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
                  {isTeacherDropdownOpen && filteredTeachersCombobox.length > 0 && (
                    <ul className="absolute z-20 w-full mt-1 bg-[#1b212b] border border-[#232936] rounded-lg max-h-48 overflow-y-auto shadow-xl text-sm">
                      {filteredTeachersCombobox.map((t) => (
                        <li
                          key={t.id}
                          onClick={() => {
                            setTeacherId(t.id);
                            setTeacherSearch(t.full_name);
                            setIsTeacherDropdownOpen(false);
                          }}
                          className="px-4 py-2 hover:bg-[#232936] cursor-pointer text-white flex items-center gap-2"
                        >
                          <span className={`text-[9px] px-1.5 py-0.5 rounded ${t.gender === 'female' ? 'bg-pink-900/30 text-pink-400' : 'bg-blue-900/30 text-blue-400'}`}>
                            {t.gender === 'female' ? 'أستاذة' : 'أستاذ'}
                          </span>
                          {t.full_name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="col-span-1 md:col-span-2">
                  <label className="block text-emerald-400 text-xs sm:text-sm font-bold mb-2">رابط جروب الأسرة (WhatsApp)</label>
                  <input type="url" value={familyGroupLink} onChange={(e) => setFamilyGroupLink(e.target.value)} placeholder="https://chat.whatsapp.com/..." className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-emerald-500" dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-[#0d1015]/50 p-4 rounded-lg border border-[#232936]">
                <div>
                  <label className="block text-[#C5A059] text-xs font-bold mb-2">الحصص</label>
                  <input type="number" value={sessionsCount} onChange={e=>setSessionsCount(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
                <div>
                  <label className="block text-[#C5A059] text-xs font-bold mb-2">المدة (د)</label>
                  <input type="number" value={sessionDuration} onChange={e=>setSessionDuration(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
                <div>
                  <label className="block text-[#C5A059] text-xs font-bold mb-2">سعر الساعة</label>
                  <input type="number" step="0.5" value={hourlyRate} onChange={e=>setHourlyRate(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" dir="ltr" />
                </div>
                <div>
                  <label className="block text-[#C5A059] text-xs font-bold mb-2">تاريخ الاشتراك</label>
                  <input type="date" value={subscriptionDate} onChange={e=>setSubscriptionDate(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-3 py-2 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
              </div>

              {/* قسم الجدول الآلي */}
              <div className="bg-[#1b212b]/50 border border-blue-900/50 p-4 rounded-xl space-y-4 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-1.5 h-full bg-blue-500"></div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2"><span className="text-blue-400">⏱️</span> إعدادات الجدول التلقائي للطالب الجديد</h3>
                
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
                  <label className="block text-[#9BA5B5] text-xs font-bold mb-2">أيام وأوقات الحصص (بتوقيت الطالب المحلي)</label>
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

              <div className="mt-2">
                <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3 rounded-lg flex items-center justify-center gap-2 text-sm sm:text-base">
                  <span>💾</span> حفظ بيانات الطالب وبناء جدوله
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-[#161a22] border border-[#232936] rounded-xl p-4 sm:p-6 shadow-lg space-y-4">
        <div className="flex justify-between items-center border-b border-[#232936] pb-3">
          <h3 className="text-sm font-bold text-[#9BA5B5] flex items-center gap-2">
            <span className="text-lg">🎛️</span> أدوات الفلترة والبحث
          </h3>
          {(searchQuery || filterStatus !== 'all' || filterTeacher !== 'all' || filterBilling !== 'all') && (
            <button onClick={() => { setSearchQuery(''); setFilterStatus('all'); setFilterTeacher('all'); setFilterBilling('all'); }} className="text-xs bg-red-900/20 text-red-400 hover:bg-red-600 hover:text-white px-3 py-1.5 rounded-lg font-bold transition-colors">
              ❌ مسح الفلاتر
            </button>
          )}
        </div>
        <div className="flex flex-col lg:flex-row items-center gap-3">
          <div className="flex-1 w-full flex items-center gap-3 bg-[#0d1015] border border-[#232936] px-4 py-2.5 rounded-lg focus-within:border-[#C5A059] transition-colors">
            <span className="text-lg">🔍</span>
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="ابحث باسم الطالب أو الأسرة..." className="w-full bg-transparent border-none text-white focus:outline-none text-sm placeholder-gray-500" />
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} disabled={showTrash} className="bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-[#C5A059] flex-1 sm:w-32 disabled:opacity-50">
              <option value="all">كل الحالات</option>
              <option value="active">🟢 نشط</option>
              <option value="paused">🟠 متوقف</option>
              <option value="stopped">🔴 منسحب</option>
            </select>
            <select value={filterBilling} onChange={(e) => setFilterBilling(e.target.value)} disabled={showTrash} className="bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-[#C5A059] flex-1 sm:w-36 disabled:opacity-50">
              <option value="all">حالة الدفع</option>
              <option value="paid">🟢 خالص</option>
              <option value="unpaid">🔴 متأخر</option>
            </select>
            <select value={filterTeacher} onChange={(e) => setFilterTeacher(e.target.value)} className="bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-[#C5A059] flex-1 sm:w-48">
              <option value="all">👨‍🏫 كل المعلمين</option>
              {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg overflow-hidden transition-all duration-300">
        <div 
          className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center cursor-pointer hover:bg-[#1b212b] transition-colors"
          onClick={() => setIsTableOpen(!isTableOpen)}
        >
          <h3 className="font-bold text-xs sm:text-sm text-[#9BA5B5] select-none">
            {showTrash ? 'الطلاب المحذوفين' : 'سجل الطلاب الكلي'} ({filteredStudents.length})
          </h3>
          <button className="text-[#C5A059] font-bold text-sm select-none">
            {isTableOpen ? '➖ إخفاء السجل' : '➕ عرض السجل'}
          </button>
        </div>
        
        {isTableOpen && (
          <div className="animate-in fade-in duration-200">
            <div className="overflow-x-auto">
              <table className="w-full text-right min-w-[1050px] text-xs sm:text-sm">
                <thead className="bg-[#0d1015] text-[#6B7A90]">
                  <tr>
                    <th className="p-4 w-12 text-center">
                      <input type="checkbox" onChange={handleSelectAll} checked={selectedStudents.length === paginatedStudents.length && paginatedStudents.length > 0} className="w-4 h-4 rounded border-[#232936] bg-[#0d1015] accent-[#C5A059] cursor-pointer" />
                    </th>
                    <th className="p-4">الطالب / الأسرة</th>
                    <th className="p-4">المعلم</th>
                    <th className="p-4 text-center">الماليات والدفع</th>
                    <th className="p-4 text-center">التواصل</th>
                    <th className="p-4 text-center">الحالة</th>
                    <th className="p-4 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232936]">
                  {paginatedStudents.map((student) => {
                    const overdueReturn = student.status === 'paused' && isReturnOverdue(student.pause_expected_return);
                    const subStatus = getSubscriptionStatus(student.subscription_date);

                    return (
                      <tr key={student.id} className={`hover:bg-[#1b212b]/50 ${student.status === 'stopped' ? 'opacity-60 grayscale' : ''} ${selectedStudents.includes(student.id) ? 'bg-[#C5A059]/10' : ''}`}>
                        <td className="p-4 text-center">
                          <input type="checkbox" checked={selectedStudents.includes(student.id)} onChange={() => handleSelectStudent(student.id)} className="w-4 h-4 rounded border-[#232936] bg-[#0d1015] accent-[#C5A059] cursor-pointer" />
                        </td>
                        <td className="p-4 cursor-pointer" onClick={() => handleSelectStudent(student.id)}>
                          <div className="font-bold text-white whitespace-nowrap flex items-center gap-2">
                            {student.student_name || 'بدون اسم'}
                            {overdueReturn && (
                              <span className="text-[10px] bg-red-900/40 text-red-400 border border-red-900/50 px-2 py-0.5 rounded-full font-bold animate-pulse">
                                ⚠️ حان موعد العودة!
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] sm:text-xs text-gray-400 mt-1 whitespace-nowrap">
                            {student.subjects || 'لم تحدد المادة'} {student.age ? `(العمر: ${student.age})` : ''} | توقيت: {student.timezone || 'EST'}
                          </div>
                          {student.status === 'paused' && student.pause_expected_return && (
                            <div className="text-[10px] text-orange-400 mt-0.5">
                              تاريخ العودة: {student.pause_expected_return}
                            </div>
                          )}
                        </td>
                        <td className="p-4 text-[#C5A059] font-semibold whitespace-nowrap flex items-center gap-1.5 h-full pt-6">
                          {student.teachers && (
                            <span className={`text-[9px] px-1.5 py-0.5 rounded ${student.teachers.gender === 'female' ? 'bg-pink-900/30 text-pink-400' : 'bg-blue-900/30 text-blue-400'}`}>
                              {student.teachers.gender === 'female' ? 'أستاذة' : 'أستاذ'}
                            </span>
                          )}
                          {student.teachers?.full_name || 'غير محدد'}
                        </td>
                        <td className="p-4 text-center whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-center">
                            <select value={student.billing_status} onChange={(e) => handleUpdateBilling(student.id, e.target.value)} disabled={showTrash} className={`px-2 py-1 rounded text-[10px] font-bold outline-none cursor-pointer border ${student.billing_status === 'paid' ? 'bg-emerald-900/40 text-emerald-400 border-emerald-900/50' : 'bg-red-900/40 text-red-400 border-red-900/50'}`}>
                              <option value="paid">خالص 🟢</option>
                              <option value="unpaid">متأخر 🔴</option>
                            </select>
                            
                            {subStatus && (
                              <div className={`text-[9px] font-bold ${subStatus.color} mt-0.5 border px-2 py-0.5 rounded-md`}>
                                {subStatus.label} <span className="opacity-80 block text-[8px]">{subStatus.days}</span>
                              </div>
                            )}

                          </div>
                        </td>
                        <td className="p-4 text-center whitespace-nowrap">
                          <button onClick={() => openWhatsApp(student.family_group_link)} className="bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg transition-colors font-bold text-xs">
                            مراسلة 💬
                          </button>
                        </td>
                        <td className="p-4 text-center whitespace-nowrap">
                          <select value={student.status} onChange={(e) => handleUpdateStatus(student.id, e.target.value)} disabled={showTrash} className={`px-2 py-1.5 rounded-lg text-xs font-bold outline-none cursor-pointer border ${student.status === 'active' ? 'bg-emerald-900/40 text-emerald-400 border-emerald-900/50' : student.status === 'paused' ? 'bg-orange-900/40 text-orange-400 border-orange-900/50' : 'bg-red-900/40 text-red-400 border-red-900/50'}`}>
                            <option value="active">نشط 🟢</option>
                            <option value="paused">متوقف 🟠</option>
                            <option value="stopped">منسحب 🔴</option>
                          </select>
                        </td>
                        <td className="p-4 text-center whitespace-nowrap">
                          <div className="flex justify-center items-center gap-2">
                            {!showTrash ? (
                              <>
                                <button onClick={() => openInvoiceModal(student)} title="إصدار فاتورة" className="bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white px-2.5 py-1.5 rounded-lg transition-colors font-bold text-xs">🧾</button>
                                <button onClick={() => openScheduleManager(student)} title="إدارة أيام ومواعيد الطالب" className="bg-purple-600/20 text-purple-400 hover:bg-purple-600 hover:text-white px-2.5 py-1.5 rounded-lg transition-colors font-bold text-xs">🗓️ الجداول</button>
                                <button onClick={() => openEditModal(student)} title="تعديل بيانات الطالب" className="bg-[#C5A059]/20 hover:bg-[#C5A059] text-[#C5A059] hover:text-[#12151c] px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">✏️</button>
                                <button onClick={() => handleToggleDelete(student.id, false)} title="نقل لسلة المحذوفات" className="bg-red-900/20 hover:bg-red-700 text-red-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">🗑️</button>
                              </>
                            ) : (
                              <>
                                <button onClick={() => handleToggleDelete(student.id, true)} title="استرجاع الطالب" className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">♻️</button>
                                <button onClick={() => handleHardDeleteSingle(student.id)} title="حذف نهائي" className="bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">❌</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {paginatedStudents.length === 0 && (
                <div className="p-8 text-center text-gray-500 font-bold text-sm">
                  لا توجد بيانات مطابقة للبحث أو الفلتر المختار.
                </div>
              )}
            </div>
            
            {totalPages > 1 && (
              <div className="p-4 border-t border-[#232936] flex justify-between items-center bg-[#0d1015]">
                <button onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={currentPage === 1} className="bg-[#1b212b] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-bold border border-[#232936] hover:bg-[#232936] transition-colors">السابق</button>
                <span className="text-sm font-bold text-[#9BA5B5]">صفحة {currentPage} من {totalPages}</span>
                <button onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} disabled={currentPage === totalPages} className="bg-[#1b212b] disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-bold border border-[#232936] hover:bg-[#232936] transition-colors">التالي</button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ============================================== */}
      {/* 🗓️ النافذة الذكية لمدير الجداول (Schedule Manager) */}
      {/* ============================================== */}
      {scheduleManagerStudent && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-purple-500/50 rounded-2xl p-6 w-full max-w-3xl shadow-[0_0_40px_rgba(168,85,247,0.15)] max-h-[95vh] overflow-y-auto animate-in zoom-in-95">
            <div className="flex justify-between items-center mb-6 border-b border-[#232936] pb-4">
              <div>
                <h2 className="text-xl font-bold text-purple-400 flex items-center gap-2">
                  🗓️ العيادة الجراحية للجداول
                </h2>
                <p className="text-gray-400 text-sm mt-1">الطالب: {scheduleManagerStudent.student_name} | المنطقة: {scheduleManagerStudent.timezone}</p>
              </div>
              <button onClick={() => setScheduleManagerStudent(null)} className="text-gray-400 hover:text-white bg-[#232936] hover:bg-red-900/50 px-3 py-1.5 rounded-lg transition-colors text-sm font-bold">✖ إغلاق</button>
            </div>

            {scheduleLoading ? (
              <div className="text-center py-10 text-purple-400 font-bold animate-pulse">جاري تحميل الجدول...</div>
            ) : (
              <div className="space-y-6">
                
                {/* 1. قائمة الأوقات الحالية للتعديل أو الحذف */}
                <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-xl">
                  <h3 className="text-white font-bold text-sm mb-3">📍 الأيام والأوقات المسجلة للطالب:</h3>
                  {studentSchedules.length === 0 ? (
                    <p className="text-gray-500 text-sm">لم يتم تسجيل أي أيام لهذا الطالب في الجدول المركزي.</p>
                  ) : (
                    <div className="space-y-3">
                      {studentSchedules.map(sched => (
                        <div key={sched.id} className="flex flex-col sm:flex-row gap-3 items-center bg-[#1b212b] p-3 rounded-lg border border-[#232936]">
                          <div className="flex-1 font-bold text-[#C5A059] text-sm">
                            {sched.day_of_week}
                          </div>
                          <div className="flex items-center gap-2 w-full sm:w-auto">
                            <input 
                              type="time" 
                              defaultValue={sched.student_local_time}
                              onBlur={(e) => {
                                if (e.target.value !== sched.student_local_time) {
                                  handleUpdateScheduleTime(sched.id, e.target.value);
                                }
                              }}
                              className="bg-[#0d1015] border border-[#232936] text-white px-2 py-1.5 rounded text-sm focus:border-purple-500" 
                              dir="ltr"
                              title="تغيير الوقت سيتم حفظه تلقائياً عند النقر خارج المربع"
                            />
                            <span className="text-[10px] text-gray-500 bg-[#0d1015] px-2 py-1 rounded border border-[#232936]">
                              بتوقيت: {sched.timezone}
                            </span>
                          </div>
                          <button onClick={() => handleDeleteScheduleDay(sched.id)} className="bg-red-900/20 hover:bg-red-600 text-red-400 hover:text-white px-3 py-1.5 rounded text-xs font-bold transition-colors w-full sm:w-auto">
                            حذف اليوم
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] text-gray-400 mt-3 text-center">💡 ملاحظة: لتغيير الوقت، اكتب الوقت الجديد في المربع واضغط في أي مكان فارغ بالخارج ليتم الحفظ تلقائياً.</p>
                </div>

                {/* 2. إضافة يوم إضافي للجدول */}
                <div className="bg-[#1b212b]/50 border border-emerald-900/50 p-4 rounded-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-1.5 h-full bg-emerald-500"></div>
                  <h3 className="text-emerald-400 font-bold text-sm mb-3">➕ إضافة حصة جديدة للطالب (يوم إضافي)</h3>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <select value={newScheduleDayId} onChange={(e) => setNewScheduleDayId(e.target.value)} className="flex-1 bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-emerald-500">
                      <option value="">-- اختر اليوم --</option>
                      {WEEK_DAYS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                    <input type="time" value={newScheduleTime} onChange={(e) => setNewScheduleTime(e.target.value)} className="flex-1 bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-emerald-500" dir="ltr" />
                    <button onClick={handleAddNewScheduleDay} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2.5 rounded-lg text-sm transition-colors">
                      إضافة للجدول
                    </button>
                  </div>
                </div>

                {/* 3. نقل الطالب لمعلم آخر */}
                <div className="bg-[#1b212b]/50 border border-orange-900/50 p-4 rounded-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-1.5 h-full bg-orange-500"></div>
                  <h3 className="text-orange-400 font-bold text-sm mb-3">🔄 نقل الطالب بجدوله لمعلم آخر</h3>
                  <p className="text-[11px] text-gray-400 mb-3">سيتم نقل جميع الحصص الحالية والأوقات لمعلم جديد بضغطة زر.</p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <select value={transferTeacherId} onChange={(e) => setTransferTeacherId(e.target.value)} className="flex-1 bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-orange-500">
                      <option value="">-- اختر المعلم الجديد --</option>
                      {teachers.filter(t => t.id !== scheduleManagerStudent.teacher_id).map(t => (
                        <option key={t.id} value={t.id}>{t.full_name}</option>
                      ))}
                    </select>
                    <button onClick={handleTransferTeacher} className="bg-orange-600 hover:bg-orange-500 text-white font-bold px-4 py-2.5 rounded-lg text-sm transition-colors">
                      نقل الطالب والجداول
                    </button>
                  </div>
                </div>

              </div>
            )}
          </div>
        </div>
      )}

      {pausingStudent && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-orange-500/50 rounded-2xl p-6 w-full max-w-md shadow-[0_0_30px_rgba(249,115,22,0.25)] animate-in zoom-in-95">
            <h2 className="text-lg font-bold text-orange-400 mb-4 flex items-center gap-2">
              ⏸️ جدولة التوقف المؤقت: {pausingStudent.student_name}
            </h2>
            <form onSubmit={handleConfirmPause} className="space-y-4">
              <div>
                <label className="block text-[#9BA5B5] text-xs font-bold mb-2">تاريخ بدء التوقف</label>
                <input type="date" value={pauseStartDate} onChange={e=>setPauseStartDate(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm outline-none focus:border-orange-500" required />
              </div>
              <div>
                <label className="block text-[#9BA5B5] text-xs font-bold mb-2">تاريخ العودة المتوقع</label>
                <input type="date" value={pauseExpectedReturn} onChange={e=>setPauseExpectedReturn(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm outline-none focus:border-orange-500" />
              </div>
              <div>
                <label className="block text-[#9BA5B5] text-xs font-bold mb-2">سبب التوقف</label>
                <textarea value={pauseReason} onChange={e=>setPauseReason(e.target.value)} placeholder="مثال: سفر الأسرة، امتحانات دراسية..." className="w-full h-20 bg-[#0d1015] border border-[#232936] text-white p-3 rounded-lg text-sm outline-none focus:border-orange-500 resize-none" />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={pauseLoading} className="flex-1 bg-orange-600 hover:bg-orange-700 text-white font-bold py-2.5 rounded-lg text-sm">
                  {pauseLoading ? 'جاري الحفظ...' : 'تأكيد التوقف ⏸️'}
                </button>
                <button type="button" onClick={() => setPausingStudent(null)} className="flex-1 bg-gray-800 hover:bg-gray-700 text-white font-bold py-2.5 rounded-lg text-sm">
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingStudent && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-2xl shadow-[0_0_30px_rgba(197,160,89,0.25)] max-h-[90vh] overflow-y-auto animate-in zoom-in-95">
            <h2 className="text-lg font-bold text-[#C5A059] mb-4 flex items-center gap-2">
              ✏️ تعديل بيانات الطالب والماليات
            </h2>
            <form onSubmit={handleUpdateStudent} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">اسم الطالب / الأسرة</label>
                  <input type="text" value={editFullName} onChange={(e) => setEditFullName(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" required />
                </div>
                <div>
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">الأعمار</label>
                  <input type="text" value={editAge} onChange={(e) => setEditAge(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">تعديل المنطقة الزمنية</label>
                  <select value={editTimezone} onChange={(e) => setEditTimezone(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm outline-none focus:border-blue-500">
                    <option value="EST">EST - شرق أمريكا</option>
                    <option value="CST">CST - وسط أمريكا</option>
                    <option value="MST 9">MST 9 - الجبلي (صيفاً)</option>
                    <option value="MST 10">MST 10 - أريزونا</option>
                    <option value="PST">PST - المحيط الهادئ</option>
                    <option value="UK">UK - بريطانيا</option>
                    <option value="KSA">KSA - السعودية</option>
                    <option value="EGYPT">EGYPT - مصر</option>
                  </select>
                </div>
                <div className="col-span-1 md:col-span-2">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">المواد</label>
                  <input type="text" value={editSubjects} onChange={(e) => setEditSubjects(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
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
                    {filteredEditTeachersCombobox.map((t) => (
                      <li
                        key={t.id}
                        onClick={() => {
                          setEditTeacherId(t.id);
                          setEditTeacherSearch(t.full_name);
                          setIsEditTeacherDropdownOpen(false);
                        }}
                        className="px-4 py-2 hover:bg-[#232936] cursor-pointer text-white flex items-center gap-2"
                      >
                        <span className={`text-[9px] px-1.5 py-0.5 rounded ${t.gender === 'female' ? 'bg-pink-900/30 text-pink-400' : 'bg-blue-900/30 text-blue-400'}`}>
                          {t.gender === 'female' ? 'أستاذة' : 'أستاذ'}
                        </span>
                        {t.full_name}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-[#0d1015]/50 p-4 rounded-lg border border-[#232936]">
                <div>
                  <label className="block text-[#C5A059] text-[10px] sm:text-xs font-bold mb-2">الحصص</label>
                  <input type="number" value={editSessionsCount} onChange={e=>setEditSessionsCount(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-2 py-2 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
                <div>
                  <label className="block text-[#C5A059] text-[10px] sm:text-xs font-bold mb-2">المدة (د)</label>
                  <input type="number" value={editSessionDuration} onChange={e=>setEditSessionDuration(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-2 py-2 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
                <div>
                  <label className="block text-[#C5A059] text-[10px] sm:text-xs font-bold mb-2">السعر</label>
                  <input type="number" step="0.5" value={editHourlyRate} onChange={e=>setEditHourlyRate(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-2 py-2 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" dir="ltr" />
                </div>
                <div>
                  <label className="block text-[#C5A059] text-[10px] sm:text-xs font-bold mb-2">تاريخ الاشتراك</label>
                  <input type="date" value={editSubscriptionDate} onChange={e=>setSubscriptionDate(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-2 py-2 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
              </div>

              <div>
                <label className="block text-emerald-400 text-xs sm:text-sm font-bold mb-2">جروب WhatsApp</label>
                <input type="url" value={editFamilyGroupLink} onChange={(e) => setEditFamilyGroupLink(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-emerald-500" dir="ltr" />
              </div>
              <div className="flex gap-3 pt-3">
                <button type="submit" disabled={editLoading} className="flex-1 bg-gradient-to-r from-[#C5A059] to-[#D4AF37] text-[#12151c] font-bold py-2.5 rounded-lg text-sm">
                  {editLoading ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
                <button type="button" onClick={() => setEditingStudent(null)} className="flex-1 bg-gray-800 hover:bg-gray-700 text-white font-bold py-2.5 rounded-lg text-sm">
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {invoiceStudent && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#1b212b] border border-blue-900/50 rounded-2xl p-6 w-full max-w-lg shadow-[0_0_40px_rgba(59,130,246,0.2)] animate-in zoom-in-95">
            <div className="flex justify-between items-center mb-4 border-b border-[#232936] pb-3">
              <h2 className="text-lg font-bold text-blue-400 flex items-center gap-2">🧾 إصدار فاتورة: {invoiceStudent.student_name}</h2>
              <button onClick={() => setInvoiceStudent(null)} className="text-gray-400 hover:text-white">❌</button>
            </div>
            
            <div className="mb-4">
              <label className="block text-[#9BA5B5] text-xs font-bold mb-2">رسالة الواتساب (للحسابات):</label>
              <textarea readOnly value={invoiceMessage} className="w-full h-40 bg-[#0d1015] border border-[#232936] rounded-lg p-4 text-white text-sm outline-none resize-none" dir="rtl" />
            </div>

            <div className="flex flex-col sm:flex-row gap-3 mt-6">
              <button onClick={() => { navigator.clipboard.writeText(invoiceMessage); showToast('تم نسخ الرسالة بنجاح!', 'success'); }} className="flex-1 bg-[#232936] hover:bg-[#323b4d] text-white font-bold py-3 rounded-lg text-sm transition-colors">
                📋 نسخ الرسالة العربية
              </button>
              <button 
                onClick={generatePDF} 
                disabled={isSavingInvoice}
                className="flex-1 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/50 font-bold py-3 rounded-lg text-sm transition-colors flex justify-center items-center gap-2"
              >
                {isSavingInvoice ? 'جاري الحفظ...' : '⬇️ طباعة وحفظ PDF'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
