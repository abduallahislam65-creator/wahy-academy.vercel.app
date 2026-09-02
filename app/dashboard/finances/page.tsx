// المسار: app/dashboard/finances/page.tsx
"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Finances() {
  const [activeTab, setActiveTab] = useState<'teachers' | 'supervisors' | 'vault'>('teachers');
  const [teachers, setTeachers] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<string>('');
  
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
      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', user.id).single();
      if (profile) setCurrentUser(profile.full_name || 'مشرف');
    }
    const { data: tData } = await supabase.from('teachers').select('*').eq('is_active', true).eq('is_deleted', false);
    if (tData) setTeachers(tData);
  };

  // ================= 1. قسم رواتب المعلمين =================
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [workedHours, setWorkedHours] = useState('');
  const [bonus, setBonus] = useState('0');
  const [deduction, setDeduction] = useState('0');
  const [reason, setReason] = useState('');

  const selectedTeacher = teachers.find(t => t.id === selectedTeacherId);
  const baseSalary = selectedTeacher ? (parseFloat(workedHours) || 0) * (selectedTeacher.hourly_rate || 0) : 0;
  const netSalary = baseSalary + (parseFloat(bonus) || 0) - (parseFloat(deduction) || 0);

  const teacherMessage = selectedTeacher ? `السلام عليكم أستاذ ${selectedTeacher.full_name}،
مرفق تفاصيل راتب الشهر:
ساعات العمل: ${workedHours || 0} ساعة
قيمة الساعة: ${selectedTeacher.hourly_rate} ${selectedTeacher.currency}
الإضافي: ${bonus} | الخصم: ${deduction}
إجمالي الراتب المستحق: ${netSalary.toFixed(2)} ${selectedTeacher.currency}
سيتم التحويل على رقم الكاش المسجل: ${selectedTeacher.cash_number || 'غير مسجل'}` : '';

  const generateTeacherPDF = () => {
    if (!selectedTeacher) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) { showToast('اسمح بالنوافذ المنبثقة', 'error'); return; }

    const html = `
      <html dir="rtl" lang="ar">
      <head>
        <title>قسيمة راتب - ${selectedTeacher.full_name}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 40px; color: #333; max-width: 800px; margin: auto; }
          .header { text-align: center; border-bottom: 2px solid #C5A059; padding-bottom: 20px; margin-bottom: 30px; }
          .header h1 { color: #C5A059; margin: 0; }
          .table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
          .table th, .table td { padding: 12px; border-bottom: 1px solid #ddd; text-align: right; }
          .table th { background: #f9f9f9; }
          .total { font-size: 20px; font-weight: bold; text-align: left; color: #12151c; }
        </style>
      </head>
      <body>
        <div class="header"><h1>أكاديمية وحي</h1><p>قسيمة راتب معلم (Teacher Payslip)</p></div>
        <table class="table">
          <tr><th>اسم المعلم</th><td>${selectedTeacher.full_name}</td></tr>
          <tr><th>رقم الكاش</th><td>${selectedTeacher.cash_number || 'غير مسجل'}</td></tr>
          <tr><th>ساعات العمل الفعيلة</th><td>${workedHours || 0} ساعة</td></tr>
          <tr><th>سعر الساعة</th><td>${selectedTeacher.hourly_rate} ${selectedTeacher.currency}</td></tr>
          <tr><th>المكافآت</th><td>+ ${bonus || 0} ${selectedTeacher.currency}</td></tr>
          <tr><th>الخصومات</th><td>- ${deduction || 0} ${selectedTeacher.currency}</td></tr>
          <tr><th>ملاحظات</th><td>${reason || 'لا يوجد'}</td></tr>
        </table>
        <div class="total">صافي الراتب المستحق: ${netSalary.toFixed(2)} ${selectedTeacher.currency}</div>
        <script>window.onload = function() { window.print(); }</script>
      </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  // ================= 2. قسم تقرير المشرف =================
  const currentMonth = new Date().getMonth() + 1;
  const [reportMonth, setReportMonth] = useState(currentMonth.toString());
  const [reportActualHours, setReportActualHours] = useState('');
  const [reportExpectedHours, setReportExpectedHours] = useState('');
  const [reportAddedHours, setReportAddedHours] = useState('');
  const [reportPausedHours, setReportPausedHours] = useState('');
  const [reportStoppedHours, setReportStoppedHours] = useState('');

  const supervisorReportText = `تقرير المشرف: ${currentUser} 
