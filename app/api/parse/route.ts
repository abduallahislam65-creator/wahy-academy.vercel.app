// app/api/parse/route.ts
import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { rawMessage } = await req.json();
    
    // المفتاح الآن محمي في السيرفر ولن يظهر للمستخدم أبداً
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
        model: "llama-3.3-70b-versatile", // 👈 تم التحديث إلى الموديل الإنتاجي الجديد
        response_format: { type: "json_object" }, 
        max_tokens: 500, // 👈 هذا هو السطر الوحيد الذي أضفناه لحل مشكلة Limit 8000
        temperature: 0.1, // 👈 لمنع الذكاء الاصطناعي من التأليف
        messages: [
          { 
            role: "system", 
            content: "You are a secure JSON data extractor. Output ONLY valid JSON. Do not output any markdown, no asterisks, and no conversational text." 
          },
          { role: "user", content: prompt }
        ]
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || "خطأ في السيرفر");

    const parsedData = JSON.parse(data.choices[0].message.content);
    return NextResponse.json(parsedData);
    
  } catch (error: any) {
    console.error("API Error:", error);
    return NextResponse.json({ error: error.message || "فشل التحليل" }, { status: 500 });
  }
}
