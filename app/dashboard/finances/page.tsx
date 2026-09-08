// المسار: app/dashboard/finances/page.tsx
"use client";

import { useState, useEffect } from 'react';
import { createBrowserClient } from '@supabase/ssr';

export default function Finances() {
  const [supabase] = useState(() =>
    createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  );

  const [activeTab, setActiveTab] = useState<'teachers' | 'supervisors' | 'vault'>('teachers');
  const [teachers, setTeachers] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<string>('');
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [isMaster, setIsMaster] = useState(false);

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | null }>({ msg: '', type: null });
  const showToast = (msg: string, type: 'success' | 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg: '', type: null }), 3000);
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    // 1. التحقق الآمن عبر الكوكيز وتوحيد الحروف
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setCurrentUserId(user.id);
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single();

      if (profile) {
        setCurrentUser(profile.full_name || 'مشرف');
        const userRole = (profile.role || '').toLowerCase().trim();
        if (userRole === 'master' || userRole === 'admin') {
          setIsMaster(true);
        }
      }
    }

    const { data: tData } = await supabase
      .from('teachers')
      .select('*')
      .eq('is_active', true)
      .eq('is_deleted', false);

    if (tData) setTeachers(tData);
  };

  // ================= 1. قسم رواتب المعلمين =================
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [workedHours, setWorkedHours] = useState('');
  const [bonus, setBonus] = useState('0');
  const [deduction, setDeduction] = useState('0');
  const [reason, setReason] = useState('');
  const [isSavingPayslip, setIsSavingPayslip] = useState(false);

  useEffect(() => {
    if (selectedTeacherId) {
      fetchTeacherExpectedHours(selectedTeacherId);
    } else {
      setWorkedHours('');
    }
  }, [selectedTeacherId]);

  const fetchTeacherExpectedHours = async (tId: string) => {
    const { data: stData } = await supabase
      .from('students')
      .select('sessions_count, session_duration')
      .eq('teacher_id', tId)
      .eq('status', 'active')
      .eq('is_deleted', false);

    if (stData) {
      let total = 0;
      stData.forEach((s) => {
        total += ((s.sessions_count || 0) * (s.session_duration || 0)) / 60;
      });
      setWorkedHours(total.toString());
      if (total > 0) showToast('تم سحب ساعات المعلم التلقائية بنجاح!', 'success');
    }
  };

  const selectedTeacher = teachers.find((t) => t.id === selectedTeacherId);
  const baseSalary = selectedTeacher ? (parseFloat(workedHours) || 0) * (selectedTeacher.hourly_rate || 0) : 0;
  const netSalary = baseSalary + (parseFloat(bonus) || 0) - (parseFloat(deduction) || 0);

  const teacherMessage = selectedTeacher
    ? `السلام عليكم أستاذ ${selectedTeacher.full_name}،
مرفق تفاصيل راتب الشهر:
ساعات العمل: ${workedHours || 0} ساعة
قيمة الساعة: ${selectedTeacher.hourly_rate} ${selectedTeacher.currency}
الإضافي: ${bonus} | الخصم: ${deduction}
إجمالي الراتب المستحق: ${netSalary.toFixed(2)} ${selectedTeacher.currency}
سيتم التحويل على رقم الكاش المسجل: ${selectedTeacher.cash_number || 'غير مسجل'}`
    : '';

  const handleSaveAndPrintTeacherPDF = async () => {
    if (!selectedTeacher) return;
    setIsSavingPayslip(true);

    const now = new Date();
    const monthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const { error } = await supabase.from('teacher_payslips').insert([
      {
        teacher_id: selectedTeacher.id,
        supervisor_id: currentUserId || null,
        month_year: monthYear,
        actual_hours: parseFloat(workedHours) || 0,
        expected_next_month_hours: parseFloat(workedHours) || 0,
        hourly_rate_snapshot: selectedTeacher.hourly_rate || 0,
        bonus: parseFloat(bonus) || 0,
        deduction: parseFloat(deduction) || 0,
        bonus_reason: reason || '',
        deduction_reason: reason || '',
        net_salary: netSalary,
        currency: selectedTeacher.currency || 'EGP',
        status: 'paid',
      },
    ]);

    setIsSavingPayslip(false);

    if (error) {
      showToast('تحذير: حدث خطأ أثناء أرشفة الإيصال، سيتم فتح الطباعة', 'error');
    } else {
      showToast('تم حفظ الإيصال في السجل المالي بنجاح! 💾', 'success');
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('اسمح بالنوافذ المنبثقة', 'error');
      return;
    }

    const html = `
      <html dir="rtl" lang="ar">
      <head>
        <title>قسيمة راتب - ${selectedTeacher.full_name}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 40px; color: #333; max-width: 800px; margin: auto; }
          .header { text-align: center; border-bottom: 2px solid #C5A059; padding-bottom: 20px; margin-bottom: 30px; }
          .logo { max-width: 85px; height: auto; margin-bottom: 10px; }
          .header h1 { color: #C5A059; margin: 0; font-size: 24px; }
          .header p { color: #666; margin: 5px 0 0; font-size: 13px; }
          .table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
          .table th, .table td { padding: 12px; border-bottom: 1px solid #ddd; text-align: right; }
          .table th { background: #f9f9f9; }
          .total { font-size: 20px; font-weight: bold; text-align: left; color: #12151c; }
        </style>
      </head>
      <body>
        <div class="header">
          <img src="/Logo.png" alt="Wahy Academy Logo" class="logo" onerror="this.style.display='none'" />
          <h1>أكاديمية وحي</h1>
          <p>قسيمة راتب معلم (Teacher Payslip)</p>
        </div>
        <table class="table">
          <tr><th>اسم المعلم</th><td>${selectedTeacher.full_name}</td></tr>
          <tr><th>رقم الكاش</th><td>${selectedTeacher.cash_number || 'غير مسجل'}</td></tr>
          <tr><th>ساعات العمل الفعلية</th><td>${workedHours || 0} ساعة</td></tr>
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
  const [isAutoCalculatingSup, setIsAutoCalculatingSup] = useState(false);

  const handleAutoCalcSupervisor = async () => {
    setIsAutoCalculatingSup(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setIsAutoCalculatingSup(false);
      return;
    }

    const currentMonthNum = new Date().getMonth() + 1;
    const currentYear = new Date().getFullYear();
    const startOfMonth = new Date(currentYear, currentMonthNum - 1, 1).toISOString();

    const { data: stData } = await supabase
      .from('students')
      .select('sessions_count, session_duration, status, created_at')
      .eq('supervisor_id', user.id)
      .eq('is_deleted', false);

    if (stData) {
      let expected = 0;
      let added = 0;
      let paused = 0;
      let stopped = 0;
      stData.forEach((s) => {
        const hrs = ((s.sessions_count || 0) * (s.session_duration || 0)) / 60;
        if (s.status === 'active') expected += hrs;
        if (s.status === 'paused') paused += hrs;
        if (s.status === 'stopped') stopped += hrs;
        if (s.created_at >= startOfMonth && s.status === 'active') added += hrs;
      });

      setReportExpectedHours(expected.toString());
      setReportAddedHours(added.toString());
      setReportPausedHours(paused.toString());
      setReportStoppedHours(stopped.toString());
      setReportActualHours(expected.toString());
      setReportMonth(currentMonthNum.toString());
      showToast('تم سحب ساعات المشرف تلقائياً من قاعدة البيانات 🪄', 'success');
    }
    setIsAutoCalculatingSup(false);
  };

  const supervisorReportText = `تقرير المشرف: ${currentUser} 
شهر: ${reportMonth}

◀️اجمالي عدد الساعات التي تم عملها للشهر الحالي 
${reportActualHours || 0}
◀️اجمالي عدد الساعات المفترض عملها للشهر القادم 
${reportExpectedHours || 0}
◀️إجمالي عدد الساعات المضافه خلال هذا الشهر 
${reportAddedHours || 0}
◀️إجمالي عدد الساعات المتوقفه مؤقتا خلال هذا الشهر 
${reportPausedHours || 0}
◀️إجمالي عدد الساعات المتوقفه دائما خلال هذا الشهر 
${reportStoppedHours || 0}`;

  // ================= 3. قسم خزينة الإدارة والمصروفات =================
  const [vaultTimeFilter, setVaultTimeFilter] = useState('all');
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [collectedRevenue, setCollectedRevenue] = useState(0);
  const [pendingRevenue, setPendingRevenue] = useState(0);
  const [totalTeachersCostUSD, setTotalTeachersCostUSD] = useState(0);
  const [supervisorsCostUSD, setSupervisorsCostUSD] = useState('0');

  const [recordedExpensesUSD, setRecordedExpensesUSD] = useState(0);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCurrency, setExpenseCurrency] = useState('USD');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [isAddingExpense, setIsAddingExpense] = useState(false);

  const [vaultLoading, setVaultLoading] = useState(false);
  const [exchangeRate, setExchangeRate] = useState<number>(50.0);
  const [isFetchingRate, setIsFetchingRate] = useState(false);

  const fetchLiveExchangeRate = async () => {
    setIsFetchingRate(true);
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      const data = await res.json();
      if (data && data.rates && data.rates.EGP) {
        setExchangeRate(parseFloat(data.rates.EGP.toFixed(2)));
        showToast(`تم تحديث سعر صرف الدولار: ${data.rates.EGP.toFixed(2)} ج.م`, 'success');
      }
    } catch {
      showToast('تعذر جلب سعر الصرف آلياً، يمكنك إدخاله يدوياً', 'error');
    }
    setIsFetchingRate(false);
  };

  const fetchVaultData = async (rateOverride?: number) => {
    setVaultLoading(true);
    const activeRate = rateOverride || exchangeRate || 50.0;

    let startDate = new Date();
    if (vaultTimeFilter === 'month') startDate.setMonth(startDate.getMonth() - 1);
    else if (vaultTimeFilter === '3months') startDate.setMonth(startDate.getMonth() - 3);
    else if (vaultTimeFilter === '6months') startDate.setMonth(startDate.getMonth() - 6);
    else startDate = new Date('2000-01-01');

    const startDateISO = startDate.toISOString();
    const startDateOnly = startDate.toISOString().split('T')[0];

    const { data: activeStudents } = await supabase
      .from('students')
      .select('sessions_count, session_duration, hourly_rate, teacher_id, billing_status')
      .eq('status', 'active')
      .gte('created_at', startDateISO)
      .eq('is_deleted', false);

    const { data: activeTeachers } = await supabase
      .from('teachers')
      .select('id, hourly_rate, currency')
      .eq('is_active', true)
      .eq('is_deleted', false);

    const { data: expensesData } = await supabase
      .from('expenses')
      .select('*')
      .gte('expense_date', startDateOnly);

    let collRev = 0;
    let pendRev = 0;
    let tCostUSD = 0;

    if (activeStudents) {
      activeStudents.forEach((st) => {
        const hrs = ((st.sessions_count || 0) * (st.session_duration || 0)) / 60;
        const rev = hrs * (st.hourly_rate || 0);

        if (st.billing_status === 'paid') collRev += rev;
        else pendRev += rev;

        if (activeTeachers && st.teacher_id) {
          const teacher = activeTeachers.find((t) => t.id === st.teacher_id);
          if (teacher) {
            const rawCost = hrs * (teacher.hourly_rate || 0);
            if (teacher.currency === 'EGP') {
              tCostUSD += rawCost / activeRate;
            } else {
              tCostUSD += rawCost;
            }
          }
        }
      });
    }

    let totalExpUSD = 0;
    if (expensesData) {
      expensesData.forEach((exp) => {
        const amt = parseFloat(exp.amount) || 0;
        if (exp.currency === 'EGP') {
          totalExpUSD += amt / activeRate;
        } else {
          totalExpUSD += amt;
        }
      });
    }

    setCollectedRevenue(collRev);
    setPendingRevenue(pendRev);
    setTotalRevenue(collRev + pendRev);
    setTotalTeachersCostUSD(tCostUSD);
    setRecordedExpensesUSD(totalExpUSD);
    setVaultLoading(false);
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseTitle || !expenseAmount) return;
    setIsAddingExpense(true);

    const { error } = await supabase.from('expenses').insert([
      {
        title: expenseTitle,
        amount: parseFloat(expenseAmount),
        currency: expenseCurrency,
        expense_date: expenseDate,
        created_by: currentUserId || null,
      },
    ]);

    setIsAddingExpense(false);

    if (error) {
      showToast('حدث خطأ أثناء إضافة المصروف', 'error');
    } else {
      showToast('تم تسجيل المصروف في قاعدة البيانات بنجاح! 💸', 'success');
      setExpenseTitle('');
      setExpenseAmount('');
      setShowAddExpenseModal(false);
      fetchVaultData();
    }
  };

  useEffect(() => {
    if (activeTab === 'vault' && isMaster) {
      fetchVaultData();
      fetchLiveExchangeRate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, vaultTimeFilter, isMaster]);

  const handleRateChange = (newRate: number) => {
    setExchangeRate(newRate);
    fetchVaultData(newRate);
  };

  const netProfitUSD = totalRevenue - totalTeachersCostUSD - (parseFloat(supervisorsCostUSD) || 0) - recordedExpensesUSD;
  const netProfitEGP = netProfitUSD * (exchangeRate || 1);

  const generateVaultPDF = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showToast('اسمح بالنوافذ المنبثقة', 'error');
      return;
    }

    const filterText =
      vaultTimeFilter === 'month'
        ? 'هذا الشهر'
        : vaultTimeFilter === '3months'
        ? 'آخر 3 أشهر'
        : vaultTimeFilter === '6months'
        ? 'آخر 6 أشهر'
        : 'المدة الكلية';

    const html = `
      <html dir="rtl" lang="ar">
      <head>
        <title>التقرير المالي للإدارة العليا</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 40px; color: #333; max-width: 800px; margin: auto; }
          .header { text-align: center; border-bottom: 2px solid #C5A059; padding-bottom: 20px; margin-bottom: 25px; }
          .logo { max-width: 90px; height: auto; margin-bottom: 10px; }
          .header h1 { color: #C5A059; margin: 0; font-size: 26px; }
          .header p { color: #555; margin: 4px 0; font-size: 13px; }
          .table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
          .table th, .table td { padding: 14px; border-bottom: 1px solid #ddd; text-align: right; }
          .table th { background: #f9f9f9; color: #12151c; font-weight: bold; }
          .total { text-align: center; background: #f1f5f9; padding: 20px; border-radius: 12px; margin-top: 20px; }
          .total h3 { margin: 0 0 10px; font-size: 16px; color: #555; }
          .total-amount { font-size: 26px; font-weight: bold; }
          .positive { color: #10b981; font-weight: bold; }
          .negative { color: #ef4444; font-weight: bold; }
          .warning { color: #f59e0b; font-weight: bold; }
          .currency-note { font-size: 13px; color: #666; margin-top: 8px; }
        </style>
      </head>
      <body>
        <div class="header">
          <img src="/Logo.png" alt="Wahy Academy Logo" class="logo" onerror="this.style.display='none'" />
          <h1>أكاديمية وحي</h1>
          <p>التقرير المالي الشامل للإدارة العليا (CEO Report)</p>
          <p><strong>الفترة المحاسبية:</strong> ${filterText} | <strong>تاريخ التقرير:</strong> ${new Date().toLocaleDateString('ar-EG')}</p>
          <p><strong>سعر الصرف المعتمد:</strong> 1 USD = ${exchangeRate.toFixed(2)} EGP</p>
        </div>
        <table class="table">
          <tr><th>البيان المالي</th><th>القيمة المحولة ($ USD)</th></tr>
          <tr><td>إجمالي الإيرادات المحصلة (دفع خالص)</td><td class="positive">+ $${collectedRevenue.toFixed(2)}</td></tr>
          <tr><td>إجمالي الإيرادات المتأخرة (قيد التحصيل)</td><td class="warning">+ $${pendingRevenue.toFixed(2)}</td></tr>
          <tr style="background: #f8fafc; font-weight: bold;"><td>إجمالي الإيرادات المتوقعة للطلاب</td><td>= $${totalRevenue.toFixed(2)}</td></tr>
          <tr><td>تكلفة رواتب المعلمين (محولة للدولار)</td><td class="negative">- $${totalTeachersCostUSD.toFixed(2)}</td></tr>
          <tr><td>رواتب المشرفين الثابتة</td><td class="negative">- $${(parseFloat(supervisorsCostUSD) || 0).toFixed(2)}</td></tr>
          <tr><td>المصروفات التشغيلية المؤرشفة في قاعدة البيانات</td><td class="negative">- $${recordedExpensesUSD.toFixed(2)}</td></tr>
        </table>
        
        <div class="total">
          <h3>صافي الأرباح المحققة للفترة المحددة:</h3>
          <div class="total-amount ${netProfitUSD >= 0 ? 'positive' : 'negative'}">
            $${netProfitUSD.toFixed(2)} USD
          </div>
          <div class="currency-note">
            المعادل بسعر الصرف المعتمد: <strong>${netProfitEGP.toLocaleString('ar-EG', { maximumFractionDigits: 2 })} جنيه مصري</strong>
          </div>
        </div>

        <script>window.onload = function() { window.print(); }</script>
      </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  return (
    <div className="space-y-6 pb-24">
      {toast.msg && (
        <div
          className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-full shadow-2xl font-bold text-sm flex items-center gap-2 ${
            toast.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-gray-200">الماليات والرواتب 💰</h1>
        <p className="text-sm text-gray-400 mt-1">إدارة رواتب المعلمين، تقارير المشرفين، وخزينة الأكاديمية</p>
      </div>

      <div className="flex bg-[#161a22] border border-[#232936] rounded-lg p-1 overflow-x-auto whitespace-nowrap">
        <button
          onClick={() => setActiveTab('teachers')}
          className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${
            activeTab === 'teachers' ? 'bg-[#C5A059] text-[#12151c] shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'
          }`}
        >
          👨‍🏫 رواتب المعلمين
        </button>
        <button
          onClick={() => setActiveTab('supervisors')}
          className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${
            activeTab === 'supervisors' ? 'bg-[#C5A059] text-[#12151c] shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'
          }`}
        >
          👨‍💼 تقرير المشرف
        </button>
        {isMaster && (
          <button
            onClick={() => setActiveTab('vault')}
            className={`flex-1 py-2.5 px-4 rounded-md text-sm font-bold transition-all ${
              activeTab === 'vault' ? 'bg-blue-600 text-white shadow' : 'text-gray-400 hover:text-white hover:bg-[#1b212b]'
            }`}
          >
            👑 خزينة الإدارة
          </button>
        )}
      </div>

      <div className="bg-[#161a22] border border-[#232936] rounded-xl p-6 shadow-lg">
        {/* ================= تبويب المعلمين ================= */}
        {activeTab === 'teachers' && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <h2 className="text-lg font-bold text-[#C5A059]">إصدار راتب معلم</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-2">اختر المعلم</label>
                  <select
                    value={selectedTeacherId}
                    onChange={(e) => setSelectedTeacherId(e.target.value)}
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg text-sm outline-none focus:border-[#C5A059]"
                  >
                    <option value="">-- اختر المعلم --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.currency})
                      </option>
                    ))}
                  </select>
                </div>
                {selectedTeacher && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-[#C5A059] mb-2">الساعات الفعلية</label>
                      <input
                        type="number"
                        step="0.5"
                        value={workedHours}
                        onChange={(e) => setWorkedHours(e.target.value)}
                        className="w-full bg-[#0d1015] border border-[#C5A059]/30 text-white px-4 py-3 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-emerald-400 text-xs font-bold mb-2">مكافأة (+)</label>
                      <input
                        type="number"
                        value={bonus}
                        onChange={(e) => setBonus(e.target.value)}
                        className="w-full bg-[#0d1015] border border-emerald-900/50 text-white px-4 py-3 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-red-400 text-xs font-bold mb-2">خصم (-)</label>
                      <input
                        type="number"
                        value={deduction}
                        onChange={(e) => setDeduction(e.target.value)}
                        className="w-full bg-[#0d1015] border border-red-900/50 text-white px-4 py-3 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-400 text-xs font-bold mb-2">السبب (للمكافأة/الخصم)</label>
                      <input
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-3 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              {selectedTeacher && (
                <div className="bg-[#0d1015] p-6 rounded-xl border border-[#232936] flex flex-col justify-between">
                  <div>
                    <h3 className="text-gray-400 text-sm font-bold mb-4">ملخص الراتب ({selectedTeacher.currency})</h3>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span>الراتب الأساسي:</span> <span>{baseSalary.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-emerald-400">
                        <span>إضافي:</span> <span>+ {bonus || 0}</span>
                      </div>
                      <div className="flex justify-between text-red-400">
                        <span>خصم:</span> <span>- {deduction || 0}</span>
                      </div>
                      <div className="border-t border-[#232936] my-2 pt-2 flex justify-between font-bold text-lg text-white">
                        <span>الصافي:</span> <span>{netSalary.toFixed(2)} {selectedTeacher.currency}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 mt-6">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(teacherMessage);
                        showToast('تم نسخ الرسالة', 'success');
                      }}
                      className="flex-1 bg-[#232936] hover:bg-[#323b4d] text-white text-sm font-bold py-3 rounded-lg"
                    >
                      💬 رسالة واتساب
                    </button>
                    <button
                      onClick={handleSaveAndPrintTeacherPDF}
                      disabled={isSavingPayslip}
                      className="flex-1 bg-gradient-to-r from-[#C5A059] to-[#D4AF37] text-[#12151c] text-sm font-bold py-3 rounded-lg shadow-md hover:brightness-105 transition-all"
                    >
                      {isSavingPayslip ? 'جاري الأرشفة...' : '🧾 إصدار وحفظ (PDF)'}
                    </button>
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
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold text-blue-400">إنشاء التقرير الشهري</h2>
                <button
                  onClick={handleAutoCalcSupervisor}
                  disabled={isAutoCalculatingSup}
                  className="text-xs bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white px-3 py-1.5 rounded-lg border border-blue-600/50 font-bold transition-colors"
                >
                  {isAutoCalculatingSup ? 'جاري السحب...' : '🪄 سحب الساعات تلقائياً'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-2">رقم الشهر</label>
                  <input
                    type="text"
                    value={reportMonth}
                    onChange={(e) => setReportMonth(e.target.value)}
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-2">ساعات تمت (الشهر الحالي)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={reportActualHours}
                    onChange={(e) => setReportActualHours(e.target.value)}
                    className="w-full bg-[#0d1015] border border-blue-900/50 text-white px-3 py-2.5 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 mb-2">ساعات متوقعة (الشهر القادم)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={reportExpectedHours}
                    onChange={(e) => setReportExpectedHours(e.target.value)}
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-emerald-400 mb-2">ساعات مضافة</label>
                  <input
                    type="number"
                    step="0.5"
                    value={reportAddedHours}
                    onChange={(e) => setReportAddedHours(e.target.value)}
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-orange-400 mb-2">ساعات متوقفة مؤقتاً</label>
                  <input
                    type="number"
                    step="0.5"
                    value={reportPausedHours}
                    onChange={(e) => setReportPausedHours(e.target.value)}
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-red-400 mb-2">ساعات متوقفة دائماً</label>
                  <input
                    type="number"
                    step="0.5"
                    value={reportStoppedHours}
                    onChange={(e) => setReportStoppedHours(e.target.value)}
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-3 py-2.5 rounded-lg text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-400 mb-2">معاينة التقرير الجاهز:</label>
              <textarea
                readOnly
                value={supervisorReportText}
                className="w-full h-[280px] bg-[#0d1015] border border-[#232936] rounded-lg p-4 text-white text-sm outline-none resize-none"
                dir="rtl"
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(supervisorReportText);
                  showToast('تم نسخ التقرير!', 'success');
                }}
                className="w-full mt-3 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/50 font-bold py-3 rounded-lg text-sm transition-colors"
              >
                📋 نسخ التقرير
              </button>
            </div>
          </div>
        )}

        {/* ================= تبويب الخزينة وسعر الصرف والمصروفات (للمدير فقط) ================= */}
        {activeTab === 'vault' && isMaster && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[#232936] pb-4">
              <h2 className="text-lg font-bold text-blue-400">خزينة الإدارة الكبرى ومحول العملات 👑</h2>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex bg-[#0d1015] p-1 rounded-lg border border-[#232936]">
                  {[
                    { id: 'month', label: 'هذا الشهر' },
                    { id: '3months', label: 'آخر 3 أشهر' },
                    { id: '6months', label: 'آخر 6 أشهر' },
                    { id: 'all', label: 'الكل' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setVaultTimeFilter(f.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                        vaultTimeFilter === f.id ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => fetchVaultData()}
                  disabled={vaultLoading}
                  className="text-xs bg-blue-900/40 text-blue-400 px-3 py-2 rounded-lg hover:bg-blue-600 hover:text-white transition-colors border border-blue-900/50 font-bold"
                >
                  🔄
                </button>
              </div>
            </div>

            {/* شريط سعر الصرف */}
            <div className="bg-[#0d1015] border border-[#232936] p-4 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex items-center gap-3">
                <span className="text-xl">💱</span>
                <div>
                  <div className="text-xs text-gray-400 font-bold">سعر صرف الدولار المعتمد لتحويل رواتب الجنيه:</div>
                  <div className="text-sm font-bold text-white mt-0.5">1 USD = {exchangeRate.toFixed(2)} EGP</div>
                </div>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="flex items-center gap-2 bg-[#161a22] border border-[#232936] px-3 py-1.5 rounded-lg">
                  <span className="text-xs text-gray-400">تعديل يدوي:</span>
                  <input
                    type="number"
                    step="0.1"
                    value={exchangeRate}
                    onChange={(e) => handleRateChange(parseFloat(e.target.value) || 1)}
                    className="w-20 bg-transparent text-emerald-400 font-bold text-sm outline-none text-center"
                  />
                  <span className="text-xs text-gray-500">ج.م</span>
                </div>
                <button
                  onClick={fetchLiveExchangeRate}
                  disabled={isFetchingRate}
                  className="bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-600/40 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                >
                  {isFetchingRate ? 'جاري الجلب...' : '⚡ جلب السعر الرسمي'}
                </button>
              </div>
            </div>

            {/* بطاقات الإيرادات والتكاليف */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="bg-[#0d1015] border border-emerald-900/50 p-6 rounded-xl shadow-inner col-span-1 lg:col-span-2 flex flex-col justify-center">
                <div className="text-emerald-400 text-sm font-bold mb-1">إجمالي الإيرادات المتوقعة للطلاب النشطين</div>
                <div className="text-4xl font-bold text-white mb-3">${totalRevenue.toFixed(2)} USD</div>
                <div className="flex gap-4 border-t border-[#232936] pt-3">
                  <div>
                    <span className="text-xs text-gray-400">إيرادات محصلة (خالص): </span>
                    <span className="text-sm font-bold text-emerald-400">${collectedRevenue.toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-xs text-gray-400">إيرادات متأخرة: </span>
                    <span className="text-sm font-bold text-orange-400">${pendingRevenue.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="bg-[#0d1015] border border-red-900/50 p-6 rounded-xl shadow-inner flex flex-col justify-center">
                <div className="text-red-400 text-sm font-bold mb-1">إجمالي تكلفة رواتب المعلمين</div>
                <div className="text-4xl font-bold text-white mb-1">${totalTeachersCostUSD.toFixed(2)} USD</div>
                <div className="text-[11px] text-gray-400">
                  ما يعادل: {(totalTeachersCostUSD * exchangeRate).toLocaleString('ar-EG', { maximumFractionDigits: 1 })} ج.م
                </div>
              </div>
            </div>

            {/* رواتب المشرفين والمصروفات التشغيلية */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#0d1015] border border-[#232936] p-6 rounded-xl flex flex-col justify-between">
                <div>
                  <label className="block text-[#9BA5B5] text-xs font-bold mb-3">إجمالي رواتب المشرفين الثابتة (- $ USD)</label>
                  <input
                    type="number"
                    value={supervisorsCostUSD}
                    onChange={(e) => setSupervisorsCostUSD(e.target.value)}
                    className="w-full bg-transparent border-b-2 border-[#232936] text-white text-2xl font-bold px-2 py-1 outline-none focus:border-[#C5A059] transition-colors"
                  />
                </div>
              </div>

              <div className="bg-[#0d1015] border border-[#232936] p-6 rounded-xl flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="block text-red-400 text-xs font-bold">المصروفات التشغيلية (من قاعدة البيانات)</label>
                    <button
                      onClick={() => setShowAddExpenseModal(true)}
                      className="text-xs bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white border border-red-600/40 px-2.5 py-1 rounded font-bold transition-colors"
                    >
                      + إضافة مصروف
                    </button>
                  </div>
                  <div className="text-2xl font-bold text-white">
                    ${recordedExpensesUSD.toFixed(2)} <span className="text-xs text-gray-500">USD</span>
                  </div>
                  <div className="text-[11px] text-gray-400 mt-1">
                    ما يعادل: {(recordedExpensesUSD * exchangeRate).toLocaleString('ar-EG', { maximumFractionDigits: 1 })} ج.م
                  </div>
                </div>
              </div>
            </div>

            {/* بطاقة صافي الربح المزدوجة بالعملتين */}
            <div className="bg-gradient-to-r from-blue-900/30 via-[#1b212b] to-emerald-900/30 border border-blue-900/50 p-6 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-lg">
              <div>
                <div className="text-blue-400 text-base sm:text-lg font-bold mb-1">صافي الربح الفعلي المزدوج 🎯</div>
                <div className="text-[10px] sm:text-xs text-gray-400">الإيرادات - (المعلمين + المشرفين + المصروفات المؤرشفة)</div>
              </div>
              <div className="flex flex-col items-start md:items-end">
                <div className={`text-3xl sm:text-5xl font-bold ${netProfitUSD >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  ${netProfitUSD.toFixed(2)} <span className="text-xs text-gray-400 font-normal">USD</span>
                </div>
                <div className="text-sm font-semibold text-gray-300 mt-1">
                  يعادل تقريباً: <span className="text-emerald-400 font-bold">{netProfitEGP.toLocaleString('ar-EG', { maximumFractionDigits: 2 })}</span> ج.م
                </div>
              </div>
            </div>

            <button
              onClick={generateVaultPDF}
              className="w-full mt-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold py-4 rounded-xl transition-colors shadow-lg flex items-center justify-center gap-2"
            >
              <span className="text-xl">🧾</span> استخراج التقرير المالي للإدارة العليا (PDF)
            </button>
          </div>
        )}
      </div>

      {/* نافذة تسجيل مصروف جديد */}
      {showAddExpenseModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-[#161a22] border border-red-900/50 rounded-2xl p-6 w-full max-w-md shadow-2xl animate-in fade-in">
            <h3 className="text-lg font-bold text-red-400 mb-4 flex items-center gap-2">
              <span>💸</span> تسجيل مصروف تشغيلي جديد
            </h3>
            <form onSubmit={handleAddExpense} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 mb-2">بند المصروف</label>
                <input
                  type="text"
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
                  placeholder="مثال: اشتراك زووم، إعلانات فيسبوك..."
                  className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm outline-none focus:border-red-500"
                  required
                />
              </div>
              <div className="flex gap-4">
                <div className="w-1/2">
                  <label className="block text-xs font-bold text-gray-400 mb-2">المبلغ</label>
                  <input
                    type="number"
                    step="0.1"
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(e.target.value)}
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm outline-none focus:border-red-500"
                    dir="ltr"
                    required
                  />
                </div>
                <div className="w-1/2">
                  <label className="block text-xs font-bold text-gray-400 mb-2">العملة</label>
                  <select
                    value={expenseCurrency}
                    onChange={(e) => setExpenseCurrency(e.target.value)}
                    className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm outline-none focus:border-red-500"
                    dir="ltr"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EGP">EGP (ج.م)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-400 mb-2">تاريخ المصروف</label>
                <input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full bg-[#0d1015] border border-[#232936] text-white px-4 py-2.5 rounded-lg text-sm outline-none focus:border-red-500"
                  required
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isAddingExpense}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 rounded-lg text-sm"
                >
                  {isAddingExpense ? 'جاري الحفظ...' : 'حفظ المصروف 💾'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddExpenseModal(false)}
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
