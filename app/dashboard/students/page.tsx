// المسار: app/dashboard/students/page.tsx
"use client";

import { useState, useEffect, useMemo, useRef } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Students() {
  const [students, setStudents] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<string>('مجهول');
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [showTrash, setShowTrash] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // 👈 حالات العمليات الجماعية (Bulk Actions)
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  // حالات فورم إضافة طالب يدوي
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [subjects, setSubjects] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [familyGroupLink, setFamilyGroupLink] = useState('');
  const [loading, setLoading] = useState(false);
  
  // حالات Combobox للبحث عن معلم في الفورم الرئيسي
  const [teacherSearch, setTeacherSearch] = useState('');
  const [isTeacherDropdownOpen, setIsTeacherDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // حالات التعديل (Modal)
  const [editingStudent, setEditingStudent] = useState<any | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editAge, setEditAge] = useState('');
  const [editSubjects, setEditSubjects] = useState('');
  const [editTeacherId, setEditTeacherId] = useState('');
  const [editFamilyGroupLink, setEditFamilyGroupLink] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  // حالات Combobox للبحث عن معلم في فورم التعديل
  const [editTeacherSearch, setEditTeacherSearch] = useState('');
  const [isEditTeacherDropdownOpen, setIsEditTeacherDropdownOpen] = useState(false);
  const editDropdownRef = useRef<HTMLDivElement>(null);

  // حالة الإشعارات
  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | null}>({msg: '', type: null});

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  // إغلاق القوائم المنسدلة الذكية عند النقر خارجها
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

  // مسح التحديد الجماعي عند البحث أو تغيير سلة المحذوفات لمنع الأخطاء
  useEffect(() => {
    setSelectedStudents([]);
  }, [showTrash, searchQuery]);

  // مزامنة اسم المعلم المختار في الـ Combobox الرئيسي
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

  const filteredStudents = useMemo(() => {
    if (!searchQuery) return students;
    return students.filter(s => s.full_name?.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [students, searchQuery]);

  const filteredTeachersCombobox = useMemo(() => {
    if (!teacherSearch) return teachers;
    return teachers.filter(t => t.full_name.toLowerCase().includes(teacherSearch.toLowerCase()));
  }, [teachers, teacherSearch]);

  const filteredEditTeachersCombobox = useMemo(() => {
    if (!editTeacherSearch) return teachers;
    return teachers.filter(t => t.full_name.toLowerCase().includes(editTeacherSearch.toLowerCase()));
  }, [teachers, editTeacherSearch]);

  // ==========================================
  // دوال العمليات الجماعية (Bulk Operations)
  // ==========================================
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedStudents(filteredStudents.map(s => s.id));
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
  // ==========================================

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !teacherId) return showToast('يرجى إدخال اسم الطالب واختيار المعلم', 'error');
    setLoading(true);

    const { data, error } = await supabase.from('students').insert([{
      supervisor_id: currentUserId,
      full_name: fullName,
      age: age || '', // تمرير قيمة فارغة بدلاً من undefined
      subjects: subjects || '',
      teacher_id: teacherId,
      family_group_link: familyGroupLink || '',
      status: 'active',
      is_deleted: false
    }]);

    // 🚨 جهاز كشف الأخطاء يعمل هنا
    if (error) {
      console.error("Supabase Error:", error);
      alert(`🚨 رسالة الخطأ من السيرفر:\n\nالرسالة: ${error.message}\nالتفاصيل: ${error.details || 'لا توجد'}\nالكود: ${error.code}`);
      showToast('حدث خطأ أثناء تسجيل الطالب', 'error');
    } else {
      showToast('تم تسجيل الطالب بنجاح! 🎉', 'success');
      setFullName(''); setAge(''); setSubjects(''); setTeacherId(''); setTeacherSearch(''); setFamilyGroupLink('');
      fetchStudents();
    }
    setLoading(false);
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
    setEditFullName(student.full_name || '');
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
    if (!editFullName || !editTeacherId || !editingStudent) return;
    setEditLoading(true);

    const { error } = await supabase
      .from('students')
      .update({
        full_name: editFullName,
        age: editAge || '',
        subjects: editSubjects || '',
        teacher_id: editTeacherId,
        family_group_link: editFamilyGroupLink || ''
      })
      .eq('id', editingStudent.id);

    if (!error) {
      showToast('تم تحديث بيانات الطالب بنجاح!', 'success');
      setEditingStudent(null);
      fetchStudents();
    } else {
      showToast('حدث خطأ أثناء تحديث البيانات', 'error');
    }
    setEditLoading(false);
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
        <button
          onClick={() => setShowTrash(!showTrash)}
          className={`px-4 py-2.5 rounded-lg font-bold text-sm transition-all flex items-center gap-2 ${
            showTrash 
              ? 'bg-blue-600/20 text-blue-400 border border-blue-600/50 hover:bg-blue-600 hover:text-white' 
              : 'bg-red-900/20 text-red-400 border border-red-900/50 hover:bg-red-900/40'
          }`}
        >
          <span>{showTrash ? '🎓 عرض الطلاب النشطين' : '🗑️ سلة المحذوفات'}</span>
        </button>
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

      {/* شريط البحث الذكي */}
      <div className="bg-[#161a22] border border-[#232936] rounded-xl p-4 shadow-lg flex items-center gap-3">
        <span className="text-xl">🔍</span>
        <input 
          type="text" 
          value={searchQuery} 
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ابحث عن طالب بالاسم..." 
          className="w-full bg-transparent border-none text-white focus:outline-none text-sm placeholder-gray-500"
        />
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
                    checked={selectedStudents.length === filteredStudents.length && filteredStudents.length > 0}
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
              {filteredStudents.map((student) => (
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
                    <div className="font-bold text-white whitespace-nowrap">{student.full_name}</div>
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
                        <button onClick={() => handleToggleDelete(student.id, true)} className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white px-3 py-1.5 rounded-lg font-bold transition-colors text-xs">♻️ استرجاع الطالب</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredStudents.length === 0 && (
            <div className="p-8 text-center text-gray-500 font-bold text-sm">
              {searchQuery ? 'لا توجد نتائج مطابقة للبحث.' : (showTrash ? 'سلة المحذوفات فارغة.' : 'لا يوجد طلاب مسجلون.')}
            </div>
          )}
        </div>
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
                    setEditTeacherSearch(e.target.value);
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
