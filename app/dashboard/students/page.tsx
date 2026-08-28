// المسار: app/dashboard/students/page.tsx
"use client";

import { useState, useEffect, useMemo, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod'; // 👈 استدعاء الحارس الذكي

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

// 🛡️ درع الحماية (Zod Schema): تم إصلاح كود الـ Regex ليعمل بسلاسة
const studentSchema = z.object({
  fullName: z.string()
    .min(3, { message: 'اسم الطالب يجب أن يكون 3 حروف على الأقل' })
    .max(50, { message: 'الاسم طويل جداً، الحد الأقصى 50 حرف' })
    .regex(/^[\u0600-\u06FFa-zA-Z\s]+$/, { message: 'الاسم يجب أن يحتوي على حروف فقط (بدون أرقام أو رموز)' }),
  age: z.string().max(20, { message: 'العمر المدخل غير منطقي' }).optional(),
  subjects: z.string().max(100, { message: 'المواد المدخلة تتجاوز الحد المسموح' }).optional(),
  teacherId: z.string().min(1, { message: 'يجب اختيار المعلم' }),
  familyGroupLink: z.union([
    z.literal(''),
    z.string().url({ message: 'يجب إدخال رابط صحيح يبدأ بـ http أو https' })
  ]).optional(),
});

export default function Students() {
  const [students, setStudents] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<string>('مجهول');
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [showTrash, setShowTrash] = useState(false);
  
  // 👈 حالات الفلاتر والبحث المتقدم
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterTeacher, setFilterTeacher] = useState('all');

  // 👈 حالات نظام الدفعات (Pagination)
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 25;

  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [subjects, setSubjects] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [familyGroupLink, setFamilyGroupLink] = useState('');
  const [loading, setLoading] = useState(false);
  
  const [teacherSearch, setTeacherSearch] = useState('');
  const [isTeacherDropdownOpen, setIsTeacherDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [editingStudent, setEditingStudent] = useState<any | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editAge, setEditAge] = useState('');
  const [editSubjects, setEditSubjects] = useState('');
  const [editTeacherId, setEditTeacherId] = useState('');
  const [editFamilyGroupLink, setEditFamilyGroupLink] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  const [editTeacherSearch, setEditTeacherSearch] = useState('');
  const [isEditTeacherDropdownOpen, setIsEditTeacherDropdownOpen] = useState(false);
  const editDropdownRef = useRef<HTMLDivElement>(null);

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

  // العودة للصفحة الأولى وتفريغ التحديد عند تغيير الفلاتر
  useEffect(() => {
    setCurrentPage(1);
    setSelectedStudents([]);
  }, [searchQuery, filterStatus, filterTeacher, showTrash]);

  useEffect(() => {
    if (teacherId && teachers.length > 0) {
      const selected = teachers.find(t => t.id === teacherId);
      if (selected) setTeacherSearch(selected.full_name);
    }
  }, [teacherId, teachers]);

  const fetchInitialData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setCurrentUserId(user.id);
      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).single();
      if (profile) setCurrentUser(profile.full_name || 'موظف');
    }
    
    const { data: tData } = await supabase.from('teachers').select('id, full_name, gender').eq('is_active', true).eq('is_deleted', false);
    if (tData) setTeachers(tData);

    fetchStudents();
  };

  const fetchStudents = async () => {
    const { data } = await supabase
      .from('students')
      .select('*, teachers(full_name, gender)')
      .eq('is_deleted', showTrash)
      .order('created_at', { ascending: false });
    if (data) setStudents(data);
  };

  // 👈 تطبيق الفلاتر المتقدمة
  const filteredStudents = useMemo(() => {
    let filtered = students;
    if (searchQuery) filtered = filtered.filter(s => s.student_name?.toLowerCase().includes(searchQuery.toLowerCase()));
    if (filterStatus !== 'all') filtered = filtered.filter(s => s.status === filterStatus);
    if (filterTeacher !== 'all') filtered = filtered.filter(s => s.teacher_id === filterTeacher);
    return filtered;
  }, [students, searchQuery, filterStatus, filterTeacher]);

  // 👈 تطبيق نظام الدفعات (Pagination)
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
    const { error } = await supabase.from('students').update({ status: newStatus }).in('id', selectedStudents);

    if (!error) {
      showToast(`تم تحديث حالة ${selectedStudents.length} طالب بنجاح!`, 'success');
      setSelectedStudents([]);
      fetchStudents();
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

    if (!error) {
      showToast(`تم ${actionText} ${selectedStudents.length} طالب بنجاح!`, 'success');
      setSelectedStudents([]);
      fetchStudents();
    } else {
      showToast(`حدث خطأ أثناء الإجراء الجماعي.`, 'error');
    }
    setBulkLoading(false);
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // 🛡️ تفعيل الحارس للفحص قبل الإرسال لقاعدة البيانات
      const validatedData = studentSchema.parse({
        fullName,
        age,
        subjects,
        teacherId,
        familyGroupLink: familyGroupLink.trim()
      });

      const { data, error } = await supabase.from('students').insert([{
        supervisor_id: currentUserId,
        student_name: validatedData.fullName,
        family_name: validatedData.fullName,
        age: validatedData.age || '', 
        subjects: validatedData.subjects || '',
        teacher_id: validatedData.teacherId,
        family_group_link: validatedData.familyGroupLink || '',
        status: 'active',
        is_deleted: false
      }]);

      if (error) throw error;

      showToast('تم تسجيل الطالب بنجاح! 🎉', 'success');
      setFullName(''); setAge(''); setSubjects(''); setTeacherId(''); setTeacherSearch(''); setFamilyGroupLink('');
      fetchStudents();

    } catch (error: any) {
      // التقاط رسائل الخطأ من الحارس أو من قاعدة البيانات
      if (error instanceof z.ZodError) {
        showToast(error.errors[0].message, 'error');
      } else {
        showToast('حدث خطأ أثناء تسجيل الطالب', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (studentId: string, newStatus: string) => {
    const { error } = await supabase.from('students').update({ status: newStatus }).eq('id', studentId);
    if (!error) {
      showToast('تم تحديث حالة الطالب بنجاح.', 'success');
      fetchStudents();
    } else {
      showToast('حدث خطأ أثناء التحديث.', 'error');
    }
  };

  const openEditModal = (student: any) => {
    setEditingStudent(student);
    setEditFullName(student.student_name || ''); 
    setEditAge(student.age || '');
    setEditSubjects(student.subjects || '');
    setEditTeacherId(student.teacher_id || '');
    setEditFamilyGroupLink(student.family_group_link || '');
    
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

    try {
      // 🛡️ تفعيل الحارس للفحص في نموذج التعديل أيضاً
      const validatedData = studentSchema.parse({
        fullName: editFullName,
        age: editAge,
        subjects: editSubjects,
        teacherId: editTeacherId,
        familyGroupLink: editFamilyGroupLink.trim()
      });

      const { error } = await supabase
        .from('students')
        .update({
          student_name: validatedData.fullName, 
          family_name: validatedData.fullName,
          age: validatedData.age || '',
          subjects: validatedData.subjects || '',
          teacher_id: validatedData.teacherId,
          family_group_link: validatedData.familyGroupLink || ''
        })
        .eq('id', editingStudent.id);

      if (error) throw error;

      showToast('تم تحديث بيانات الطالب بنجاح!', 'success');
      setEditingStudent(null);
      fetchStudents();

    } catch (error: any) {
      if (error instanceof z.ZodError) {
        showToast(error.errors[0].message, 'error');
      } else {
        showToast('حدث خطأ أثناء تحديث البيانات', 'error');
      }
    } finally {
      setEditLoading(false);
    }
  };

  const handleToggleDelete = async (studentId: string, currentDeletedState: boolean) => {
    const actionText = currentDeletedState ? 'استرجاع' : 'نقل للسلة';
    if (!confirm(`هل أنت متأكد من ${actionText}؟`)) return;

    const { error } = await supabase
      .from('students')
      .update({ is_deleted: !currentDeletedState })
      .eq('id', studentId);

    if (!error) {
      showToast(`تم ${actionText} بنجاح`, 'success');
      fetchStudents();
    } else {
      showToast(`حدث خطأ أثناء الإجراء`, 'error');
    }
  };

  // 👈 دالة الحذف النهائي الفردي (Hard Delete)
  const handleHardDeleteSingle = async (studentId: string) => {
    if (!confirm('⚠️ تحذير: سيتم مسح هذا الطالب نهائياً من قاعدة البيانات. هل أنت متأكد؟')) return;
    
    const { error } = await supabase.from('students').delete().eq('id', studentId);
    
    if (!error) {
      showToast('تم الحذف النهائي بنجاح 🧹', 'success');
      fetchStudents();
    } else {
      showToast('حدث خطأ أثناء الحذف النهائي.', 'error');
    }
  };

  // 👈 دالة إفراغ السلة بالكامل (Empty Trash)
  const handleEmptyTrash = async () => {
    if (!confirm('🚨 تحذير خطير: سيتم مسح جميع الطلاب في السلة نهائياً ولا يمكن استرجاعهم! هل تريد الاستمرار؟')) return;
    if (!confirm('تأكيد أخير: هل أنت متأكد 100% من تنظيف السلة بالكامل؟ 🧨')) return;
    
    setBulkLoading(true);
    const { error } = await supabase.from('students').delete().eq('is_deleted', true);
    
    if (!error) {
      showToast('تم تنظيف السلة بالكامل! 🧹', 'success');
      fetchStudents();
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

  return (
    <div className="space-y-6 pb-24">
      
      {/* نظام الإشعارات */}
      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

      {/* الشريط العائم للعمليات الجماعية */}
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

      {/* شريط العنوان وزر سلة المحذوفات */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-200">
            {showTrash ? '🗑️ سلة محذوفات الطلاب' : 'سجلات الطلاب وإدارة الاشتراكات'}
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            {showTrash ? 'الطلاب المحذوفين مؤقتاً (يمكن استرجاعهم)' : 'إدارة بيانات الطلاب، الحالات، والمعلمين'}
          </p>
        </div>
        <div className="flex gap-2">
          {/* 👈 زر إفراغ السلة (يظهر فقط داخل السلة) */}
          {showTrash && students.length > 0 && (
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
            <span>{showTrash ? '🎓 عرض الطلاب النشطين' : '🗑️ سلة المحذوفات'}</span>
          </button>
        </div>
      </div>
      
      {/* إضافة طالب يدوي */}
      {!showTrash && (
        <div className="bg-[#161a22] border border-[#232936] rounded-xl p-4 sm:p-6 shadow-lg">
          <h2 className="text-base sm:text-lg font-bold text-white mb-4 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#C5A059]"></span> تسجيل طالب جديد (إدخال يدوي)
          </h2>
          <form onSubmit={handleAddStudent} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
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
              <input
                type="text"
                value={teacherSearch}
                onChange={(e) => {
                  setTeacherSearch(e.target.value);
                  setTeacherId('');
                  setIsTeacherDropdownOpen(true);
                }}
                onFocus={() => setIsTeacherDropdownOpen(true)}
                placeholder="ابحث عن معلم..."
                className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]"
                required
              />
              {isTeacherDropdownOpen && filteredTeachersCombobox.length > 0 && (
                <ul className="absolute z-10 w-full mt-1 bg-[#1b212b] border border-[#232936] rounded-lg max-h-48 overflow-y-auto shadow-xl text-sm">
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
            <div className="col-span-1 md:col-span-4 mt-2">
              <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3 rounded-lg flex items-center justify-center gap-2 text-sm sm:text-base">
                <span>➕</span> تسجيل الطالب في النظام
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 👈 شريط الفلاتر والبحث المتقدم */}
      <div className="bg-[#161a22] border border-[#232936] rounded-xl p-4 sm:p-6 shadow-lg space-y-4">
        <div className="flex justify-between items-center border-b border-[#232936] pb-3">
          <h3 className="text-sm font-bold text-[#9BA5B5] flex items-center gap-2">
            <span className="text-lg">🎛️</span> أدوات الفلترة والبحث
          </h3>
          {(searchQuery || filterStatus !== 'all' || filterTeacher !== 'all') && (
            <button 
              onClick={() => { setSearchQuery(''); setFilterStatus('all'); setFilterTeacher('all'); }} 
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
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} disabled={showTrash} className="bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-[#C5A059] flex-1 sm:w-36 disabled:opacity-50">
              <option value="all">كل الحالات</option>
              <option value="active">🟢 نشط</option>
              <option value="paused">🟠 متوقف</option>
              <option value="stopped">🔴 منسحب</option>
            </select>
            <select value={filterTeacher} onChange={(e) => setFilterTeacher(e.target.value)} className="bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm outline-none focus:border-[#C5A059] flex-1 sm:w-48">
              <option value="all">👨‍🏫 كل المعلمين</option>
              {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* جدول الطلاب */}
      <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg overflow-hidden">
        <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center">
          <h3 className="font-bold text-xs sm:text-sm text-[#9BA5B5]">
            {showTrash ? 'الطلاب المحذوفين' : 'سجل الطلاب الكلي'} ({filteredStudents.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right min-w-[750px] text-xs sm:text-sm">
            <thead className="bg-[#0d1015] text-[#6B7A90]">
              <tr>
                <th className="p-4 w-12 text-center">
                  <input 
                    type="checkbox" 
                    onChange={handleSelectAll} 
                    checked={selectedStudents.length === paginatedStudents.length && paginatedStudents.length > 0}
                    className="w-4 h-4 rounded border-[#232936] bg-[#0d1015] accent-[#C5A059] cursor-pointer"
                  />
                </th>
                <th className="p-4">الطالب / الأسرة</th>
                <th className="p-4">المعلم</th>
                <th className="p-4 text-center">التواصل</th>
                <th className="p-4 text-center">الحالة</th>
                <th className="p-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232936]">
              {paginatedStudents.map((student) => (
                <tr key={student.id} className={`hover:bg-[#1b212b]/50 ${student.status === 'stopped' ? 'opacity-60 grayscale' : ''} ${selectedStudents.includes(student.id) ? 'bg-[#C5A059]/10' : ''}`}>
                  <td className="p-4 text-center">
                    <input 
                      type="checkbox" 
                      checked={selectedStudents.includes(student.id)}
                      onChange={() => handleSelectStudent(student.id)}
                      className="w-4 h-4 rounded border-[#232936] bg-[#0d1015] accent-[#C5A059] cursor-pointer"
                    />
                  </td>
                  <td className="p-4 cursor-pointer" onClick={() => handleSelectStudent(student.id)}>
                    <div className="font-bold text-white whitespace-nowrap">{student.student_name || 'بدون اسم'}</div>
                    <div className="text-[10px] sm:text-xs text-gray-400 mt-1 whitespace-nowrap">
                      {student.subjects || 'لم تحدد المادة'} {student.age ? `(العمر: ${student.age})` : ''}
                    </div>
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
                    <button onClick={() => openWhatsApp(student.family_group_link)} className="bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg transition-colors font-bold text-xs">
                      مراسلة 💬
                    </button>
                  </td>
                  <td className="p-4 text-center whitespace-nowrap">
                    <select 
                      value={student.status} 
                      onChange={(e) => handleUpdateStatus(student.id, e.target.value)}
                      disabled={showTrash}
                      className={`px-2 py-1.5 rounded-lg text-xs font-bold outline-none cursor-pointer border ${
                        student.status === 'active' ? 'bg-emerald-900/40 text-emerald-400 border-emerald-900/50' : 
                        student.status === 'paused' ? 'bg-orange-900/40 text-orange-400 border-orange-900/50' : 
                        'bg-red-900/40 text-red-400 border-red-900/50'
                      }`}
                    >
                      <option value="active">نشط 🟢</option>
                      <option value="paused">متوقف 🟠</option>
                      <option value="stopped">منسحب 🔴</option>
                    </select>
                  </td>
                  <td className="p-4 text-center whitespace-nowrap">
                    <div className="flex justify-center items-center gap-2">
                      {!showTrash ? (
                        <>
                          <button onClick={() => openEditModal(student)} title="تعديل بيانات الطالب" className="bg-[#C5A059]/20 hover:bg-[#C5A059] text-[#C5A059] hover:text-[#12151c] px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">✏️ تعديل</button>
                          <button onClick={() => handleToggleDelete(student.id, false)} title="نقل لسلة المحذوفات" className="bg-red-900/20 hover:bg-red-700 text-red-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">🗑️</button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => handleToggleDelete(student.id, true)} title="استرجاع الطالب" className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">♻️ استرجاع</button>
                          <button onClick={() => handleHardDeleteSingle(student.id)} title="حذف نهائي (لا يمكن الاسترجاع)" className="bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs">❌ حذف نهائي</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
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

      {/* نافذة التعديل المنبثقة (Edit Modal) */}
      {editingStudent && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-lg shadow-[0_0_30px_rgba(197,160,89,0.25)] max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-[#C5A059] mb-4 flex items-center gap-2">
              ✏️ تعديل بيانات الطالب
            </h2>
            <form onSubmit={handleUpdateStudent} className="space-y-4">
              <div>
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">اسم الطالب / الأسرة</label>
                <input 
                  type="text" 
                  value={editFullName} 
                  onChange={(e) => setEditFullName(e.target.value)} 
                  className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" 
                  required 
                />
              </div>
              <div className="flex gap-4">
                <div className="w-1/2">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">الأعمار</label>
                  <input 
                    type="text" 
                    value={editAge} 
                    onChange={(e) => setEditAge(e.target.value)} 
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" 
                  />
                </div>
                <div className="w-1/2">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">المواد</label>
                  <input 
                    type="text" 
                    value={editSubjects} 
                    onChange={(e) => setEditSubjects(e.target.value)} 
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" 
                  />
                </div>
              </div>
              
              <div className="relative" ref={editDropdownRef}>
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">تغيير المعلم</label>
                <input
                  type="text"
                  value={editTeacherSearch}
                  onChange={(e) => {
                    setTeacherSearch(e.target.value);
                    setEditTeacherId('');
                    setIsEditTeacherDropdownOpen(true);
                  }}
                  onFocus={() => setIsEditTeacherDropdownOpen(true)}
                  placeholder="ابحث عن معلم..."
                  className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]"
                  required
                />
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

              <div>
                <label className="block text-emerald-400 text-xs sm:text-sm font-bold mb-2">جروب WhatsApp</label>
                <input 
                  type="url" 
                  value={editFamilyGroupLink} 
                  onChange={(e) => setEditFamilyGroupLink(e.target.value)} 
                  className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-emerald-500" 
                  dir="ltr" 
                />
              </div>
              <div className="flex gap-3 pt-3">
                <button 
                  type="submit" 
                  disabled={editLoading} 
                  className="flex-1 bg-gradient-to-r from-[#C5A059] to-[#D4AF37] text-[#12151c] font-bold py-2.5 rounded-lg text-sm"
                >
                  {editLoading ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
                <button 
                  type="button" 
                  onClick={() => setEditingStudent(null)} 
                  className="flex-1 bg-gray-800 hover:bg-gray-700 text-white font-bold py-2.5 rounded-lg text-sm"
                >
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
