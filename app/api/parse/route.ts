import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { rawMessage } = await req.json();
    
    // المفتاح محمي في السيرفر ولن يظهر للمستخدم أبداً
    const apiKey = process.env.NEXT_PUBLIC_GROQ_API_KEY || process.env.GROQ_API_KEY;
    
    if (!apiKey) {
      return NextResponse.json({ error: "مفتاح الذكاء الاصطناعي مفقود من الخادم" }, { status: 500 });
    }

    const prompt = `استخرج البيانات التالية بصيغة JSON فقط:
    - "studentInfo": أسماء الطلاب وأعمارهم.
    - "subjects": المادة المطلوبة.
    - "trialDay": اليوم (اليوم، غدًا، السبت، الأحد...).
    - "studentTime": موعد الحصة بتوقيت الطالب.
    - "localTime": موعد الحصة بتوقيتنا.
    - "teacherName": اسم المعلم.
    نص الرسالة: ${rawMessage}`;

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b", 
        // 👈 قمنا بحذف response_format الذي كان يسبب خطأ الحظر من Groq
        max_tokens: 500,
        temperature: 0.1,
        messages: [
          { 
            role: "system", 
            content: "You are a data extractor. Output ONLY valid JSON starting with { and ending with }. Do not output any markdown, no asterisks, and no conversational text." 
          },
          { role: "user", content: prompt }
        ]
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || "خطأ في السيرفر");

    const content = data.choices[0].message.content;
    
    // 👈 محرك استخراج آمن: يبحث عن أول قوس { وآخر قوس } ويتجاهل أي ثرثرة خارجها
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("لم يتمكن الموديل من صياغة البيانات بشكل صحيح.");
    
    const parsedData = JSON.parse(jsonMatch[0]);
    return NextResponse.json(parsedData);
    
  } catch (error: any) {
    console.error("API Error:", error);
    return NextResponse.json({ error: error.message || "فشل التحليل" }, { status: 500 });
  }
}
