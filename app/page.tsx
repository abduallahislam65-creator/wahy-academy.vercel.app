export default function Home() {
  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center p-4" dir="rtl">
      
      {/* شعار مؤقت حتى نرفع اللوجو الرسمي */}
      <div className="w-24 h-24 bg-emerald-600 rounded-full flex items-center justify-center mb-6 shadow-[0_0_40px_rgba(5,150,105,0.4)]">
        <span className="text-3xl font-bold">Wahy</span>
      </div>

      <h1 className="text-4xl md:text-5xl font-bold text-white mb-4 tracking-tight">
        أكاديمية وحي
      </h1>
      
      <p className="text-xl text-gray-400 mb-8 text-center max-w-lg">
        نظام إدارة الموارد المؤسسية (ERP) المتقدم
      </p>

      {/* لوحة حالة النظام */}
      <div className="bg-gray-900 border border-gray-800 p-6 rounded-xl shadow-lg w-full max-w-md">
        <h2 className="text-lg font-semibold text-emerald-400 border-b border-gray-800 pb-3 mb-4">
          حالة النظام الحالية:
        </h2>
        
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-gray-300">خوادم الواجهة (Vercel):</span>
            <span className="text-emerald-500 font-medium text-sm bg-emerald-500/10 px-2 py-1 rounded-md">تعمل بكفاءة ✅</span>
          </div>
          
          <div className="flex justify-between items-center">
            <span className="text-gray-300">قاعدة البيانات (Supabase):</span>
            <span className="text-emerald-500 font-medium text-sm bg-emerald-500/10 px-2 py-1 rounded-md">متصلة ومؤمنة ✅</span>
          </div>
        </div>
      </div>

    </div>
  );
}
