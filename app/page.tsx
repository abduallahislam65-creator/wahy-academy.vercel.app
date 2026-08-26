"use client";

export default function Home() {
  return (
    <>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
        .font-cairo { font-family: 'Cairo', sans-serif; }
        
        /* تأثير الجدار الفخم المأخوذ من تصميم اللوجو الأصلي */
        .bg-royal-wall {
          background-color: #12151c;
          background-image: repeating-linear-gradient(
            to right,
            transparent,
            transparent 80px,
            rgba(255, 255, 255, 0.015) 80px,
            rgba(255, 255, 255, 0.015) 81px
          ), radial-gradient(circle at center top, #1a1f29 0%, #0a0c10 100%);
        }
      `}} />
      
      <div className="min-h-screen bg-royal-wall flex flex-col items-center justify-center p-6 font-cairo" dir="rtl">
        <div className="w-full max-w-lg space-y-6 text-center">
          
          {/* اللوجو الأصلي */}
          <div className="flex justify-center z-10 relative">
            <img 
              src="/Logo.png" 
              alt="لوجو أكاديمية وحي" 
              className="w-48 md:w-56 h-auto drop-shadow-[0_15px_25px_rgba(0,0,0,0.6)]"
            />
          </div>

          {/* اسم الأكاديمية الصافي */}
          <h1 className="mt-[-30px] text-3xl md:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-[#C5A059] via-[#F3E5AB] to-[#C5A059] text-transparent bg-clip-text drop-shadow-md">
            أكاديمية وحي
          </h1>

          {/* لوحة إعلانات وتعاميم الإدارة (المساحة المستغلة بذكاء) */}
          <div className="bg-[#161a22]/95 border border-[#C5A059]/30 rounded-2xl p-6 shadow-2xl space-y-4 backdrop-blur-md text-right relative overflow-hidden">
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

          {/* زر تسجيل الدخول الملكي */}
          <div>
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
