"use client";

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
);

export default function Trials() {
  const router = useRouter();
  const [trials, setTrials] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [isMaster, setIsMaster] = useState(false);

  const [rawMessage, setRawMessage] = useState('');
  const [studentInfo, setStudentInfo] = useState(''); 
  const [subjects, setSubjects] = useState(''); 
  const [studentTime, setStudentTime] = useState(''); 
  const [localTime, setLocalTime] = useState(''); 
  const [teacherId, setTeacherId] = useState('');
  const [trialDate, setTrialDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatedMessages, setGeneratedMessages] = useState<any>(null);

  const [subscribingTrial, setSubscribingTrial] = useState<any>(null);
  const [sessionsCount, setSessionsCount] = useState('');
  const [sessionDuration, setSessionDuration] = useState('30');
  const [hourlyRate, setHourlyRate] = useState('');
  const [subscriptionDate, setSubscriptionDate] = useState(new Date().toISOString().split('T')[0]);
  const [accountMessage, setAccountMessage] = useState('');

  useEffect(() => {
    checkUserRole();
    fetchTeachers();
    fetchTrials();
  }, []);

  const checkUserRole = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      if (data && data.role === 'master') setIsMaster(true);
    }
  };

  const fetchTeachers = async () => {
    const { data } = await supabase.from('teachers').select('id, full_name').eq('is_active', true);
    if (data) setTeachers(data);
  };

  const fetchTrials = async () => {
    const { data } = await supabase.from('trials').select('*, teachers(full_name)').order('created_at', { ascending: false });
    if (data) setTrials(data);
  };

  // 🧠 الذكاء الاصطناعي الحقيقي (محدث ومحصن)
  const handleSmartParse = async () => {
    if (!rawMessage) return alert("يرجى لصق رسالة الترايل أولاً!");
    
    const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
    if (!apiKey) return alert("مفتاح الذكاء الاصطناعي مفقود! تأكد من إضافته في Vercel.");

    setLoading(true);
    
    try {
      const prompt = `
        أنت مساعد ذكي لأكاديمية تعليمية. قم بتحليل رسالة الواتساب التالية واستخرج منها البيانات المطلوبة بدقة.
        أعد النتيجة بصيغة JSON فقط، بدون أي نصوص إضافية، بحيث تحتوي على هذه المفاتيح:
        - "studentInfo": أسماء الطلاب وأعمارهم (مثال: Ilsa 10, Zaviyar 7).
        - "subjects": المادة أو المواد المطلوبة (مثال: قرآن وعربي وإسلاميات).
        - "studentTime": موعد الحصة بتوقيت الطالب (مثال: 4 pm).
        - "localTime": موعد الحصة بتوقيتنا/بتوقيت مصر (مثال: 12 صباحا).
        - "teacherName": اسم المعلم أو المعلمة المذكور في الرسالة. إذا لم يُذكر، اتركه فارغاً.

        نص الرسالة:
        ${rawMessage}
      `;

      const response = await fetch(`[https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=$](https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=$){apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" } // تم تصحيح الصيغة هنا
        })
      });

      const data = await response.json();

      // إذا رفض جوجل الطلب لأي سبب، نعرض السبب الحقيقي
      if (!response.ok) {
        throw new Error(data.error?.message || "خطأ غير معروف من خوادم جوجل.");
      }

      let extractedText = data.candidates[0].content.parts[0].text;
      
      // 🧹 منظف ذكي: يزيل أي علامات زائدة يضعها الذكاء الاصطناعي أحياناً حول الكود
      extractedText = extractedText.replace(/
