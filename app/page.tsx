"use client";

export default function Home() {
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

      <div className="min-h-screen bg-royal-wall font-cairo text-white flex flex-col items-center justify-center p-6" dir="rtl">
        <div className="text-center max-w-xl space-y-6">
          
          {/* الشعار والاسم الصافي */}
          <div className="flex flex-col items-center space-y-3">
            <div className="w-20 h-20 bg-gradient-to-tr from-[#161a22] to-[#232936] border border-[#C5A059]/40 rounded-2xl flex items-center justify-center shadow-[0_0_30px_rgba(197,160,89,0.2)]">
              <span className="text-3xl font-bold text-[#C5A059]">وحي</span>
            </div>
            <h1 className="text-4xl font-extrabold bg-gradient-to-r from-[#C5A059] to-[#F3E5AB] text-transparent bg-clip-text tracking-wide">
              أكاديمية وحي
            </h1>
            <p className="text-[#9BA5B5] text-sm font-semibold">
              البوابة التنفيذية لفريق العمل
            </p>
          </div>

          {/* لوحة إعلانات وتعاميم الإدارة */}
          <div className="bg-[#161a22]/90 border border-[#C5A059]/30 rounded-2xl p-6 shadow-2xl space-y-4 backdrop-blur-md text-right relative overflow-hidden">
            <div className="absolute top-0 right-0 w-1.5 h-full bg-[#C5A059]"></div>
            <div className="flex items-center justify-between border-b border-[#232936] pb-3">
              <span className="text-[#C5A059] font-bold text-sm flex items-center gap-2">
                <span>📌</span> إعلانات وتعاميم الإدارة
              </span>
              <span className="text-xs text-gray-500 font-semibold">تحديث مستمر</span>
            </div>
            <div className="bg-[#0d1015] p-4 rounded-xl border border-[#232936] text-gray-300 text-sm leading-relaxed">
              مرحباً بكم يا أبناء أكاديمية وحي الأعزاء. يرجى متابعة الجداول والمواعيد بدقة، والالتزام بحضور الحصص التجريبية في أوقاتها المحددة. نسأل الله لنا ولكم التوفيق والسداد. 🌟
            </div>
          </div>

          {/* زر تسجيل الدخول البارز */}
          <div className="pt-2">
            <a 
              href="/login" 
              className="w-full bg-gradient-to-r from-[#C5A059] to-[#D4AF37] hover:from-[#b08d4b] hover:to-[#c29b30] text-[#12151c] font-extrabold py-4 px-6 rounded-xl transition-all shadow-[0_4px_25px_rgba(197,160,89,0.3)] flex items-center justify-center gap-2 text-base"
            >
              تسجيل الدخول إلى لوحة التحكم 🔑
            </a>
          </div>

        </div>
      </div>
    </>
  );
}
