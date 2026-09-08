"use client";

import { useState, useEffect, useMemo } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { z } from 'zod'; 

const teacherSchema = z.object({
  fullName: z.string()
    .min(3, { message: 'اسم المعلم يجب أن يكون 3 حروف على الأقل' })
    .max(50, { message: 'الاسم طويل جداً' })
    .regex(/^[\u0600-\u06FFa-zA-Z\s]+$/, { message: 'الاسم يجب أن يحتوي على حروف فقط' }),
  gender: z.enum(['male', 'female']),
  subjects: z.string().max(100, { message: 'المواد تتجاوز الحد المسموح' }).optional(),
  zoomLink: z.union([z.literal(''), z.string().url({ message: 'يجب إدخال رابط Zoom صحيح' })]).optional(),
  whatsappLink: z.union([z.literal(''), z.string().url({ message: 'يجب إدخال رابط WhatsApp صحيح' })]).optional(),
  
  hourlyRate: z.coerce.number().min(0, { message: 'سعر الساعة يجب أن يكون رقماً صحيحاً' }),
  currency: z.enum(['EGP', 'USD']),
  cashNumber: z.string().max(20, { message: 'رقم الكاش طويل جداً' }).optional(),
  timesheetLink: z.union([z.literal(''), z.string().url({ message: 'يجب إدخال رابط شيت صحيح' })]).optional(),
});

