// المسار: app/dashboard/users/page.tsx
"use client";

import { useState, useEffect } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { createSystemUser, deleteSystemUser, toggleUserStatus } from './actions';

export default function UsersMasterRoom() {
  const [supabase] = useState(() =>
    createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  );

  const [profiles, setProfiles] = useState<any[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('supervisor');
  const [loading, setLoading] = useState(false);
  const [isMaster, setIsMaster] = useState<boolean | null>(null);

  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('supervisor');
  const [actionId, setActionId] = useState<string | null>(null);

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | null }>({ msg: '', type: null });

  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  useEffect(() => {
    verifyMasterSecurity();
  }, []);

  const verifyMasterSecurity = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      if (data && (data.role === 'master' || data.role === 'admin')) {
        setIsMaster(true);
        fetchProfiles();
      } else {
        setIsMaster(false);
      }
    } else {
      setIsMaster(false);
    }
  };

  const fetchProfiles = async () => {
    const { data } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
    if (data) setProfiles(data);
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || !fullName) return;
    setLoading(true);
    const result = await createSystemUser(email.trim(), password, fullName.trim(), role);
    if (result.success) {
      showToast('تم إنشاء الحساب بنجاح! 👑', 'success');
      setFullName('');
      setEmail('');
      setPassword('');
      fetchProfiles();
    } else {
      showToast('حدث خطأ: ' + result.error, 'error');
    }
    setLoading(false);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const { error } = await supabase.from('profiles').update({ full_name: editName, role: editRole }).eq('id', editingUser.id);
    if (error) {
      showToast('خطأ أثناء التعديل: ' + error.message, 'error');
    } else {
      showToast('تم تحديث البيانات بنجاح! ✅', 'success');
      setEditingUser(null);
      fetchProfiles();
    }
  };

  const handleToggleStatus = async (userId: string, currentStatus: boolean) => {
    setActionId(userId);
    const result = await toggleUserStatus(userId, currentStatus);
    if (result.success) {
      showToast(currentStatus ? 'تم تجميد الحساب ⏸️' : 'تم تفعيل الحساب 🟢', 'success');
      fetchProfiles();
    } else {
      showToast('خطأ: ' + result.error, 'error');
    }
    setActionId(null);
  };

  const handleDeleteUser = async (userId: string, name: string) => {
    if (!confirm(`تحذير أمني خطير 🚨: هل أنت متأكد من حذف المستخدم "${name}" نهائياً من النظام؟ لن يستطيع الدخول مجدداً.`)) return;

    setActionId(userId);
    const result = await deleteSystemUser(userId);
    if (result.success) {
      showToast('تم حذف الحساب نهائياً من النظام 🗑️', 'success');
      fetchProfiles();
    } else {
      showToast('حدث خطأ أثناء الحذف: ' + result.error, 'error');
    }
    setActionId(null);
  };

  // شاشة الحماية للمشرفين
  if (isMaster === false) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center text-center p-6">
        <div className="bg-red-900/20 border border-red-900/50 p-8 rounded-2xl max-w-md shadow-2xl">
          <h2 className="text-2xl font-bold text-red-400 mb-2">منطقة محظورة 🛑</h2>
          <p className="text-gray-400 text-sm mb-6">عذراً، هذه الغرفة مخصصة للرئيس التنفيذي (المدير العام) فقط.</p>
          <a href="/dashboard" className="bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-2.5 rounded-xl transition-colors inline-block">العودة إلى لوحة القيادة</a>
        </div>
      </div>
    );
  }

  if (isMaster === null) return <div className="text-center py-20 text-[#C5A059] font-bold text-xl animate-pulse">جاري التحقق الأمني... 🔐</div>;

  return (
    <div className="space-y-6 pb-12">
      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white border border-emerald-400' : 'bg-red-500 text-white border border-red-400'}`}>
          <span>{toast.type === 'success' ? '✅' : '⚠️'}</span> {toast.msg}
        </div>
      )}

      {/* عنوان الصفحة */}
      <div className="flex justify-between items-center">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-200">إدارة الحسابات والصلاحيات التنفيذية 👑</h1>
      </div>

      {/* فورم إنشاء حساب */}
      <div className="bg-[#161a22] border border-red-900/30 rounded-xl p-6 shadow-lg">
        <h2 className="text-lg font-bold text-red-400 mb-4 flex items-center gap-2">
          <span>➕</span> إنشاء حساب تنفيذي جديد
        </h2>
        <form onSubmit={handleAddUser} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
          <div>
            <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">اسم المستخدم</label>
            <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-red-500" required />
          </div>
          <div>
            <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">البريد الإلكتروني</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-red-500" required />
          </div>
          <div>
            <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">كلمة المرور</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm focus:outline-none focus:border-red-500" required />
          </div>
          <div>
            <label className="block text-[#9BA5B5] text-xs sm:text-sm font-bold mb-2">الصلاحية</label>
            <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm outline-none focus:border-red-500">
              <option value="supervisor">مشرف (Supervisor)</option>
              <option value="admin">مسؤول مالي / مدير (Admin)</option>
              <option value="teacher">معلم (Teacher)</option>
              <option value="master">مدير عام (Master)</option>
            </select>
          </div>
          <div>
            <button type="submit" disabled={loading} className="w-full bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white border border-red-600/50 font-bold px-4 py-2.5 rounded-lg text-sm transition-colors">
              {loading ? 'جاري الإنشاء...' : '+ إنشاء الحساب'}
            </button>
          </div>
        </form>
      </div>

      {/* مودال التعديل */}
      {editingUser && (
        <div className="bg-[#1b212b] border border-[#C5A059]/50 rounded-xl p-6 shadow-xl animate-in fade-in">
          <h3 className="text-md font-bold text-[#C5A059] mb-4">تعديل بيانات المستخدم: {editingUser.full_name}</h3>
          <form onSubmit={handleUpdateUser} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-gray-300 text-xs sm:text-sm mb-2">الاسم الجديد</label>
              <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm" required />
            </div>
            <div>
              <label className="block text-gray-300 text-xs sm:text-sm mb-2">الصلاحية الجديدة</label>
              <select value={editRole} onChange={(e) => setEditRole(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm">
                <option value="supervisor">مشرف (Supervisor)</option>
                <option value="admin">مسؤول مالي / مدير (Admin)</option>
                <option value="teacher">معلم (Teacher)</option>
                <option value="master">مدير عام (Master)</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-lg text-sm flex-1">حفظ</button>
              <button type="button" onClick={() => setEditingUser(null)} className="bg-gray-700 hover:bg-gray-600 text-white font-bold px-4 py-2.5 rounded-lg text-sm">إلغاء</button>
            </div>
          </form>
        </div>
      )}

      {/* جدول المستخدمين */}
      <div className="bg-[#161a22] border border-[#232936] rounded-xl shadow-lg overflow-hidden">
        <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center">
          <h3 className="font-bold text-xs sm:text-sm text-[#9BA5B5]">سجل المستخدمين في النظام ({profiles.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right min-w-[700px] text-xs sm:text-sm">
            <thead className="bg-[#0d1015] text-[#6B7A90]">
              <tr>
                <th className="p-4">الاسم</th>
                <th className="p-4 text-center">الصلاحية</th>
                <th className="p-4 text-center">الحالة</th>
                <th className="p-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232936]">
              {profiles.map((p) => (
                <tr key={p.id} className="hover:bg-[#1b212b]/50">
                  <td className="p-4 font-bold text-white flex items-center gap-2">
                    <span className="text-base">👤</span> {p.full_name}
                  </td>
                  <td className="p-4 text-center">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                      p.role === 'master' ? 'bg-red-900/30 text-red-400 border-red-900/50' :
                      p.role === 'admin' ? 'bg-purple-900/30 text-purple-400 border-purple-900/50' :
                      p.role === 'teacher' ? 'bg-blue-900/30 text-blue-400 border-blue-900/50' :
                      'bg-orange-900/30 text-orange-400 border-orange-900/50'
                    }`}>
                      {p.role === 'master' ? 'مدير عام 👑' : p.role === 'admin' ? 'مسؤول مالي 💼' : p.role === 'teacher' ? 'معلم 👨‍🏫' : 'مشرف 👔'}
                    </span>
                  </td>
                  <td className="p-4 text-center">
                    <button
                      onClick={() => handleToggleStatus(p.id, p.is_active !== false)}
                      disabled={actionId === p.id}
                      className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                        p.is_active !== false
                          ? 'bg-emerald-900/40 text-emerald-400 border-emerald-900/50 hover:bg-emerald-800/40'
                          : 'bg-gray-800 text-gray-400 border-gray-700 hover:bg-gray-700'
                      }`}
                    >
                      {p.is_active !== false ? 'نشط 🟢' : 'معطل ⏸️'}
                    </button>
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex justify-center items-center gap-2">
                      <button
                        onClick={() => { setEditingUser(p); setEditName(p.full_name); setEditRole(p.role); }}
                        className="bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/40 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                      >
                        تعديل ✏️
                      </button>
                      <button
                        disabled={actionId === p.id}
                        onClick={() => handleDeleteUser(p.id, p.full_name)}
                        className="bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white border border-red-600/40 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                      >
                        {actionId === p.id ? '...' : 'حذف 🗑️'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