شهر: ${reportMonth}

◀️اجمالي عدد الساعات التي تم عملها للشهر الحالي 
${reportActualHours || 0}
◀️اجمالي عدد الساعات المفترض عملها للشهر القادم 
${reportExpectedHours || 0}
◀️إجمالي عدد الساعات المضافه خلال شهر أغسطس
${reportAddedHours || 0}
◀️إجمالي عدد الساعات المتوقفه مؤقتا خلال شهر أغسطس
${reportPausedHours || 0}
◀️إجمالي عدد الساعات المتوقفه دائما خلال شهر أغسطس
${reportStoppedHours || 0}`;

  return (
    <div className="space-y-6 pb-24">
      {toast.msg && (
        <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm flex items-center gap-2 ${toast.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'}`}>
          {toast.msg}
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-gray-200">الماليات والرواتب 💰</h1>
        <p className="text-sm text-gray-400 mt-1">إدارة رواتب المعلمين، تقارير المشرفين، وخزينة الأكاديمية</p>
      </div>

      {/* Tabs */}
      <div className="flex bg-[#161a22] border border-[#232936] rounded-lg p-1 overflow-x-auto whitespace-nowrap">
        <button onClick={() => setActiveTab('teachers')} className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${activeTab === 'teachers' ? 'bg-[#C5A059] text-[#12151c] shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'}`}>👨‍🏫 رواتب المعلمين</button>
        <button onClick={() => setActiveTab('supervisors')} className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${activeTab === 'supervisors' ? 'bg-[#C5A059] text-[#12151c] shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'}`}>👨‍💼 تقرير المشرف</button>
        <button onClick={() => setActiveTab('vault')} className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${activeTab === 'vault' ? 'bg-blue-600 text-white shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'}`}>👑 خزينة الإدارة</button>
      </div>

      {/* محتوى التبويبات */}
      <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg">
        
        {/* ================= تبويب المعلمين ================= */}
        {activeTab === 'teachers' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <h2 className="text-lg font-bold text-[#C5A059]">إصدار راتب معلم</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-2">اختر المعلم</label>
                  <select value={selectedTeacherId} onChange={(e) => setSelectedTeacherId(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg text-sm outline-none focus:border-[#C5A059]">
                    <option value="">-- اختر المعلم --</option>
                    {teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                  </select>
                </div>
                {selectedTeacher && (
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className="block text-xs font-bold text-[#C5A059] mb-2">إجمالي الساعات الفعلية</label><input type="number" step="0.5" value={workedHours} onChange={e=>setWorkedHours(e.target.value)} className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-4 py-3 rounded-lg text-sm" /></div>
                    <div><label className="block text-emerald-400 text-xs font-bold mb-2">مكافأة (+)</label><input type="number" value={bonus} onChange={e=>setBonus(e.target.value)} className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-3 rounded-lg text-sm" /></div>
                    <div><label className="block text-red-400 text-xs font-bold mb-2">خصم (-)</label><input type="number" value={deduction} onChange={e=>setDeduction(e.target.value)} className="w-full bg-[#0d1015] border border-red-900/50 text-white px-4 py-3 rounded-lg text-sm" /></div>
                    <div><label className="block text-gray-400 text-xs font-bold mb-2">السبب (للمكافأة/الخصم)</label><input type="text" value={reason} onChange={e=>setReason(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg text-sm" /></div>
                  </div>
                )}
              </div>

              {selectedTeacher && (
                <div className="bg-[#0d1015] p-6 rounded-xl border border-[#232936] flex flex-col justify-between">
                  <div>
                    <h3 className="text-gray-400 text-sm font-bold mb-4">ملخص الراتب ({selectedTeacher.currency})</h3>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between"><span>الراتب الأساسي:</span> <span>{baseSalary.toFixed(2)}</span></div>
                      <div className="flex justify-between text-emerald-400"><span>إضافي:</span> <span>+ {bonus || 0}</span></div>
                      <div className="flex justify-between text-red-400"><span>خصم:</span> <span>- {deduction || 0}</span></div>
                      <div className="border-t border-[#232936] my-2 pt-2 flex justify-between font-bold text-lg text-white"><span>الصافي:</span> <span>{netSalary.toFixed(2)}</span></div>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-6">
                    <button onClick={() => { navigator.clipboard.writeText(teacherMessage); showToast('تم نسخ الرسالة', 'success'); }} className="flex-1 bg-[#232936] hover:bg-[#323b4d] text-white text-sm font-bold py-3 rounded-lg">💬 نسخ رسالة WA</button>
                    <button onClick={generateTeacherPDF} className="flex-1 bg-gradient-to-r from-[#C5A059] to-[#D4AF37] text-[#12151c] text-sm font-bold py-3 rounded-lg">🧾 إصدار PDF</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= تبويب تقرير المشرف ================= */}
        {activeTab === 'supervisors' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-bottom-4">
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-blue-400 mb-4">إنشاء التقرير الشهري</h2>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-xs font-bold text-gray-400 mb-2">رقم الشهر</label><input type="text" value={reportMonth} onChange={e=>setReportMonth(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm" /></div>
                <div><label className="block text-xs font-bold text-gray-400 mb-2">ساعات تمت (الشهر الحالي)</label><input type="number" step="0.5" value={reportActualHours} onChange={e=>setReportActualHours(e.target.value)} className="w-full bg-[#0d1015] border border-blue-900/50 text-white px-3 py-2.5 rounded-lg text-sm" /></div>
                <div><label className="block text-xs font-bold text-gray-400 mb-2">ساعات متوقعة (الشهر القادم)</label><input type="number" step="0.5" value={reportExpectedHours} onChange={e=>setReportExpectedHours(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm" /></div>
                <div><label className="block text-xs font-bold text-emerald-400 mb-2">ساعات مضافة</label><input type="number" step="0.5" value={reportAddedHours} onChange={e=>setReportAddedHours(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm" /></div>
                <div><label className="block text-xs font-bold text-orange-400 mb-2">ساعات متوقفة مؤقتاً</label><input type="number" step="0.5" value={reportPausedHours} onChange={e=>setReportPausedHours(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm" /></div>
                <div><label className="block text-xs font-bold text-red-400 mb-2">ساعات متوقفة دائماً</label><input type="number" step="0.5" value={reportStoppedHours} onChange={e=>setReportStoppedHours(e.target.value)} className="w-full bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm" /></div>
              </div>
            </div>
            
            <div>
              <label className="block text-xs font-bold text-gray-400 mb-2">معاينة التقرير الجاهز:</label>
              <textarea readOnly value={supervisorReportText} className="w-full h-[280px] bg-[#0d1015] border border-[#232936] rounded-lg p-4 text-white text-sm outline-none resize-none" dir="rtl" />
              <button onClick={() => { navigator.clipboard.writeText(supervisorReportText); showToast('تم نسخ التقرير!', 'success'); }} className="w-full mt-3 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/50 font-bold py-3 rounded-lg text-sm transition-colors">
                📋 نسخ التقرير
              </button>
            </div>
          </div>
        )}

        {/* ================= تبويب الخزينة ================= */}
        {activeTab === 'vault' && (
          <div className="animate-in fade-in slide-in-from-bottom-4">
             <div className="text-center p-12 border-2 border-dashed border-[#232936] rounded-2xl bg-[#0d1015]">
                <div className="text-4xl mb-4">🔐</div>
                <h2 className="text-xl font-bold text-white mb-2">خزينة الإدارة (قيد الإنشاء)</h2>
                <p className="text-sm text-gray-400">ستعرض هذه الشاشة قريباً: إجمالي الإيرادات، إجمالي الرواتب، وصافي الربح المتبقي.</p>
             </div>
          </div>
        )}

      </div>
    </div>
  );
}
