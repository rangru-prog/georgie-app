import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, onSnapshot } from 'firebase/firestore';
import { 
  Dog, 
  CheckCircle2, 
  Clock, 
  RefreshCw, 
  ChevronRight, 
  ChevronLeft, 
  Trophy, 
  Users, 
  Edit3, 
  Check, 
  Calendar as CalendarIcon,
  History,
  Sparkles,
  RotateCcw,
  UserCheck,
  Award,
  CalendarDays,
  Cloud,
  CloudOff,
  Loader2
} from 'lucide-react';

// אתחול שירותי הענן לסנכרון משפחתי בזמן אמת
const firebaseConfig = {
  apiKey: "AIzaSyBjW70syY9xSIM4heDpW67rLj2C7TGhdLA",
  authDomain: "georgie-walks.firebaseapp.com",
  projectId: "georgie-walks",
  storageBucket: "georgie-walks.firebasestorage.app",
  messagingSenderId: "400673558452",
  appId: "1:400673558452:web:ab2232c90990f369752ce1"
};

const app = firebaseConfig ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;
const appId = typeof __app_id !== 'undefined' ? __app_id : 'georgie-family-app';

// הגדרת 4 המשמרות היומיות הקבועות
const SHIFTS = [
  { id: 'morning', label: 'בוקר', time: '07:30', icon: '🌅', color: 'from-amber-400 to-orange-500' },
  { id: 'noon', label: 'צהריים', time: '13:30', icon: '☀️', color: 'from-sky-400 to-blue-500' },
  { id: 'afternoon', label: 'אחר הצהריים', time: '17:30', icon: '🌇', color: 'from-orange-400 to-rose-500' },
  { id: 'evening', label: 'ערב', time: '21:30', icon: '🌙', color: 'from-indigo-500 to-purple-600' }
];

// ערכת ברירת מחדל של 5 בני המשפחה: רן, עדי, רז, עידו, איתי
const DEFAULT_MEMBERS = [
  { id: 'm1', name: 'רן', emoji: '👨', bg: 'bg-blue-100 text-blue-800 border-blue-300', barColor: 'bg-blue-500' },
  { id: 'm2', name: 'עדי', emoji: '👩', bg: 'bg-rose-100 text-rose-800 border-rose-300', barColor: 'bg-rose-500' },
  { id: 'm3', name: 'רז', emoji: '👦', bg: 'bg-purple-100 text-purple-800 border-purple-300', barColor: 'bg-purple-500' },
  { id: 'm4', name: 'עידו', emoji: '🧑', bg: 'bg-emerald-100 text-emerald-800 border-emerald-300', barColor: 'bg-emerald-500' },
  { id: 'm5', name: 'איתי', emoji: '🧒', bg: 'bg-amber-100 text-amber-800 border-amber-300', barColor: 'bg-amber-500' }
];

// שיבוץ ברירת מחדל קבוע למשמרות היומיות: בוקר וצהריים - עדי (m2), אחה"צ - איתי (m5), ערב - עידו (m4)
const DEFAULT_SHIFT_SCHEDULE = {
  morning: 'm2',
  noon: 'm2',
  afternoon: 'm5',
  evening: 'm4'
};

const EMOJI_OPTIONS = ['👨', '👩', '👦', '🧑', '🧒', '👧', '🧔', '👱‍♀️', '🦸‍♂️', '🦸‍♀️', '🧑‍💻', '⚽'];

