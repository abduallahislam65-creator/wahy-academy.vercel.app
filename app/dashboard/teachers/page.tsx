// المسار: app/dashboard/teachers/page.tsx
"use client";

import { useState, useEffect, useMemo } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Teachers() {
  const [teachers, setTeachers] = useState<any[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [showTrash, setShowTrash] = useState(false);
  const [searchQuery, setSearchQuery] = useState(''); // 👈 حالة البحث الذكي
  
  // حالات الفورم (إضافة معلم)
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState('male'); // 👈 حالة الجنس
  const [subjects, setSubjects] = useState(''); 
  const [zoomLink, setZoomLink] = useState('');
  const [whatsappLink, setWhatsappLink] = useState('');
  const [loading, setLoading] = useState(false);
  
  // حالات التعديل (Modal)
  const [editingTeacher, setEditingTeacher] = useState<any | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editGender, setEditGender] = useState('male'); // 👈 حالة الجنس في التعديل
  const [editSubjects, setEditSubjects] = useState('');
  const [editZoomLink, setEditZoomLink] = useState('');
  const [editWhatsappLink, setEditWhatsappLink] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  // حالة الإشعارات
  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | null}>({msg: '', type: null});

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  useEffect(() => {
    fetchInitialData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTrash]);

  const fetchInitialData = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setCurrentUserId(user.id);
    }
    fetchTeachers();
  };

  const fetchTeachers = async () => {
    const { data } = await supabase
      .from('teachers')
      .select('*')
      .eq('is_deleted', showTrash)
      .order('created_at', { ascending: false });
    if (data) setTeachers(data);
  };

  // 👈 فلترة المعلمين للبحث الفوري
  const filteredTeachers = useMemo(() => {
    if (!searchQuery) return teachers;
    return teachers.filter(t => t.full_name?.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [teachers, searchQuery]);

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName) return showToast('يرجى إدخال اسم المعلم', 'error');
    setLoading(true);

    const subjectsArray = subjects.split(',').map(s => s.trim()).filter(s => s !== '');

    const { error } = await supabase.from('teachers').insert([{
      supervisor_id: currentUserId,
      full_name: fullName,
      gender: gender, // 👈 حفظ الجنس
      subjects: subjectsArray,
      zoom_link: zoomLink,
      whatsapp_group_link: whatsappLink,
      is_active: true,
      is_deleted: false
    }]);

    if (!error) {
      showToast('تمت إضافة المعلم بنجاح!', 'success');
      setFullName(''); setGender('male'); setSubjects(''); setZoomLink(''); setWhatsappLink('');
      fetchTeachers();
    } else {
      showToast('حدث خطأ أثناء الإضافة', 'error');
    }
    setLoading(false);
  };

  // فتح نافذة التعديل
  const openEditModal = (teacher: any) => {
    setEditingTeacher(teacher);
    setEditFullName(teacher.full_name || '');
    setEditGender(teacher.gender || 'male'); // 👈 جلب الجنس للتعديل
    setEditSubjects(teacher.subjects ? teacher.subjects.join(', ') : '');
    setEditZoomLink(teacher.zoom_link || '');
    setEditWhatsappLink(teacher.whatsapp_group_link || '');
  };

  // حفظ التعديلات
  const handleUpdateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editFullName || !editingTeacher) return;
    setEditLoading(true);

    const subjectsArray = editSubjects.split(',').map(s => s.trim()).filter(s => s !== '');

    const { error } = await supabase
      .from('teachers')
      .update({
        full_name: editFullName,
        gender: editGender, // 👈 تحديث الجنس
        subjects: subjectsArray,
        zoom_link: editZoomLink,
        whatsapp_group_link: editWhatsappLink
      })
      .eq('id', editingTeacher.id);

    if (!error) {
      showToast('تم تحديث بيانات المعلم بنجاح!', 'success');
      setEditingTeacher(null);
      fetchTeachers();
    } else {
      showToast('حدث خطأ أثناء تحديث البيانات', 'error');
    }
    setEditLoading(false);
  };

  // الحذف المؤقت (نقل لسلة المحذوفات) أو الاسترجاع
  const handleToggleDelete = async (teacherId: string, currentDeletedState: boolean) => {
    const actionText = currentDeletedState ? 'استرجاع' : 'حذف';
    if (!confirm(`هل أنت متأكد من ${actionText} هذا المعلم؟`)) return;

    const { error } = await supabase
      .from('teachers')
      .update({ is_deleted: !currentDeletedState })
      .eq('id', teacherId);

    if (!error) {
      showToast(`تم ${actionText} المعلم بنجاح`, 'success');
      fetchTeachers();
    } else {
      showToast(`حدث خطأ أثناء ${actionText} المعلم`, 'error');
    }
  };

  const handleToggleActive = async (teacherId: string, currentStatus: boolean) => {
    const { error } = await supabase.from('teachers').update({ is_active: !currentStatus }).eq('id', teacherId);
    if (!error) {
      showToast(`تم ${!currentStatus ? 'تفعيل' : 'تجميد'} المعلم بنجاح.`, 'success');
      fetchTeachers();
    } else {
      showToast('حدث خطأ أثناء تحديث الحالة.', 'error');
    }
  };

  const openLink = (link: string) => {
    if (link && link.includes('http')) {
      window.open(link, '_blank');
    } else {
      showToast('لا يوجد رابط صالح مسجل.', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-16">
      
      {/* نظام الإشعارات */}
      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

      {/* شريط العنوان وزر سلة المحذوفات */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-200">
            {showTrash ? '🗑️ سلة محذوفات المعلمين' : 'سجل المعلمين وإدارة الروابط'}
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            {showTrash ? 'يمكنك استعادة أي معلم تم حذفه مسبقاً' : 'إدارة بيانات المعلمين، الروابط الدائمة، والحالة'}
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
          <span>{showTrash ? '📋 عرض المعلمين النشطين' : '🗑️ سلة المحذوفات'}</span>
        </button>
      </div>
      
      {/* فورم إضافة معلم (يظهر فقط في العرض العادي) */}
      {!showTrash && (
        <div className="bg-[#161a22] border border-[#232936] rounded-xl p-4 sm:p-6 shadow-lg">
          <h2 className="text-base sm:text-lg font-bold text-white mb-4 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#C5A059]"></span> إضافة معلم جديد
          </h2>
          <form onSubmit={handleAddTeacher} className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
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
            <div className="col-span-1 md:col-span-2">
              <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">المواد التي يدرسها (افصل بينها بفاصلة)</label>
              <input type="text" value={subjects} onChange={(e) => setSubjects(e.target.value)} placeholder="مثال: قرآن, لغة عربية, إسلاميات" className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" />
            </div>
            <div>
              <label className="block text-blue-400 text-xs sm:text-sm font-bold mb-2">الرابط الدائم (Zoom)</label>
              <input type="url" value={zoomLink} onChange={(e) => setZoomLink(e.target.value)} placeholder="https://zoom.us/j/..." className="w-full bg-[#0d1015] border border-blue-900/50 text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-blue-500" dir="ltr" />
            </div>
            <div>
              <label className="block text-emerald-400 text-xs sm:text-sm font-bold mb-2">جروب المعلم (WhatsApp)</label>
              <input type="url" value={whatsappLink} onChange={(e) => setWhatsappLink(e.target.value)} placeholder="https://chat.whatsapp.com/..." className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-3 rounded-lg text-sm focus:outline-none focus:border-emerald-500" dir="ltr" />
            </div>
            <div className="col-span-1 md:col-span-2 mt-2">
              <button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#D4AF37] hover:to-[#C5A059] text-[#12151c] font-bold px-4 py-3.5 rounded-lg flex items-center justify-center gap-2 text-sm sm:text-base">
                <span>➕</span> تسجيل المعلم في النظام
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 👈 شريط البحث الذكي */}
      <div className="bg-[#161a22] border border-[#232936] rounded-xl p-4 shadow-lg flex items-center gap-3">
        <span className="text-xl">🔍</span>
        <input 
          type="text" 
          value={searchQuery} 
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ابحث عن معلم بالاسم..." 
          className="w-full bg-transparent border-none text-white focus:outline-none text-sm placeholder-gray-500"
        />
      </div>

      {/* جدول المعلمين */}
      <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg overflow-hidden">
        <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center">
          <h3 className="font-bold text-xs sm:text-sm text-[#9BA5B5]">
            {showTrash ? 'المعلمون في سلة المحذوفات' : 'قائمة المعلمين المسجلين'} ({filteredTeachers.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right min-w-[650px] text-xs sm:text-sm">
            <thead className="bg-[#0d1015] text-[#6B7A90]">
              <tr>
                <th className="p-4">الاسم</th>
                <th className="p-4">المواد</th>
                <th className="p-4 text-center">الروابط</th>
                <th className="p-4 text-center">الحالة</th>
                <th className="p-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232936]">
              {/* 👈 استخدام المصفوفة المفلترة للبحث */}
              {filteredTeachers.map((teacher) => (
                <tr key={teacher.id} className={`hover:bg-[#1b212b]/50 ${!teacher.is_active ? 'opacity-60' : ''}`}>
                  <td className="p-4 font-bold text-white whitespace-nowrap flex items-center gap-2">
                    {/* 👈 وسام أستاذ / أستاذة */}
                    <span className={`text-[10px] px-2 py-0.5 rounded-full ${teacher.gender === 'female' ? 'bg-pink-900/30 text-pink-400 border border-pink-900/50' : 'bg-blue-900/30 text-blue-400 border border-blue-900/50'}`}>
                      {teacher.gender === 'female' ? 'أستاذة' : 'أستاذ'}
                    </span>
                    {teacher.full_name}
                  </td>
                  <td className="p-4 text-gray-400">
                    {teacher.subjects && teacher.subjects.length > 0 ? teacher.subjects.join(' • ') : 'لم يتم التحديد'}
                  </td>
                  <td className="p-4 text-center whitespace-nowrap">
                    <div className="flex justify-center gap-2">
                      <button onClick={() => openLink(teacher.zoom_link)} title="فتح Zoom" className="bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white px-2.5 py-1.5 rounded transition-colors font-bold text-xs">
                        Zoom 📹
                      </button>
                      <button onClick={() => openLink(teacher.whatsapp_group_link)} title="فتح الواتساب" className="bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white px-2.5 py-1.5 rounded transition-colors font-bold text-xs">
                        WhatsApp 💬
                      </button>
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
                          <button 
                            onClick={() => openEditModal(teacher)} 
                            title="تعديل بيانات المعلم"
                            className="bg-[#C5A059]/20 hover:bg-[#C5A059] text-[#C5A059] hover:text-[#12151c] px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs"
                          >
                            ✏️ تعديل
                          </button>
                          <button 
                            onClick={() => handleToggleActive(teacher.id, teacher.is_active)} 
                            className={`px-2.5 py-1.5 rounded-lg font-bold text-xs transition-colors ${teacher.is_active ? 'bg-orange-600/20 text-orange-400 hover:bg-orange-600 hover:text-white' : 'bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white'}`}
                          >
                            {teacher.is_active ? 'تجميد' : 'تفعيل'}
                          </button>
                          <button 
                            onClick={() => handleToggleDelete(teacher.id, false)} 
                            title="نقل لسلة المحذوفات"
                            className="bg-red-900/20 hover:bg-red-700 text-red-400 hover:text-white px-2.5 py-1.5 rounded-lg font-bold transition-colors text-xs"
                          >
                            🗑️
                          </button>
                        </>
                      ) : (
                        <button 
                          onClick={() => handleToggleDelete(teacher.id, true)} 
                          className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white px-3 py-1.5 rounded-lg font-bold transition-colors text-xs"
                        >
                          ♻️ استرجاع المعلم
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredTeachers.length === 0 && (
            <div className="p-8 text-center text-gray-500 font-bold text-sm">
              {searchQuery ? 'لا توجد نتائج مطابقة للبحث.' : (showTrash ? 'سلة المحذوفات فارغة.' : 'لا يوجد معلمون مسجلون بعد.')}
            </div>
          )}
        </div>
      </div>

      {/* نافذة التعديل المنبثقة (Edit Modal) */}
      {editingTeacher && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-[#C5A059] rounded-2xl p-6 w-full max-w-lg shadow-[0_0_30px_rgba(197,160,89,0.25)] max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-[#C5A059] mb-4 flex items-center gap-2">
              ✏️ تعديل بيانات المعلم
            </h2>
            <form onSubmit={handleUpdateTeacher} className="space-y-4">
              <div className="flex gap-4">
                <div className="w-2/3">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">اسم المعلم</label>
                  <input 
                    type="text" 
                    value={editFullName} 
                    onChange={(e) => setEditFullName(e.target.value)} 
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" 
                    required 
                  />
                </div>
                <div className="w-1/3">
                  <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">النوع</label>
                  <select 
                    value={editGender} 
                    onChange={(e) => setEditGender(e.target.value)} 
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm appearance-none focus:outline-none focus:border-[#C5A059]"
                  >
                    <option value="male">أستاذ</option>
                    <option value="female">أستاذة</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">المواد (مفصولة بفاصلة)</label>
                <input 
                  type="text" 
                  value={editSubjects} 
                  onChange={(e) => setEditSubjects(e.target.value)} 
                  className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#C5A059]" 
                />
              </div>
              <div>
                <label className="block text-blue-400 text-xs sm:text-sm font-bold mb-2">رابط Zoom</label>
                <input 
                  type="url" 
                  value={editZoomLink} 
                  onChange={(e) => setEditZoomLink(e.target.value)} 
                  className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-blue-500" 
                  dir="ltr" 
                />
              </div>
              <div>
                <label className="block text-emerald-400 text-xs sm:text-sm font-bold mb-2">جروب WhatsApp</label>
                <input 
                  type="url" 
                  value={editWhatsappLink} 
                  onChange={(e) => setEditWhatsappLink(e.target.value)} 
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
                  onClick={() => setEditingTeacher(null)} 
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
