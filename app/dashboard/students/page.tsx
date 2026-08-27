// المسار: app/dashboard/students/page.tsx
"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Students() {
  const [students, setStudents] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<string>('مجهول');
  const [currentUserId, setCurrentUserId] = useState<string>(''); // 👈 السطر الجديد لحفظ ID المشرف

  // حالات فورم إضافة طالب يدوي
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [subjects, setSubjects] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [familyGroupLink, setFamilyGroupLink] = useState('');
  const [loading, setLoading] = useState(false);
  
  // حالة الإشعارات
  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | null}>({msg: '', type: null});

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setCurrentUserId(user.id); // 👈 التقاط بصمة المشرف
      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).single();
      if (profile) setCurrentUser(profile.full_name || 'موظف');
    }
    
    // جلب المعلمين النشطين فقط للقائمة المنسدلة
    const { data: tData } = await supabase.from('teachers').select('id, full_name').eq('is_active', true);
    if (tData) setTeachers(tData);

    fetchStudents();
  };

  const fetchStudents = async () => {
    const { data } = await supabase.from('students').select('*, teachers(full_name)').order('created_at', { ascending: false });
    if (data) setStudents(data);
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !teacherId) return showToast('يرجى إدخال اسم الطالب واختيار المعلم', 'error');
    setLoading(true);

    const { error } = await supabase.from('students').insert([{
      supervisor_id: currentUserId, // 👈 السر هنا! زرع بصمة المشرف ليعمل نظام العزل الأمني
      full_name: fullName,
      age: age,
      subjects: subjects,
      teacher_id: teacherId,
      family_group_link: familyGroupLink,
      status: 'active'
    }]);

    if (!error) {
      showToast('تم تسجيل الطالب بنجاح! 🎉', 'success');
      setFullName(''); setAge(''); setSubjects(''); setTeacherId(''); setFamilyGroupLink('');
      fetchStudents();
    } else {
      showToast('حدث خطأ أثناء تسجيل الطالب', 'error');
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

  const openWhatsApp = (link: string) => {
    if (link && link.includes('http')) {
      window.open(link, '_blank');
    } else {
      showToast('رابط الجروب غير صالح أو غير مسجل.', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-12">
      
      {/* نظام الإشعارات (Toasts) */}
      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

      {/* عنوان الصفحة */}
      <div className="flex justify-between items-center">
        <h1 className="text-xl font-bold text-gray-200">سجلات الطلاب وإدارة الاشتراكات</h1>
      </div>
      
      {/* إضافة طالب يدوي */}
      <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg">
        <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#C5A059]"></span> تسجيل طالب جديد (إدخال يدوي)
        </h2>
        <form onSubmit={handleAddStudent} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="col-span-1 md:col-span-2">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">اسم الطالب / الأسرة</label>
            <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="مثال: عائلة محمد" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" required />
          </div>
          <div className="col-span-1">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">الأعمار</label>
            <input type="text" value={age} onChange={(e) => setAge(e.target.value)} placeholder="مثال: 9, 12" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" />
          </div>
          <div className="col-span-1">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">المسار / المواد</label>
            <input type="text" value={subjects} onChange={(e) => setSubjects(e.target.value)} placeholder="مثال: قرآن" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg focus:outline-none focus:border-[#C5A059]" />
          </div>
          <div className="col-span-1 md:col-span-2">
            <label className="block text-[#9BA5B5] text-sm font-bold mb-2">تعيين المعلم</label>
            <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg appearance-none focus:border-[#C5A059]" required>
              <option value="" disabled>اختر المعلم...</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </div>
          <div className="col-span-1 md:col-span-2">
            <label className="block text-emerald-400 text-sm font-bold mb-2">رابط جروب الأسرة (WhatsApp)</label>
            <input type="url" value={familyGroupLink} onChange={(e) => setFamilyGroupLink(e.target.value)} placeholder="https://chat.whatsapp.com/..." className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-3 rounded-lg focus:outline-none focus:border-emerald-500" dir="ltr" />
          </div>
          <div className="col-span-1 md:col-span-4 mt-2">
            <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3 rounded-lg flex items-center justify-center gap-2">
              <span>➕</span> تسجيل الطالب في النظام
            </button>
          </div>
        </form>
      </div>

      {/* جدول الطلاب */}
      <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg overflow-hidden">
        <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center">
          <h3 className="font-bold text-[#9BA5B5]">سجل الطلاب الكلي</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right min-w-max text-sm">
            <thead className="bg-[#0d1015] text-[#6B7A90]">
              <tr>
                <th className="p-4">الطالب / الأسرة</th>
                <th className="p-4">المعلم</th>
                <th className="p-4 text-center">التواصل السريع</th>
                <th className="p-4 text-center">تحديث الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232936]">
              {students.map((student) => (
                <tr key={student.id} className={`hover:bg-[#1b212b]/50 ${student.status === 'stopped' ? 'opacity-50 grayscale' : ''}`}>
                  <td className="p-4">
                    <div className="font-bold text-white">{student.full_name}</div>
                    <div className="text-xs text-gray-400 mt-1">
                      {student.subjects || 'لم تحدد المادة'} {student.age ? `(العمر: ${student.age})` : ''}
                    </div>
                  </td>
                  <td className="p-4 text-[#C5A059] font-semibold">{student.teachers?.full_name || 'غير محدد'}</td>
                  <td className="p-4 text-center">
                    <button onClick={() => openWhatsApp(student.family_group_link)} className="bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg transition-colors text-xs font-bold shadow-sm">
                      مراسلة الأسرة 💬
                    </button>
                  </td>
                  <td className="p-4 text-center">
                    <select 
                      value={student.status} 
                      onChange={(e) => handleUpdateStatus(student.id, e.target.value)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold outline-none cursor-pointer border ${
                        student.status === 'active' ? 'bg-emerald-900/40 text-emerald-400 border-emerald-900' : 
                        student.status === 'paused' ? 'bg-orange-900/40 text-orange-400 border-orange-900' : 
                        'bg-red-900/40 text-red-400 border-red-900'
                      }`}
                    >
                      <option value="active">نشط 🟢</option>
                      <option value="paused">متوقف مؤقتاً 🟠</option>
                      <option value="stopped">منسحب 🔴</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {students.length === 0 && (
            <div className="p-8 text-center text-gray-500 font-bold">
              لا يوجد طلاب مسجلون بعد. (قم بإنهاء الترايلات بنجاح ليظهروا هنا)
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
