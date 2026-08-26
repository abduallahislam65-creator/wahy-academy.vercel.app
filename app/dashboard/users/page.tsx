"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { createSystemUser } from './actions';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function UsersMasterRoom() {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('supervisor');
  const [loading, setLoading] = useState(false);
  const [isMaster, setIsMaster] = useState<boolean | null>(null);

  useEffect(() => {
    verifyMasterSecurity();
  }, []);

  // فحص أمني صاروخي: التحقق الحقيقي من دور المستخدم في قاعدة البيانات
  const verifyMasterSecurity = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      
      if (data && data.role === 'master') {
        setIsMaster(true);
        fetchProfiles();
      } else {
        // إذا لم يكن ماستر، يتم طرده فوراً منعاً للوصول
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
    const result = await createSystemUser(email, password, fullName, role);

    if (result.success) {
      alert('تم إضافة الحساب للنظام بنجاح! 👑');
      setFullName(''); setEmail(''); setPassword('');
      fetchProfiles();
    } else {
      alert('حدث خطأ: ' + result.error);
    }
    setLoading(false);
  };

  // حراسة أمنية مشددة: شاشة الطرد الفوري لمن يحاول الدخول برابط مخفي
  if (isMaster === false) {
    return (
      <div className="min-h-screen bg-[#12151c] flex flex-col items-center justify-center text-center p-6 font-cairo">
        <div className="bg-red-900/20 border border-red-900/50 p-8 rounded-2xl max-w-md shadow-2xl">
          <h2 className="text-2xl font-bold text-red-400 mb-2">منطقة محظورة 🛑</h2>
          <p className="text-gray-400 text-sm mb-6">عذراً، هذه الغرفة مخصصة للرئيس التنفيذي (المدير العام) فقط. تم تسجيل محاولة الدخول.</p>
          <a href="/dashboard" className="bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-2.5 rounded-xl transition-colors inline-block">
            العودة إلى لوحة القيادة الآمنة
          </a>
        </div>
      </div>
    );
  }

  if (isMaster === null) {
    return <div className="min-h-screen bg-[#12151c] flex items-center justify-center text-[#C5A059] font-bold font-cairo text-xl">جاري التحقق من التصريحات الأمنية... 🔐</div>;
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo { font-family: 'Cairo', sans-serif; }
        .bg-royal-wall {
          background-color: #12151c;
          background-image: repeating-linear-gradient(to right, transparent, transparent 80px, rgba(255, 255, 255, 0.015) 80px, rgba(255, 255, 255, 0.015) 81px), radial-gradient(circle at center top, #1a1f29 0%, #0a0c10 100%);
        }
      `}} />
      
      <div className="min-h-screen bg-royal-wall font-cairo text-white flex" dir="rtl">
        
        {/* القائمة الجانبية الآمنة للمدير */}
        <aside className="w-64 bg-[#161a22]/95 border-l border-[#232936] backdrop-blur-sm hidden md:flex flex-col">
          <div className="p-6 border-b border-[#232936] flex items-center gap-3">
            <img src="/Logo.png" alt="Wahy Academy" className="w-10 h-10 drop-shadow-[0_2px_5px_rgba(0,0,0,0.5)]" />
            <h2 className="text-xl font-bold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text">أكاديمية وحي</h2>
          </div>
          <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
            <a href="/dashboard" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              الرئيسية
            </a>
            <a href="/dashboard/students" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              إدارة الطلاب
            </a>
            <a href="/dashboard/teachers" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              إدارة المعلمين
            </a>
            <a href="/dashboard/trials" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              الحصص التجريبية
            </a>
            <a href="/dashboard/schedule" className="flex items-center gap-3 text-[#9BA5B5] hover:bg-[#1b212b] hover:text-white px-4 py-3 rounded-lg transition-colors font-semibold">
              الجدول والمراسلة
            </a>
            <a href="/dashboard/users" className="flex items-center gap-3 bg-red-900/20 text-red-400 px-4 py-3 rounded-lg border border-red-900/50 font-semibold transition-colors shadow-inner mt-6">
              👑 إدارة الصلاحيات (ماستر)
            </a>
          </nav>
        </aside>

        {/* المحتوى الرئيسي */}
        <main className="flex-1 flex flex-col z-10 relative h-screen overflow-hidden">
          <header className="bg-[#161a22]/80 backdrop-blur-md border-b border-[#232936] p-4 flex justify-between items-center shadow-md">
            <h1 className="text-xl font-bold text-gray-200">إدارة الحسابات والصلاحيات التنفيذية</h1>
          </header>

          <div className="p-6 md:p-8 space-y-6 overflow-y-auto h-full pb-20">
            
            {/* إضافة حساب جديد */}
            <div className="bg-[#161a22]/90 border border-red-900/30 rounded-xl p-6 shadow-[0_0_15px_rgba(220,38,38,0.1)]">
              <h2 className="text-lg font-bold text-red-400 mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500"></span>
                إنشاء حساب تنفيذي جديد
              </h2>
              
              <form onSubmit={handleAddUser} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">اسم المستخدم</label>
                  <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2 rounded-lg focus:outline-none focus:border-red-500" required />
                </div>
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">البريد الإلكتروني</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2 rounded-lg focus:outline-none focus:border-red-500" required />
                </div>
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">كلمة المرور</label>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2 rounded-lg focus:outline-none focus:border-red-500" required />
                </div>
                <div className="col-span-1">
                  <label className="block text-[#9BA5B5] text-sm font-bold mb-2">الصلاحية</label>
                  <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full bg-[#0d1015] border border-[#1b212b] text-white px-4 py-2 rounded-lg focus:outline-none focus:border-red-500 appearance-none">
                    <option value="supervisor">مشرف (Supervisor)</option>
                    <option value="teacher">معلم (Teacher)</option>
                    <option value="master">مدير عام (Master)</option>
                  </select>
                </div>
                <div className="col-span-1">
                  <button type="submit" disabled={loading} className="w-full bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white border border-red-600/50 font-bold px-4 py-2 rounded-lg transition-colors">
                    {loading ? 'جاري الإنشاء...' : '+ إنشاء الحساب'}
                  </button>
                </div>
              </form>
            </div>

            {/* قائمة المستخدمين */}
            <div className="bg-[#161a22]/90 border border-[#232936] rounded-xl shadow-lg overflow-hidden">
              <div className="p-4 border-b border-[#232936] bg-[#0d1015]/50 flex justify-between items-center">
                <h3 className="font-bold text-[#9BA5B5]">سجل المستخدمين في النظام</h3>
              </div>
              <table className="w-full text-right">
                <thead className="bg-[#0d1015] text-[#6B7A90] text-sm">
                  <tr>
                    <th className="p-4 font-semibold">الاسم</th>
                    <th className="p-4 font-semibold">الصلاحية</th>
                    <th className="p-4 font-semibold">الحالة</th>
                    <th className="p-4 font-semibold">تاريخ الإنشاء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232936]">
                  {profiles.map(p => (
                    <tr key={p.id} className="hover:bg-[#1b212b]/50">
                      <td className="p-4 font-bold text-white">{p.full_name}</td>
                      <td className="p-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold border ${p.role === 'master' ? 'bg-red-900/30 text-red-400 border-red-900/50' : p.role === 'teacher' ? 'bg-blue-900/30 text-blue-400 border-blue-900/50' : 'bg-orange-900/30 text-orange-400 border-orange-900/50'}`}>
                          {p.role === 'master' ? 'مدير عام' : p.role === 'teacher' ? 'معلم' : 'مشرف'}
                        </span>
                      </td>
                      <td className="p-4 text-emerald-400 text-sm font-bold">نشط</td>
                      <td className="p-4 text-gray-400 text-sm">{new Date(p.created_at).toLocaleDateString('ar-EG')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>
        </main>
      </div>
    </>
  );
}