// פונקציית עזר לפורמט תאריך YYYY-MM-DD
const formatDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// פונקציית עזר לתצוגת תאריך בעברית
const formatHebrewDate = (date) => {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const key = formatDateKey(date);
  let prefix = '';
  if (key === formatDateKey(today)) prefix = 'היום, ';
  else if (key === formatDateKey(yesterday)) prefix = 'אתמול, ';
  else if (key === formatDateKey(tomorrow)) prefix = 'מחר, ';

  const formatted = date.toLocaleDateString('he-IL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });

  return `${prefix}${formatted}`;
};

export default function App() {
  // ניהול חיבור לענן וסנכרון בין מכשירים
  const [user, setUser] = useState(null);
  const [syncStatus, setSyncStatus] = useState('connecting'); // 'connecting' | 'synced' | 'offline'

  // ניהול מצב האפליקציה
  const [dogName, setDogName] = useState("ג'ורג'י");
  const [isEditingDog, setIsEditingDog] = useState(false);
  const [tempDogName, setTempDogName] = useState("ג'ורג'י");

  const [members, setMembers] = useState(DEFAULT_MEMBERS);
  const [defaultSchedule, setDefaultSchedule] = useState(DEFAULT_SHIFT_SCHEDULE);
  // המשתמש הנבחר במכשיר הספציפי נשמר בזיכרון המשתנה של הסשן הנוכחי
  const [activeUserId, setActiveUserId] = useState('m2');
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  
  // יומן ביצועים: מפתח בפורמט "YYYY-MM-DD_shiftId"
  const [completedWalks, setCompletedWalks] = useState({});
  // החלפות ידניות: מפתח בפורמט "YYYY-MM-DD_shiftId" -> memberId
  const [customAssignments, setCustomAssignments] = useState({});

  // ניווט בין לשוניות (היום / שבועי / צדק / המשפחה)
  const [activeTab, setActiveTab] = useState('schedule');

  // מודאלים והתראות
  const [logModalShift, setLogModalShift] = useState(null);
  const [logPee, setLogPee] = useState(true);
  const [logPoop, setLogPoop] = useState(false);
  const [swapModalShift, setSwapModalShift] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [resetConfirm, setResetConfirm] = useState(false);

  // 1. אימות מול הענן בעליית האפליקציה
  useEffect(() => {
    if (!auth) {
      setSyncStatus('offline');
      return;
    }

    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Auth error:', err);
        setSyncStatus('offline');
      }
    };

    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // 2. האזנה בזמן אמת למסמך המשפחתי המשותף בענן
  useEffect(() => {
    if (!user || !db) return;

    const familyDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'family_state', 'georgie_main');

    const unsubscribe = onSnapshot(
      familyDocRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          if (data.dogName) {
            setDogName(data.dogName);
            setTempDogName(data.dogName);
          }
          if (data.members && Array.isArray(data.members) && data.members.length === 5) {
            setMembers(data.members);
          }
          if (data.defaultSchedule) {
            setDefaultSchedule(data.defaultSchedule);
          }
          if (data.completedWalks) {
            setCompletedWalks(data.completedWalks);
          }
          if (data.customAssignments) {
            setCustomAssignments(data.customAssignments);
          }
        } else {
          // יצירת מסמך משפחתי ראשוני בענן בפעם הראשונה
          const todayKey = formatDateKey(new Date());
          const initialPayload = {
            dogName: "ג'ורג'י",
            members: DEFAULT_MEMBERS,
            defaultSchedule: DEFAULT_SHIFT_SCHEDULE,
            completedWalks: {
              [`${todayKey}_morning`]: {
                completedBy: 'm2',
                timestamp: '07:42',
                dateStr: todayKey,
                shiftLabel: 'בוקר',
                pee: true,
                poop: true
              }
            },
            customAssignments: {}
          };
          setDoc(familyDocRef, initialPayload).catch((e) =>
            console.error('Error initializing cloud state:', e)
          );
        }
        setSyncStatus('synced');
      },
      (error) => {
        console.error('Snapshot listener error:', error);
        setSyncStatus('offline');
      }
    );

    return () => unsubscribe();
  }, [user]);

  // פונקציית עזר לעדכון הנתונים המשותפים בענן (עם עדכון אופטימי מיידי במסך)
  const syncFamilyState = async (partialUpdate) => {
    if (!user || !db) return;
    try {
      const familyDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'family_state', 'georgie_main');
      await setDoc(familyDocRef, partialUpdate, { merge: true });
    } catch (e) {
      console.error('Failed to sync state to cloud:', e);
      showToast('שגיאת סנכרון מול הענן, בדוק חיבור אינטרנט');
    }
  };

  // הצגת הודעת Toast קצרה
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // שליפת התורן למשמרת: קודם בודק החלפה נקודתית לתאריך, ואם אין - מחזיר את ברירת המחדל הקבועה
  const getAssignedMemberForShift = (date, shiftIndex) => {
    const dateKey = formatDateKey(date);
    const shiftId = SHIFTS[shiftIndex].id;
    const customKey = `${dateKey}_${shiftId}`;

    if (customAssignments[customKey]) {
      const foundCustom = members.find((m) => m.id === customAssignments[customKey]);
      if (foundCustom) return { member: foundCustom, isSwapped: true };
    }

    const defaultMemberId = defaultSchedule[shiftId] || DEFAULT_SHIFT_SCHEDULE[shiftId];
    const foundDefault = members.find((m) => m.id === defaultMemberId) || members[0];
    return { member: foundDefault, isSwapped: false };
  };

  const activeUser = useMemo(
    () => members.find((m) => m.id === activeUserId) || members[0],
    [members, activeUserId]
  );

  // שינוי יום
  const changeDay = (delta) => {
    const next = new Date(selectedDate);
    next.setDate(selectedDate.getDate() + delta);
    setSelectedDate(next);
  };

  // פתיחת מודאל רישום הורדת כלב
  const openLogModal = (shift) => {
    setLogModalShift(shift);
    setLogPee(true);
    setLogPoop(false);
  };

  // אישור ביצוע הורדת כלב
  const confirmWalkLog = () => {
    if (!logModalShift) return;
    const dateKey = formatDateKey(selectedDate);
    const key = `${dateKey}_${logModalShift.id}`;
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const updated = {
      ...completedWalks,
      [key]: {
        completedBy: activeUser.id,
        timestamp: timeStr,
        dateStr: dateKey,
        shiftLabel: logModalShift.label,
        pee: logPee,
        poop: logPoop
      }
    };

    setCompletedWalks(updated);
    setLogModalShift(null);
    showToast(`כל הכבוד ${activeUser.name}! סיבוב ${logModalShift.label} של ${dogName} נרשם בהצלחה 🎉`);
    syncFamilyState({ completedWalks: updated });
  };

  // ביטול סימון ביצוע (אם נלחץ בטעות)
  const undoWalkLog = (shiftId) => {
    const dateKey = formatDateKey(selectedDate);
    const key = `${dateKey}_${shiftId}`;
    const updated = { ...completedWalks };
    delete updated[key];
    setCompletedWalks(updated);
    showToast('סימון המשמרת בוטל');
    syncFamilyState({ completedWalks: updated });
  };

  // החלפת תור עם בן משפחה אחר
  const handleSwapShift = (targetMemberId) => {
    if (!swapModalShift) return;
    const dateKey = formatDateKey(selectedDate);
    const key = `${dateKey}_${swapModalShift.id}`;
    const targetMember = members.find((m) => m.id === targetMemberId);

    const updatedAssignments = {
      ...customAssignments,
      [key]: targetMemberId
    };
    setCustomAssignments(updatedAssignments);
    setSwapModalShift(null);
    if (targetMember) {
      showToast(`משמרת ${swapModalShift.label} הועברה ל${targetMember.name} 🔄`);
    }
    syncFamilyState({ customAssignments: updatedAssignments });
  };

  // ביטול החלפה נקודתית וחזרה לברירת המחדל
  const clearCustomAssignment = (shiftId) => {
    const dateKey = formatDateKey(selectedDate);
    const key = `${dateKey}_${shiftId}`;
    const updatedAssignments = { ...customAssignments };
    delete updatedAssignments[key];
    setCustomAssignments(updatedAssignments);
    showToast('המשמרת הוחזרה לתורן הקבוע');
    syncFamilyState({ customAssignments: updatedAssignments });
  };

  // חישוב סטטיסטיקות וטבלת צדק
  const stats = useMemo(() => {
    const counts = {};
    members.forEach((m) => {
      counts[m.id] = 0;
    });

    const allLogs = Object.entries(completedWalks).map(([key, val]) => ({
      key,
      ...val
    }));

    allLogs.forEach((log) => {
      if (counts[log.completedBy] !== undefined) {
        counts[log.completedBy] += 1;
      }
    });

    const sortedMembers = [...members]
      .map((m) => ({
        ...m,
        count: counts[m.id] || 0
      }))
      .sort((a, b) => b.count - a.count);

    const maxCount = Math.max(...sortedMembers.map((m) => m.count), 1);
    const totalWalks = allLogs.length;

    // מיון היסטוריה מהחדש לישן
    const recentLogs = allLogs.sort((a, b) => b.key.localeCompare(a.key)).slice(0, 15);

    return { sortedMembers, maxCount, totalWalks, recentLogs };
  }, [completedWalks, members]);

  // סטטוס יומי להצגה בראש המסך
  const selectedDateKey = formatDateKey(selectedDate);
  const completedTodayCount = SHIFTS.filter(
    (s) => Boolean(completedWalks[`${selectedDateKey}_${s.id}`])
  ).length;

  // איפוס נתוני הדגמה
  const handleResetDemo = () => {
    const todayKey = formatDateKey(new Date());
    const initialWalks = {
      [`${todayKey}_morning`]: {
        completedBy: 'm2',
        timestamp: '07:42',
        dateStr: todayKey,
        shiftLabel: 'בוקר',
        pee: true,
        poop: true
      }
    };
    setDogName("ג'ורג'י");
    setTempDogName("ג'ורג'י");
    setMembers(DEFAULT_MEMBERS);
    setDefaultSchedule(DEFAULT_SHIFT_SCHEDULE);
    setActiveUserId('m2');
    setCustomAssignments({});
    setCompletedWalks(initialWalks);
    setResetConfirm(false);
    showToast("הנתונים אופסו ללוח הקבוע של ג'ורג'י");
    syncFamilyState({
      dogName: "ג'ורג'י",
      members: DEFAULT_MEMBERS,
      defaultSchedule: DEFAULT_SHIFT_SCHEDULE,
      customAssignments: {},
      completedWalks: initialWalks
    });
  };

  // חישוב 7 הימים הקרובים עבור תצוגת הלוח השבועי
  const upcomingWeekDays = useMemo(() => {
    const days = [];
    const base = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const shiftsInfo = SHIFTS.map((shift, sIdx) => {
        const { member, isSwapped } = getAssignedMemberForShift(d, sIdx);
        return { shift, member, isSwapped };
      });
      days.push({
        date: d,
        dateKey: formatDateKey(d),
        label: formatHebrewDate(d),
        shiftsInfo
      });
    }
    return days;
  }, [members, defaultSchedule, customAssignments]);

  // עדכון שם או אימוג'י של בן משפחה
  const updateMember = (id, field, value) => {
    const updatedMembers = members.map((m) => (m.id === id ? { ...m, [field]: value } : m));
    setMembers(updatedMembers);
    syncFamilyState({ members: updatedMembers });
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-800 font-sans pb-24 selection:bg-emerald-200">
      {/* הודעת Toast צפה */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 animate-bounce">
          <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
          <span className="text-sm font-medium leading-snug">{toastMessage}</span>
        </div>
      )}

      {/* כותרת ראשית (Header) */}
      <header className="bg-gradient-to-l from-emerald-600 via-teal-600 to-cyan-700 text-white shadow-lg rounded-b-3xl">
        <div className="max-w-lg mx-auto px-4 pt-5 pb-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-3xl shadow-inner border border-white/30">
                🐶
              </div>
              <div>
                <div className="flex items-center gap-2">
                  {isEditingDog ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={tempDogName}
                        onChange={(e) => setTempDogName(e.target.value)}
                        className="bg-white text-slate-900 px-2.5 py-1 rounded-lg text-lg font-bold w-32 focus:outline-none focus:ring-2 focus:ring-amber-400"
                        autoFocus
                      />
                      <button
                        onClick={() => {
                          if (tempDogName.trim()) {
                            const trimmed = tempDogName.trim();
                            setDogName(trimmed);
                            syncFamilyState({ dogName: trimmed });
                          }
                          setIsEditingDog(false);
                        }}
                        className="p-1.5 bg-amber-400 text-slate-900 rounded-lg hover:bg-amber-300"
                        aria-label="שמור שם כלב"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <h1 className="text-2xl font-extrabold tracking-tight">
                        הטיולים של {dogName}
                      </h1>
                      <button
                        onClick={() => {
                          setTempDogName(dogName);
                          setIsEditingDog(true);
                        }}
                        className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition"
                        title="ערוך שם הכלב"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <p className="text-emerald-100 text-xs">
                    בוקר וצהריים: עדי • אחה״צ: איתי • ערב: עידו
                  </p>
                </div>
              </div>
            </div>

            {/* מד התקדמות יומי + חיווי סנכרון ענן */}
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <div className="bg-white/15 backdrop-blur-md border border-white/25 rounded-2xl px-3 py-1.5 text-center">
                <div className="text-[11px] text-emerald-100">הושלמו</div>
                <div className="text-base font-black leading-tight">
                  {completedTodayCount}/4
                </div>
              </div>
              <div className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-black/20 text-emerald-50">
                {syncStatus === 'synced' && (
                  <>
                    <Cloud className="w-3 h-3 text-emerald-300" />
                    <span>מסונכרן</span>
                  </>
                )}
                {syncStatus === 'connecting' && (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin text-amber-300" />
                    <span>מתחבר...</span>
                  </>
                )}
                {syncStatus === 'offline' && (
                  <>
                    <CloudOff className="w-3 h-3 text-rose-300" />
                    <span>מקומי</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* בורר משתמש פעיל ("מי משתמש כרגע באפליקציה?") */}
          <div className="mt-5 bg-black/15 backdrop-blur-sm rounded-2xl p-3 border border-white/15">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-emerald-50 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                מי מחובר כרגע? (לחיצה להחלפה)
              </span>
              <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full font-semibold">
                {activeUser.emoji} {activeUser.name}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {members.map((member) => {
                const isActive = member.id === activeUserId;
                return (
                  <button
                    key={member.id}
                    onClick={() => setActiveUserId(member.id)}
                    className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl transition-all ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-md scale-[1.03] font-bold ring-2 ring-amber-300'
                        : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    <span className="text-xl leading-none mb-1">{member.emoji}</span>
                    <span className="text-xs truncate w-full text-center px-0.5">
                      {member.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* תוכן ראשי */}
      <main className="max-w-lg mx-auto px-4 mt-4">
        {/* לשונית 1: לוח תורנויות יומי */}
        {activeTab === 'schedule' && (
          <div className="space-y-4">
            {/* ניווט תאריכים */}
            <div className="bg-white rounded-2xl p-3 shadow-sm border border-slate-200/80 flex items-center justify-between">
              <button
                onClick={() => changeDay(-1)}
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95 transition"
                aria-label="יום קודם"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              <div className="text-center">
                <div className="font-bold text-slate-800 text-base flex items-center justify-center gap-1.5">
                  <CalendarIcon className="w-4 h-4 text-emerald-600" />
                  <span>{formatHebrewDate(selectedDate)}</span>
                </div>
                {formatDateKey(selectedDate) !== formatDateKey(new Date()) && (
                  <button
                    onClick={() => setSelectedDate(new Date())}
                    className="text-xs text-emerald-600 font-semibold hover:underline mt-0.5"
                  >
                    חזרה להיום
                  </button>
                )}
              </div>

              <button
                onClick={() => changeDay(1)}
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 active:scale-95 transition"
                aria-label="יום הבא"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>

            {/* רשימת 4 המשמרות */}
            <div className="space-y-3">
              {SHIFTS.map((shift, idx) => {
                const { member: assignedMember, isSwapped } = getAssignedMemberForShift(selectedDate, idx);
                const logKey = `${selectedDateKey}_${shift.id}`;
                const logData = completedWalks[logKey];
                const isDone = Boolean(logData);
                const completedByMember = isDone
                  ? members.find((m) => m.id === logData.completedBy)
                  : null;
                const isAssignedToMe = assignedMember?.id === activeUser.id;

                return (
                  <div
                    key={shift.id}
                    className={`rounded-2xl border transition-all overflow-hidden ${
                      isDone
                        ? 'bg-emerald-50/60 border-emerald-200 shadow-sm'
                        : isAssignedToMe
                        ? 'bg-white border-amber-300 shadow-md ring-1 ring-amber-200'
                        : 'bg-white border-slate-200/90 shadow-sm'
                    }`}
                  >
                    <div className="p-4">
                      {/* שורה עליונה: פרטי משמרת וסטטוס */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${shift.color} text-white flex items-center justify-center text-xl shadow-sm`}
                          >
                            {shift.icon}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-bold text-slate-900 text-base">
                                {shift.label}
                              </h3>
                              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                                {shift.time}
                              </span>
                            </div>

                            {/* מי משובץ */}
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
                              <span className="text-slate-500 text-xs">תורן:</span>
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${assignedMember.bg}`}
                              >
                                <span>{assignedMember.emoji}</span>
                                <span>{assignedMember.name}</span>
                              </span>
                              {isSwapped && (
                                <button
                                  onClick={() => clearCustomAssignment(shift.id)}
                                  title="לחץ להחזרה לתורן הקבוע"
                                  className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full hover:bg-indigo-100 transition"
                                >
                                  הוחלף ↺
                                </button>
                              )}
                              {isAssignedToMe && !isDone && (
                                <span className="text-[11px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                                  התור שלך!
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* תג סטטוס */}
                        {isDone ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                            <CheckCircle2 className="w-4 h-4" />
                            בוצע
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                            <Clock className="w-3.5 h-3.5" />
                            ממתין
                          </span>
                        )}
                      </div>

                      {/* פירוט ביצוע או כפתורי פעולה */}
                      {isDone ? (
                        <div className="mt-3 pt-3 border-t border-emerald-200/70 flex items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2 text-emerald-900">
                            <span>
                              בוצע ע״י{' '}
                              <strong>
                                {completedByMember
                                  ? `${completedByMember.name} ${completedByMember.emoji}`
                                  : 'בן משפחה'}
                              </strong>{' '}
                              בשעה {logData.timestamp}
                            </span>
                            <div className="flex items-center gap-1">
                              {logData.pee && (
                                <span className="bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full font-medium">
                                  💧 פיפי
                                </span>
                              )}
                              {logData.poop && (
                                <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-medium">
                                  💩 קקי
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={() => undoWalkLog(shift.id)}
                            className="text-slate-400 hover:text-rose-600 underline shrink-0 py-1 px-1"
                          >
                            ביטול
                          </button>
                        </div>
                      ) : (
                        <div className="mt-4 grid grid-cols-5 gap-2">
                          <button
                            onClick={() => openLogModal(shift)}
                            className="col-span-3 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-bold py-2.5 px-3 rounded-xl shadow-sm flex items-center justify-center gap-2 text-sm transition"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>הורדתי את {dogName}!</span>
                          </button>

                          <button
                            onClick={() => setSwapModalShift(shift)}
                            className="col-span-2 bg-slate-100 hover:bg-slate-200 active:scale-[0.98] text-slate-700 font-semibold py-2.5 px-2 rounded-xl flex items-center justify-center gap-1.5 text-xs transition"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>החלף תור</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* לשונית 2: לוח שבועי (7 ימים קרובים) */}
        {activeTab === 'weekly' && (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80">
              <div className="flex items-center gap-2 mb-1">
                <CalendarDays className="w-5 h-5 text-emerald-600" />
                <h2 className="font-bold text-slate-900 text-base">
                  לוח תורנות שבועי • {dogName}
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                לוח קבוע ל-7 הימים הקרובים כולל החלפות נקודתיות (לחיצה על יום פותחת אותו לדיווח)
              </p>
            </div>

            {upcomingWeekDays.map((dayItem) => {
              const isToday = dayItem.dateKey === formatDateKey(new Date());
              return (
                <div
                  key={dayItem.dateKey}
                  onClick={() => {
                    setSelectedDate(dayItem.date);
                    setActiveTab('schedule');
                  }}
                  className={`bg-white rounded-2xl p-3.5 border shadow-sm cursor-pointer transition hover:border-emerald-400 ${
                    isToday ? 'border-emerald-400 ring-1 ring-emerald-200' : 'border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-100">
                    <span className="font-bold text-sm text-slate-800">
                      {dayItem.label}
                    </span>
                    {isToday && (
                      <span className="text-[11px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-semibold">
                        היום
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {dayItem.shiftsInfo.map(({ shift, member, isSwapped }) => {
                      const isDone = Boolean(completedWalks[`${dayItem.dateKey}_${shift.id}`]);
                      return (
                        <div
                          key={shift.id}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs border ${
                            isDone
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : isSwapped
                              ? 'bg-indigo-50/70 border-indigo-200 text-indigo-950'
                              : 'bg-slate-50 border-slate-200/70 text-slate-700'
                          }`}
                        >
                          <span className="text-slate-500 font-medium">
                            {shift.icon} {shift.label}
                          </span>
                          <span className="font-bold flex items-center gap-1">
                            <span>{member.emoji}</span>
                            <span>{member.name}</span>
                            {isSwapped && !isDone && <span className="text-[10px] text-indigo-600">🔄</span>}
                            {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* לשונית 3: טבלת צדק והיסטוריה */}
        {activeTab === 'stats' && (
          <div className="space-y-4">
            {/* כרטיס דירוג משפחתי */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-amber-100 text-amber-600 rounded-xl">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900 text-base">טבלת צדק משפחתית</h2>
                    <p className="text-xs text-slate-500">סה״כ {stats.totalWalks} טיולים נרשמו</p>
                  </div>
                </div>
                <Award className="w-6 h-6 text-amber-400" />
              </div>

              <div className="space-y-3.5">
                {stats.sortedMembers.map((member, index) => {
                  const pct = Math.round((member.count / stats.maxCount) * 100);
                  return (
                    <div key={member.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <span className="w-5 text-xs font-bold text-slate-400">
                            #{index + 1}
                          </span>
                          <span className="text-lg">{member.emoji}</span>
                          <span className="font-bold text-slate-800">{member.name}</span>
                        </div>
                        <span className="font-extrabold text-slate-700">
                          {member.count} סיבובים
                        </span>
                      </div>

                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${member.barColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* יומן היסטוריית טיולים אחרונים */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80">
              <div className="flex items-center gap-2 mb-3">
                <History className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-base">היסטוריית סיבובים אחרונים</h3>
              </div>

              {stats.recentLogs.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  עדיין לא נרשמו סיבובים בהיסטוריה.
                </p>
              ) : (
                <div className="space-y-2">
                  {stats.recentLogs.map((log) => {
                    const performer = members.find((m) => m.id === log.completedBy);
                    return (
                      <div
                        key={log.key}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{performer ? performer.emoji : '🐶'}</span>
                          <div>
                            <div className="font-bold text-slate-800">
                              {performer ? performer.name : 'בן משפחה'} • משמרת {log.shiftLabel}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {log.dateStr} בשעה {log.timestamp}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          {log.pee && (
                            <span className="bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full font-medium">
                              💧
                            </span>
                          )}
                          {log.poop && (
                            <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-medium">
                              💩
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* לשונית 4: ניהול בני משפחה, לוח קבוע והגדרות */}
        {activeTab === 'family' && (
          <div className="space-y-4">
            {/* הגדרת הלוח הקבוע (Default Schedule) */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="w-5 h-5 text-emerald-600" />
                  <h2 className="font-bold text-slate-900 text-base">לוח קבוע (ברירת מחדל)</h2>
                </div>
                <button
                  onClick={() => {
                    setDefaultSchedule(DEFAULT_SHIFT_SCHEDULE);
                    syncFamilyState({ defaultSchedule: DEFAULT_SHIFT_SCHEDULE });
                    showToast('הלוח הקבוע שוחזר לברירת המחדל (עדי, עדי, איתי, עידו)');
                  }}
                  className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg transition"
                >
                  שחזר ברירת מחדל
                </button>
              </div>
              <p className="text-xs text-slate-500 mb-3">
                קביעת התורן הקבוע לכל משמרת ביום (ניתן תמיד להחליף נקודתית בלוח היומי):
              </p>

              <div className="space-y-2.5">
                {SHIFTS.map((shift) => {
                  const selectedId = defaultSchedule[shift.id] || DEFAULT_SHIFT_SCHEDULE[shift.id];
                  return (
                    <div
                      key={shift.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-lg">{shift.icon}</span>
                        <div>
                          <div className="text-sm font-bold text-slate-800">{shift.label}</div>
                          <div className="text-[11px] text-slate-400">{shift.time}</div>
                        </div>
                      </div>

                      <select
                        value={selectedId}
                        onChange={(e) => {
                          const newMemberId = e.target.value;
                          const updatedSchedule = {
                            ...defaultSchedule,
                            [shift.id]: newMemberId
                          };
                          setDefaultSchedule(updatedSchedule);
                          syncFamilyState({ defaultSchedule: updatedSchedule });
                          const m = members.find((item) => item.id === newMemberId);
                          if (m) showToast(`תורן קבוע למשמרת ${shift.label}: ${m.name}`);
                        }}
                        className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.emoji} {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ניהול 5 בני המשפחה */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80">
              <div className="flex items-center gap-2 mb-1">
                <Users className="w-5 h-5 text-emerald-600" />
                <h2 className="font-bold text-slate-900 text-base">5 בני המשפחה</h2>
              </div>
              <p className="text-xs text-slate-500 mb-4">
                רן, עדי, רז, עידו ואיתי — כולם יכולים להחליף תורות ולקבל קרדיט בטבלת הצדק.
              </p>

              <div className="space-y-3">
                {members.map((member, idx) => {
                  const isEditing = editingMemberId === member.id;
                  return (
                    <div
                      key={member.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 flex-1">
                          <span className="text-xs font-bold text-slate-400 w-4">
                            {idx + 1}.
                          </span>
                          <span className="text-2xl">{member.emoji}</span>
                          {isEditing ? (
                            <input
                              type="text"
                              value={member.name}
                              onChange={(e) => updateMember(member.id, 'name', e.target.value)}
                              className="bg-white border border-emerald-400 rounded-lg px-2.5 py-1 text-sm font-bold text-slate-900 w-full max-w-[160px] focus:outline-none"
                              autoFocus
                            />
                          ) : (
                            <span className="font-bold text-slate-800 text-sm">
                              {member.name}
                            </span>
                          )}
                        </div>

                        <button
                          onClick={() =>
                            setEditingMemberId(isEditing ? null : member.id)
                          }
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                            isEditing
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {isEditing ? 'סיום' : 'ערוך'}
                        </button>
                      </div>

                      {isEditing && (
                        <div className="mt-3 pt-2.5 border-t border-slate-200">
                          <div className="text-xs text-slate-500 mb-1.5">בחירת דמות:</div>
                          <div className="flex flex-wrap gap-1.5">
                            {EMOJI_OPTIONS.map((em) => (
                              <button
                                key={em}
                                onClick={() => updateMember(member.id, 'emoji', em)}
                                className={`w-9 h-9 rounded-lg text-lg flex items-center justify-center border ${
                                  member.emoji === em
                                    ? 'bg-emerald-100 border-emerald-500 scale-105'
                                    : 'bg-white border-slate-200'
                                }`}
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* כפתור איפוס נתוני הדגמה */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200/80">
              <h3 className="font-bold text-slate-800 text-sm mb-1">איפוס נתונים</h3>
              <p className="text-xs text-slate-500 mb-3">
                מחזיר את שמות בני המשפחה, שם הכלב והיסטוריית הטיולים למצב ההתחלתי.
              </p>

              {!resetConfirm ? (
                <button
                  onClick={() => setResetConfirm(true)}
                  className="w-full py-2.5 px-4 rounded-xl border border-rose-200 text-rose-600 bg-rose-50 hover:bg-rose-100 font-semibold text-xs flex items-center justify-center gap-2 transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>איפוס לנתוני הדגמה</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleResetDemo}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-700"
                  >
                    כן, אפס הכל
                  </button>
                  <button
                    onClick={() => setResetConfirm(false)}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-slate-100 text-slate-700 font-semibold text-xs hover:bg-slate-200"
                  >
                    ביטול
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* מודאל אישור הורדת כלב + סימון צרכים */}
      {logModalShift && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-5 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-2xl">
                🐶
              </div>
              <div>
                <h3 className="font-extrabold text-lg text-slate-900">
                  דיווח סיבוב {logModalShift.label}
                </h3>
                <p className="text-xs text-slate-500">
                  נרשם על שם: <strong>{activeUser.name} {activeUser.emoji}</strong>
                </p>
              </div>
            </div>

            <div className="my-4">
              <p className="text-xs font-semibold text-slate-600 mb-2">
                מה {dogName} עשה בסיבוב? (אופציונלי)
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setLogPee(!logPee)}
                  className={`py-3 px-4 rounded-2xl border-2 font-bold text-sm flex items-center justify-center gap-2 transition ${
                    logPee
                      ? 'border-sky-500 bg-sky-50 text-sky-900'
                      : 'border-slate-200 bg-white text-slate-500'
                  }`}
                >
                  <span className="text-xl">💧</span>
                  <span>פיפי</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLogPoop(!logPoop)}
                  className={`py-3 px-4 rounded-2xl border-2 font-bold text-sm flex items-center justify-center gap-2 transition ${
                    logPoop
                      ? 'border-amber-500 bg-amber-50 text-amber-900'
                      : 'border-slate-200 bg-white text-slate-500'
                  }`}
                >
                  <span className="text-xl">💩</span>
                  <span>קקי</span>
                </button>
              </div>
            </div>

            <div className="flex gap-2.5 mt-5">
              <button
                onClick={confirmWalkLog}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow-md text-sm transition"
              >
                אישור ושמירה
              </button>
              <button
                onClick={() => setLogModalShift(null)}
                className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition"
              >
                ביטול
              </button>
            </div>
          </div>
        </div>
      )}

      {/* מודאל החלפת תור */}
      {swapModalShift && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-5 shadow-2xl">
            <h3 className="font-extrabold text-lg text-slate-900 mb-1">
              החלפת תור • משמרת {swapModalShift.label}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              בחר/י מי מבני המשפחה ייקח את הסיבוב הזה במקום התורן הנוכחי:
            </p>

            <div className="space-y-2">
              {members.map((member) => (
                <button
                  key={member.id}
                  onClick={() => handleSwapShift(member.id)}
                  className="w-full p-3 rounded-2xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 flex items-center justify-between transition"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{member.emoji}</span>
                    <span className="font-bold text-slate-800 text-sm">{member.name}</span>
                  </div>
                  <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg">
                    שבץ למשמרת
                  </span>
                </button>
              ))}
            </div>

            <button
              onClick={() => setSwapModalShift(null)}
              className="w-full mt-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm"
            >
              סגור
            </button>
          </div>
        </div>
      )}

      {/* סרגל ניווט תחתון (Mobile Bottom Nav) */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg">
        <div className="max-w-lg mx-auto grid grid-cols-4 h-16">
          <button
            onClick={() => setActiveTab('schedule')}
            className={`flex flex-col items-center justify-center gap-1 transition ${
              activeTab === 'schedule'
                ? 'text-emerald-600 font-bold'
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Dog className="w-5 h-5" />
            <span className="text-xs">היום</span>
          </button>

          <button
            onClick={() => setActiveTab('weekly')}
            className={`flex flex-col items-center justify-center gap-1 transition ${
              activeTab === 'weekly'
                ? 'text-emerald-600 font-bold'
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <CalendarDays className="w-5 h-5" />
            <span className="text-xs">שבועי</span>
          </button>

          <button
            onClick={() => setActiveTab('stats')}
            className={`flex flex-col items-center justify-center gap-1 transition ${
              activeTab === 'stats'
                ? 'text-emerald-600 font-bold'
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Trophy className="w-5 h-5" />
            <span className="text-xs">צדק</span>
          </button>

          <button
            onClick={() => setActiveTab('family')}
            className={`flex flex-col items-center justify-center gap-1 transition ${
              activeTab === 'family'
                ? 'text-emerald-600 font-bold'
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Users className="w-5 h-5" />
            <span className="text-xs">המשפחה</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