export default function Teachers() {
  const [supabase] = useState(() =>
    createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  );

  const [rawTeachers, setRawTeachers] = useState<any[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [isMaster, setIsMaster] = useState(false);
  const [supervisorsList, setSupervisorsList] = useState<any[]>([]);
  const [selectedSupFilter, setSelectedSupFilter] = useState<string>('all');
  const [showTrash, setShowTrash] = useState(false);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 25;

  const [selectedTeachers, setSelectedTeachers] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  // UI States
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [isTableOpen, setIsTableOpen] = useState(true);

  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState('male');
  const [subjects, setSubjects] = useState(''); 
  const [zoomLink, setZoomLink] = useState('');
  const [whatsappLink, setWhatsappLink] = useState('');
  const [hourlyRate, setHourlyRate] = useState('');
  const [currency, setCurrency] = useState('EGP');
  const [cashNumber, setCashNumber] = useState('');
  const [timesheetLink, setTimesheetLink] = useState('');
  const [loading, setLoading] = useState(false);
  
  const [editingTeacher, setEditingTeacher] = useState<any | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editGender, setEditGender] = useState('male');
  const [editSubjects, setEditSubjects] = useState('');
  const [editZoomLink, setEditZoomLink] = useState('');
  const [editWhatsappLink, setEditWhatsappLink] = useState('');
  const [editHourlyRate, setEditHourlyRate] = useState('');
  const [editCurrency, setEditCurrency] = useState('EGP');
  const [editCashNumber, setEditCashNumber] = useState('');
  const [editTimesheetLink, setEditTimesheetLink] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | null}>({msg: '', type: null});

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  useEffect(() => {
    fetchInitialData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTrash]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedTeachers([]);
  }, [searchQuery, filterStatus, showTrash, selectedSupFilter]);

  const fetchInitialData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    setCurrentUserId(user.id);
    const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single();
    const masterStatus = profile?.role === 'master' || profile?.role === 'admin';
    setIsMaster(masterStatus);

    if (masterStatus) {
      const { data: sups } = await supabase.from('profiles').select('id, full_name').in('role', ['supervisor', 'master', 'admin']);
      if (sups) setSupervisorsList(sups);
    }

    await fetchTeachersData(user.id, masterStatus);
  };

  const fetchTeachersData = async (userId: string, masterStatus: boolean) => {
    let teachersQuery = supabase
      .from('teachers')
      .select('*, supervisor_id')
      .eq('is_deleted', showTrash)
      .order('created_at', { ascending: false });

    if (!masterStatus) {
      teachersQuery = teachersQuery.eq('supervisor_id', userId);
    }

    const { data } = await teachersQuery;
    if (data) setRawTeachers(data);
  };

  const teachers = useMemo(() => {
    if (isMaster && selectedSupFilter !== 'all') {
      return rawTeachers.filter(t => t.supervisor_id === selectedSupFilter);
    }
    return rawTeachers;
  }, [rawTeachers, isMaster, selectedSupFilter]);

  const filteredTeachers = useMemo(() => {
    let filtered = teachers;
    if (searchQuery) filtered = filtered.filter(t => t.full_name?.toLowerCase().includes(searchQuery.toLowerCase()));
    if (filterStatus !== 'all') {
      const isActive = filterStatus === 'active';
      filtered = filtered.filter(t => t.is_active === isActive);
    }
    return filtered;
  }, [teachers, searchQuery, filterStatus]);

  const paginatedTeachers = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredTeachers.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredTeachers, currentPage]);

  const totalPages = Math.ceil(filteredTeachers.length / ITEMS_PER_PAGE) || 1;

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedTeachers(paginatedTeachers.map(t => t.id));
    } else {
      setSelectedTeachers([]);
    }
  };

  const handleSelectTeacher = (teacherId: string) => {
    setSelectedTeachers(prev => 
      prev.includes(teacherId) ? prev.filter(id => id !== teacherId) : [...prev, teacherId]
    );
  };

  const handleBulkStatusUpdate = async (newStatus: boolean) => {
    if (selectedTeachers.length === 0) return;
    const statusName = newStatus ? 'نشط' : 'مجمد';
    
    if (!confirm(`هل أنت متأكد من تغيير حالة ${selectedTeachers.length} معلم إلى "${statusName}"؟`)) return;
    
    setBulkLoading(true);
    const { error } = await supabase.from('teachers').update({ is_active: newStatus }).in('id', selectedTeachers);

    if (!error) {
      showToast(`تم تحديث حالة ${selectedTeachers.length} معلم بنجاح!`, 'success');
      setSelectedTeachers([]);
      fetchTeachersData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ أثناء التحديث الجماعي.', 'error');
    }
    setBulkLoading(false);
  };

  const handleBulkDeleteToggle = async () => {
    if (selectedTeachers.length === 0) return;
    const actionText = showTrash ? 'استرجاع' : 'نقل للسلة';
    
    if (!confirm(`هل أنت متأكد من ${actionText} ${selectedTeachers.length} معلم؟`)) return;

    setBulkLoading(true);
    const { error } = await supabase.from('teachers').update({ is_deleted: !showTrash }).in('id', selectedTeachers);

    if (!error) {
      showToast(`تم ${actionText} ${selectedTeachers.length} معلم بنجاح!`, 'success');
      setSelectedTeachers([]);
      fetchTeachersData(currentUserId, isMaster);
    } else {
      showToast(`حدث خطأ أثناء الإجراء الجماعي.`, 'error');
    }
    setBulkLoading(false);
  };

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const validation = teacherSchema.safeParse({
      fullName,
      gender,
      subjects,
      zoomLink: zoomLink.trim(),
      whatsappLink: whatsappLink.trim(),
      hourlyRate: hourlyRate || 0,
      currency,
      cashNumber: cashNumber.trim(),
      timesheetLink: timesheetLink.trim()
    });

    if (!validation.success) {
      showToast(validation.error.issues[0].message, 'error');
      setLoading(false);
      return;
    }

    const validatedData = validation.data;
    const subjectsArray = validatedData.subjects ? validatedData.subjects.split(',').map(s => s.trim()).filter(s => s !== '') : [];

    const { error } = await supabase.from('teachers').insert([{
      supervisor_id: currentUserId || null,
      full_name: validatedData.fullName,
      gender: validatedData.gender,
      subjects: subjectsArray,
      zoom_link: validatedData.zoomLink || '',
      whatsapp_group_link: validatedData.whatsappLink || '',
      hourly_rate: validatedData.hourlyRate,
      currency: validatedData.currency,
      cash_number: validatedData.cashNumber || '',
      timesheet_link: validatedData.timesheetLink || '',
      is_active: true,
      is_deleted: false
    }]);

    if (error) {
      showToast('حدث خطأ أثناء الإضافة', 'error');
    } else {
      showToast('تمت إضافة المعلم والبيانات المالية بنجاح!', 'success');
      setFullName(''); setGender('male'); setSubjects(''); setZoomLink(''); setWhatsappLink(''); 
      setHourlyRate(''); setCashNumber(''); setTimesheetLink(''); setCurrency('EGP');
      setIsAddFormOpen(false);
      fetchTeachersData(currentUserId, isMaster);
    }
    setLoading(false);
  };

  const openEditModal = (teacher: any) => {
    setEditingTeacher(teacher);
    setEditFullName(teacher.full_name || '');
    setEditGender(teacher.gender || 'male');
    setEditSubjects(teacher.subjects ? teacher.subjects.join(', ') : '');
    setEditZoomLink(teacher.zoom_link || '');
    setEditWhatsappLink(teacher.whatsapp_group_link || '');
    setEditHourlyRate(teacher.hourly_rate?.toString() || '');
    setEditCurrency(teacher.currency || 'EGP');
    setEditCashNumber(teacher.cash_number || '');
    setEditTimesheetLink(teacher.timesheet_link || '');
  };

  const handleUpdateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeacher) return;
    setEditLoading(true);

    const validation = teacherSchema.safeParse({
      fullName: editFullName,
      gender: editGender,
      subjects: editSubjects,
      zoomLink: editZoomLink.trim(),
      whatsappLink: editWhatsappLink.trim(),
      hourlyRate: editHourlyRate || 0,
      currency: editCurrency,
      cashNumber: editCashNumber.trim(),
      timesheetLink: editTimesheetLink.trim()
    });

    if (!validation.success) {
      showToast(validation.error.issues[0].message, 'error');
      setEditLoading(false);
      return;
    }

    const validatedData = validation.data;
    const subjectsArray = validatedData.subjects ? validatedData.subjects.split(',').map(s => s.trim()).filter(s => s !== '') : [];

    const { error } = await supabase
      .from('teachers')
      .update({
        full_name: validatedData.fullName,
        gender: validatedData.gender,
        subjects: subjectsArray,
        zoom_link: validatedData.zoomLink || '',
        whatsapp_group_link: validatedData.whatsappLink || '',
        hourly_rate: validatedData.hourlyRate,
        currency: validatedData.currency,
        cash_number: validatedData.cashNumber || '',
        timesheet_link: validatedData.timesheetLink || ''
      })
      .eq('id', editingTeacher.id);

    if (error) {
      showToast('حدث خطأ أثناء التحديث', 'error');
    } else {
      showToast('تم تحديث بيانات المعلم بنجاح!', 'success');
      setEditingTeacher(null);
      fetchTeachersData(currentUserId, isMaster);
    }
    setEditLoading(false);
  };

  const handleToggleDelete = async (teacherId: string, currentDeletedState: boolean) => {
    const actionText = currentDeletedState ? 'استرجاع' : 'نقل للسلة';
    if (!confirm(`هل أنت متأكد من ${actionText}؟`)) return;

    const { error } = await supabase
      .from('teachers')
      .update({ is_deleted: !currentDeletedState })
      .eq('id', teacherId);

    if (!error) {
      showToast(`تم ${actionText} بنجاح`, 'success');
      fetchTeachersData(currentUserId, isMaster);
    } else {
      showToast(`حدث خطأ أثناء الإجراء`, 'error');
    }
  };

  const handleToggleActive = async (teacherId: string, currentStatus: boolean) => {
    const { error } = await supabase.from('teachers').update({ is_active: !currentStatus }).eq('id', teacherId);
    if (!error) {
      showToast(`تم ${!currentStatus ? 'تفعيل' : 'تجميد'} المعلم بنجاح.`, 'success');
      fetchTeachersData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ أثناء تحديث الحالة.', 'error');
    }
  };

  const handleHardDeleteSingle = async (teacherId: string) => {
    if (!confirm('⚠️ تحذير: سيتم مسح هذا المعلم نهائياً من قاعدة البيانات. هل أنت متأكد؟')) return;
    
    const { error } = await supabase.from('teachers').delete().eq('id', teacherId);
    
    if (!error) {
      showToast('تم الحذف النهائي بنجاح 🧹', 'success');
      fetchTeachersData(currentUserId, isMaster);
    } else {
      showToast('حدث خطأ أثناء الحذف النهائي.', 'error');
    }
  };

  const handleEmptyTrash = async () => {
    if (!confirm('🚨 تحذير خطير: سيتم مسح جميع المعلمين في السلة نهائياً ولا يمكن استرجاعهم! هل تريد الاستمرار؟')) return;
    if (!confirm('تأكيد أخير: هل أنت متأكد 100% من تنظيف السلة بالكامل؟ 🧨')) return;
    
    setBulkLoading(true);
    const { error } = await supabase.from('teachers').delete().eq('is_deleted', true);
    
    if (!error) {
      showToast('تم تنظيف السلة بالكامل! 🧹', 'success');
      fetchTeachersData(currentUserId, isMaster);
      setSelectedTeachers([]);
    } else {
      showToast('حدث خطأ أثناء تنظيف السلة.', 'error');
    }
    setBulkLoading(false);
  };

  const openLink = (link: string) => {
    if (link && link.includes('http')) {
      window.open(link, '_blank');
    } else {
      showToast('لا يوجد رابط صالح مسجل.', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-24">
      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

      {selectedTeachers.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#161a22] border border-[#C5A059] shadow-[0_10px_40px_rgba(0,0,0,0.6)] rounded-2xl px-4 py-3 flex items-center justify-between sm:justify-center gap-3 sm:gap-6 w-[95%] sm:w-auto overflow-x-auto whitespace-nowrap">
          <span className="bg-[#C5A059] text-[#12151c] font-bold px-3 py-1.5 rounded-lg text-sm">
            {selectedTeachers.length} محدد
          </span>
          
          {!showTrash ? (
            <div className="flex gap-2">
              <button disabled={bulkLoading} onClick={() => handleBulkStatusUpdate(true)} className="bg-emerald-900/40 text-emerald-400 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-emerald-900/50">تفعيل 🟢</button>
              <button disabled={bulkLoading} onClick={() => handleBulkStatusUpdate(false)} className="bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-gray-700">تجميد ⚪</button>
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
            {showTrash ? '🗑️ سلة محذوفات المعلمين' : 'سجل المعلمين وإدارة الروابط'}
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            {showTrash ? 'يمكنك استعادة أي معلم تم حذفه مسبقاً' : `إدارة بيانات المعلمين (${filteredTeachers.length} معلم معروض)`}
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
                <span>{isAddFormOpen ? '➖ إغلاق النموذج' : '➕ إضافة معلم جديد'}</span>
              </button>
            )}
            {showTrash && teachers.length > 0 && (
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
              <span>{showTrash ? '📋 عرض المعلمين النشطين' : '🗑️ سلة المحذوفات'}</span>
            </button>
          </div>
        </div>
      </div>
      
      {!showTrash && isAddFormOpen && !isMaster && (
        <div className="animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="bg-[#161a22] border border-[#232936] rounded-xl p-4 sm:p-6 shadow-lg mb-6">
            <h2 className="text-base sm:text-lg font-bold text-[#C5A059] mb-4 flex items-center gap-2">
              <span>👨‍🏫</span> تسجيل معلم جديد
            </h2>
            <form onSubmit={handleAddTeacher} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">اسم المعلم</label>
                  <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="مثال: أحمد محمود" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" required />
                </div>
                <div>
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">النوع</label>
                  <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg text-sm appearance-none focus:outline-none focus:border-[#C5A059]">
                    <option value="male">ذكر (أستاذ)</option>
                    <option value="female">أنثى (أستاذة)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div>
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">المواد التي يدرسها (افصل بفاصلة)</label>
                  <input type="text" value={subjects} onChange={(e) => setSubjects(e.target.value)} placeholder="مثال: قرآن, لغة عربية" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
                 <div>
                  <label className="block text-emerald-400 text-xs sm:text-sm font-bold mb-2">رقم الكاش / المحفظة (الراتب)</label>
                  <input type="text" value={cashNumber} onChange={(e) => setCashNumber(e.target.value)} placeholder="مثال: 01012345678" className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-emerald-500" dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#0d1015]/50 p-4 rounded-lg border border-[#232936]">
                <div>
                  <label className="block text-[#C5A059] text-xs sm:text-sm font-bold mb-2">سعر الساعة الأساسي</label>
                  <input type="number" step="0.5" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} placeholder="مثال: 50" className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" required dir="ltr"/>
                </div>
                <div>
                  <label className="block text-[#C5A059] text-xs sm:text-sm font-bold mb-2">عملة الدفع</label>
                  <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-4 py-3 rounded-lg text-sm appearance-none focus:outline-none focus:border-[#C5A059]" dir="ltr">
                    <option value="EGP">جنيه مصري (EGP)</option>
                    <option value="USD">دولار أمريكي (USD)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-blue-400 text-xs sm:text-sm font-bold mb-2">رابط شيت الحصص (Google Sheet)</label>
                  <input type="url" value={timesheetLink} onChange={(e) => setTimesheetLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/..." className="w-full bg-[#0d1015] border border-blue-900/50 text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-blue-500" dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-blue-400 text-xs sm:text-sm font-bold mb-2">الرابط الدائم (Zoom)</label>
                  <input type="url" value={zoomLink} onChange={(e) => setZoomLink(e.target.value)} placeholder="https://zoom.us/j/..." className="w-full bg-[#0d1015] border border-blue-900/50 text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-blue-500" dir="ltr" />
                </div>
                <div>
                  <label className="block text-emerald-400 text-xs sm:text-sm font-bold mb-2">جروب المعلم (WhatsApp)</label>
                  <input type="url" value={whatsappLink} onChange={(e) => setWhatsappLink(e.target.value)} placeholder="https://chat.whatsapp.com/..." className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-emerald-500" dir="ltr" />
                </div>
              </div>

              <div className="mt-4">
                <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3.5 rounded-lg flex items-center justify-center gap-2 text-sm sm:text-base shadow-lg">
                  <span>➕</span> تسجيل المعلم والبيانات المالية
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
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="flex-1 w-full flex items-center gap-3 bg-[#0d1015] border border-[#232936] px-4 py-2.5 rounded-lg focus-within:border-[#C5A059] transition-colors">
            <span className="text-lg">🔍</span>
            <input 
              type="text" 
              value={searchQuery} 
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم المعلم..." 
              className="w-full bg-transparent border-none text-white focus:outline-none text-sm placeholder-gray-500"
            />
          </div>
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} disabled={showTrash} className="w-full sm:w-48 bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-[#C5A059] disabled:opacity-50">
            <option value="all">كل الحالات</option>
            <option value="active">🟢 نشط</option>
            <option value="inactive">⚪ مجمد</option>
          </select>
        </div>
      </div>

      <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg overflow-hidden transition-all duration-300">
        <div 
          className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center cursor-pointer hover:bg-[#1b212b]"
          onClick={() => setIsTableOpen(!isTableOpen)}
        >
          <h3 className="font-bold text-xs sm:text-sm text-[#9BA5B5] select-none">
            {showTrash ? 'المعلمون في سلة المحذوفات' : 'قائمة المعلمين المسجلين'} ({filteredTeachers.length})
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
                      <input type="checkbox" onChange={handleSelectAll} checked={selectedTeachers.length === paginatedTeachers.length && paginatedTeachers.length > 0} className="w-4 h-4 rounded border-[#232936] bg-[#0d1015] accent-[#C5A059] cursor-pointer" />
                    </th>
                    <th className="p-4">الاسم والمواد</th>
                    <th className="p-4 text-center">الماليات والشيت</th>
                    <th className="p-4 text-center">الروابط</th>
                    <th className="p-4 text-center">الحالة</th>
                    <th className="p-4 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232936]">
                  {paginatedTeachers.map((teacher) => (
                    <tr key={teacher.id} className={`hover:bg-[#1b212b]/50 ${!teacher.is_active ? 'opacity-60' : ''} ${selectedTeachers.includes(teacher.id) ? 'bg-[#C5A059]/10' : ''}`}>
                      <td className="p-4 text-center">
                        <input type="checkbox" checked={selectedTeachers.includes(teacher.id)} onChange={() => handleSelectTeacher(teacher.id)} className="w-4 h-4 rounded border-[#232936] bg-[#0d1015] accent-[#C5A059] cursor-pointer" />
                      </td>
                      <td className="p-4 cursor-pointer" onClick={() => handleSelectTeacher(teacher.id)}>
                        <div className="font-bold text-white whitespace-nowrap flex items-center gap-2">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full ${teacher.gender === 'female' ? 'bg-pink-900/30 text-pink-400' : 'bg-blue-900/30 text-blue-400'}`}>
                            {teacher.gender === 'female' ? 'أستاذة' : 'أستاذ'}
                          </span>
                          {teacher.full_name}
                        </div>
                        <div className="text-[10px] text-gray-500 mt-1">
                          {teacher.subjects && teacher.subjects.length > 0 ? teacher.subjects.join(' • ') : 'المواد غير محددة'}
                        </div>
                      </td>
                      
                      <td className="p-4 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-1">
                          <span className="text-[#C5A059] font-bold text-sm bg-[#C5A059]/10 px-2 py-0.5 rounded">
                            {teacher.hourly_rate} {teacher.currency} / ساعة
                          </span>
                          <span className="text-[10px] text-gray-400 font-bold">
                            كاش: {teacher.cash_number || 'لم يسجل'}
                          </span>
                          {teacher.timesheet_link ? (
                            <a href={teacher.timesheet_link} target="_blank" rel="noreferrer" className="text-[10px] text-blue-400 hover:text-blue-300 underline font-bold mt-1">
                              فتح الشيت 🔗
                            </a>
                          ) : (
                            <span className="text-[10px] text-red-500 mt-1">لا يوجد شيت</span>
                          )}
                        </div>
                      </td>

                      <td className="p-4 text-center whitespace-nowrap">
                        <div className="flex justify-center gap-2">
                          <button onClick={() => openLink(teacher.zoom_link)} title="فتح Zoom" className="bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white px-2.5 py-1.5 rounded transition-colors font-bold text-xs">Zoom</button>
                          <button onClick={() => openLink(teacher.whatsapp_group_link)} title="فتح الواتساب" className="bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white px-2.5 py-1.5 rounded transition-colors font-bold text-xs">WA</button>
                        </div>
                      </td>
                      <td className="p-4 text-center whitespace-nowrap">
                        {teacher.is_active ? (
                          <span className="bg-emerald-900/40 text-emerald-400 border border-emerald-900/50 px-2 py-1 rounded text-xs font-bold">نشط</span>
                        ) : (
                          <span className="bg-gray-800 text-gray-400 px-2 py-1 rounded text-xs font-bold">مجمد</span>
                        )}
                      </td>
                      <td className="p-4 text-center whitespace-nowrap">
                        <div className="flex justify-center items-center gap-2">
                          {!showTrash ? (
                            <>
                              <button onClick={() => openEditModal(teacher)} title="تعديل بيانات المعلم" className="bg-[#C5A059]/20 hover:bg-[#C5A059] text-[#C5A059] hover:text-[#12151c] px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">✏️ تعديل</button>
                              <button onClick={() => handleToggleActive(teacher.id, teacher.is_active)} className={`px-2.5 py-1.5 rounded-lg font-bold text-xs transition-colors ${teacher.is_active ? 'bg-orange-600/20 text-orange-400 hover:bg-orange-600 hover:text-white' : 'bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white'}`}>
                                {teacher.is_active ? 'تجميد' : 'تفعيل'}
                              </button>
                              <button onClick={() => handleToggleDelete(teacher.id, false)} title="نقل لسلة المحذوفات" className="bg-red-900/20 hover:bg-red-700 text-red-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">🗑️</button>
                            </>
                          ) : (
                            <>
                              <button onClick={() => handleToggleDelete(teacher.id, true)} className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white px-3 py-1.5 rounded-lg font-bold transition-colors text-xs">♻️ استرجاع</button>
                              <button onClick={() => handleHardDeleteSingle(teacher.id)} title="حذف نهائي" className="bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">❌ نهائي</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {paginatedTeachers.length === 0 && (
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

      {/* نافذة التعديل */}
      {editingTeacher && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-2xl shadow-[0_0_30px_rgba(197,160,89,0.25)] max-h-[90vh] overflow-y-auto animate-in zoom-in-95">
            <h2 className="text-lg font-bold text-[#C5A059] mb-4 flex items-center gap-2">
              ✏️ تعديل بيانات المعلم والماليات
            </h2>
            <form onSubmit={handleUpdateTeacher} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">اسم المعلم</label>
                  <input type="text" value={editFullName} onChange={(e) => setEditFullName(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" required />
                </div>
                <div>
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">النوع</label>
                  <select value={editGender} onChange={(e) => setEditGender(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm appearance-none focus:outline-none focus:border-[#C5A059]">
                    <option value="male">أستاذ</option>
                    <option value="female">أستاذة</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">المواد</label>
                  <input type="text" value={editSubjects} onChange={(e) => setEditSubjects(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
                </div>
                <div>
                  <label className="block text-emerald-400 text-xs sm:text-sm font-bold mb-2">رقم الكاش</label>
                  <input type="text" value={editCashNumber} onChange={(e) => setEditCashNumber(e.target.value)} className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-emerald-500" dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#0d1015]/50 p-4 rounded-lg border border-[#232936]">
                <div>
                  <label className="block text-[#C5A059] text-xs sm:text-sm font-bold mb-2">سعر الساعة الأساسي</label>
                  <input type="number" step="0.5" value={editHourlyRate} onChange={(e) => setEditHourlyRate(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" required dir="ltr"/>
                </div>
                <div>
                  <label className="block text-[#C5A059] text-xs sm:text-sm font-bold mb-2">العملة</label>
                  <select value={editCurrency} onChange={(e) => setEditCurrency(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-4 py-2.5 rounded-lg text-sm appearance-none focus:outline-none focus:border-[#C5A059]" dir="ltr">
                    <option value="EGP">EGP</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <div>
                  <label className="block text-blue-400 text-xs sm:text-sm font-bold mb-2">رابط شيت الحصص</label>
                  <input type="url" value={editTimesheetLink} onChange={(e) => setEditTimesheetLink(e.target.value)} className="w-full bg-[#0d1015] border border-blue-900/50 text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-blue-500" dir="ltr" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-blue-400 text-xs sm:text-sm font-bold mb-2">رابط Zoom</label>
                  <input type="url" value={editZoomLink} onChange={(e) => setEditZoomLink(e.target.value)} className="w-full bg-[#0d1015] border border-blue-900/50 text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-blue-500" dir="ltr" />
                </div>
                <div>
                  <label className="block text-emerald-400 text-xs sm:text-sm font-bold mb-2">جروب WhatsApp</label>
                  <input type="url" value={editWhatsappLink} onChange={(e) => setEditWhatsappLink(e.target.value)} className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-emerald-500" dir="ltr" />
                </div>
              </div>

              <div className="flex gap-3 pt-4 border-t border-[#232936]">
                <button type="submit" disabled={editLoading} className="flex-1 bg-gradient-to-r from-[#C5A059] to-[#D4AF37] text-[#12151c] font-bold py-3 rounded-lg text-sm shadow-md">
                  {editLoading ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
                <button type="button" onClick={() => setEditingTeacher(null)} className="flex-1 bg-gray-800 hover:bg-gray-700 text-white font-bold py-3 rounded-lg text-sm">
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
