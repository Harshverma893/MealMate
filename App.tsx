import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import * as SQLite from 'expo-sqlite';

type Dish = {
  id: number;
  name: string;
  category: string;
  estimated_minutes: number;
  ingredients: string;
};
type Log = {
  id: number;
  dish_id: number;
  dish_name: string;
  cooked_at: string;
  duration_minutes: number;
};
type Tab = 'Tonight' | 'History' | 'Dishes' | 'Insights';

const dbPromise = SQLite.openDatabaseAsync('mealmate.db');
function suggestedWindowForNow() {
  const hour = new Date().getHours();
  if (hour >= 21) return 30;
  if (hour >= 20) return 45;
  if (hour >= 19) return 60;
  if (hour >= 18) return 90;
  return 120;
}
const COLORS = {
  bg: '#F7F8F4', card: '#FFFFFF', ink: '#1F2A24', muted: '#778179',
  green: '#285B43', greenLight: '#E7F0E8', line: '#E8ECE6', orange: '#D97736',
};

const STARTER_DISHES = [
  ['Khichdi', 'Rice', 60, 'Rice, moong dal, turmeric, cumin'],
  ['Tehri', 'Rice', 60, 'Rice, potato, peas, onion, tomato, spices'],
  ['Gobhi Sabji + Rice', 'Sabji & rice', 120, 'Cauliflower, potato, onion, tomato, rice'],
  ['Chilla', 'Breakfast / light dinner', 120, 'Besan or moong dal, onion, tomato, spices'],
  ['Bread Pizza', 'Quick meal', 120, 'Bread, pizza sauce, capsicum, onion, cheese'],
  ['Fried Rice', 'Rice', 60, 'Rice, vegetables, soy sauce, pepper'],
  ['Dal Fry + Rice', 'Dal & rice', 60, 'Toor/moong dal, onion, tomato, garlic, rice'],
  ['Soya Bean Sabji + Rice', 'Sabji & rice', 120, 'Soya chunks, onion, tomato, spices, rice'],
  ['Aloo Sabji + Rice', 'Sabji & rice', 90, 'Potato, tomato, cumin, spices, rice'],
  ['Methi Paratha', 'Paratha', 60, 'Wheat flour, methi, spices, curd'],
  ['Veg Upma', 'Quick meal', 30, 'Suji, onion, vegetables, curry leaves'],
  ['Aloo Paratha', 'Paratha', 45, 'Wheat flour, potato, coriander, spices'],
  ['Paneer Sabji', 'Paneer', 45, 'Paneer, onion, tomato, spices'],
  ['Paneer Bhurji', 'Paneer', 30, 'Paneer, onion, tomato, capsicum'],
  ['Aloo Chokha', 'Bihari', 30, 'Potato, mustard oil, onion, green chilli'],
  ['Baingan Bharta', 'Sabji', 45, 'Brinjal, onion, tomato, garlic'],
  ['Aloo Matar', 'Sabji', 40, 'Potato, peas, onion, tomato'],
  ['Rajma Chawal', 'Dal & rice', 90, 'Rajma, onion, tomato, rice'],
  ['Chole Chawal', 'Dal & rice', 75, 'Chickpeas, onion, tomato, chole masala, rice'],
  ['Jeera Rice + Dal Tadka', 'Dal & rice', 40, 'Rice, dal, cumin, garlic'],
  ['Sev Tamatar + Roti', 'Sabji', 30, 'Sev, tomato, onion, spices, wheat flour'],
  ['Matar Paneer', 'Paneer', 45, 'Paneer, peas, onion, tomato'],
  ['Baingan Aloo', 'Sabji', 40, 'Brinjal, potato, onion, spices'],
  ['Sattu Paratha', 'Paratha', 45, 'Wheat flour, sattu, onion, pickle spices'],
];

function dateKey(value: string | Date) {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function prettyDate(value: string) {
  const d = new Date(value);
  const today = dateKey(new Date());
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  if (dateKey(d) === today) return 'Today';
  if (dateKey(d) === dateKey(yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
}
function relativeLastCooked(value?: string) {
  if (!value) return 'Not cooked yet';
  return `Last cooked ${prettyDate(value).toLowerCase()}`;
}
function formatMinutes(value: number) {
  if (value < 60) return `${value} min`;
  const h = Math.floor(value / 60); const m = value % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}
function startOfWeek(date = new Date()) {
  const d = new Date(date); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); d.setHours(0, 0, 0, 0); return d;
}

export default function App() {
  const [db, setDb] = useState<SQLite.SQLiteDatabase | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('Tonight');
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [availableMinutes, setAvailableMinutes] = useState(suggestedWindowForNow);
  const [finishBy, setFinishBy] = useState('');
  const [activeDish, setActiveDish] = useState<Dish | null>(null);
  const [activeStartedAt, setActiveStartedAt] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [modal, setModal] = useState<'add' | 'manual' | null>(null);
  const [selectedDish, setSelectedDish] = useState<Dish | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState('North Indian');
  const [dishEstimate, setDishEstimate] = useState('45');
  const [dishIngredients, setDishIngredients] = useState('');
  const [manualMinutes, setManualMinutes] = useState('');
  const [search, setSearch] = useState('');

  const refresh = useCallback(async (database: SQLite.SQLiteDatabase) => {
    const allDishes = await database.getAllAsync<Dish>('SELECT * FROM dishes ORDER BY name COLLATE NOCASE');
    const allLogs = await database.getAllAsync<Log>(
      `SELECT cooking_logs.id, cooking_logs.dish_id, dishes.name AS dish_name, cooking_logs.cooked_at, cooking_logs.duration_minutes
       FROM cooking_logs JOIN dishes ON dishes.id = cooking_logs.dish_id
       ORDER BY cooking_logs.cooked_at DESC`
    );
    setDishes(allDishes); setLogs(allLogs);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const database = await dbPromise;
      await database.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS dishes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          category TEXT NOT NULL DEFAULT 'Other',
          estimated_minutes INTEGER NOT NULL DEFAULT 45,
          ingredients TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS cooking_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          dish_id INTEGER NOT NULL,
          cooked_at TEXT NOT NULL,
          duration_minutes INTEGER NOT NULL,
          FOREIGN KEY(dish_id) REFERENCES dishes(id)
        );
        CREATE TABLE IF NOT EXISTS app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      `);
      const count = await database.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM dishes');
      if (!count?.count) {
        for (const item of STARTER_DISHES) {
          await database.runAsync('INSERT OR IGNORE INTO dishes (name, category, estimated_minutes, ingredients) VALUES (?, ?, ?, ?)', item as [string, string, number, string]);
        }
      }
      const saved = await database.getFirstAsync<{ value: string }>("SELECT value FROM app_state WHERE key = 'active_session'");
      if (mounted) {
        setDb(database);
        if (saved?.value) {
          try {
            const session = JSON.parse(saved.value) as { dishId: number; startedAt: string };
            const dish = await database.getFirstAsync<Dish>('SELECT * FROM dishes WHERE id = ?', session.dishId);
            if (dish) { setActiveDish(dish); setActiveStartedAt(session.startedAt); }
          } catch { /* ignore invalid saved session */ }
        }
        await refresh(database);
        setReady(true);
      }
    })().catch(error => Alert.alert('Database error', String(error)));
    return () => { mounted = false; };
  }, [refresh]);

  useEffect(() => {
    if (!activeStartedAt) { setElapsed(0); return; }
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - new Date(activeStartedAt).getTime()) / 1000)));
    update(); const id = setInterval(update, 1000); return () => clearInterval(id);
  }, [activeStartedAt]);

  const stats = useMemo(() => {
    const map = new Map<number, { average: number; count: number; last: string; fastest: number; latestDuration: number }>();
    for (const log of logs) {
      const current = map.get(log.dish_id);
      if (!current) map.set(log.dish_id, { average: log.duration_minutes, count: 1, last: log.cooked_at, fastest: log.duration_minutes, latestDuration: log.duration_minutes });
      else {
        current.average = ((current.average * current.count) + log.duration_minutes) / (current.count + 1);
        current.count += 1; current.fastest = Math.min(current.fastest, log.duration_minutes);
      }
    }
    return map;
  }, [logs]);

  const enriched = useMemo(() => dishes.map(dish => ({
    ...dish,
    average: stats.get(dish.id)?.average ?? dish.estimated_minutes,
    last: stats.get(dish.id)?.last,
    count: stats.get(dish.id)?.count ?? 0,
    fastest: stats.get(dish.id)?.fastest ?? dish.estimated_minutes,
    latestDuration: stats.get(dish.id)?.latestDuration ?? null,
  })), [dishes, stats]);

  const suggestions = useMemo(() => enriched
    .filter(d => d.average <= availableMinutes)
    .sort((a, b) => {
      const aFit = availableMinutes - a.average; const bFit = availableMinutes - b.average;
      return aFit - bFit || (a.last ? new Date(a.last).getTime() : 0) - (b.last ? new Date(b.last).getTime() : 0);
    }), [enriched, availableMinutes]);

  const weekLogs = useMemo(() => {
    const start = startOfWeek(); const end = new Date(start); end.setDate(end.getDate() + 7);
    return logs.filter(log => { const d = new Date(log.cooked_at); return d >= start && d < end; });
  }, [logs]);

  const saveLog = async (dish: Dish, minutes: number, cookedAt = new Date().toISOString()) => {
    if (!db) return;
    await db.runAsync('INSERT INTO cooking_logs (dish_id, cooked_at, duration_minutes) VALUES (?, ?, ?)', dish.id, cookedAt, Math.max(1, Math.round(minutes)));
    await refresh(db);
  };
  const startCooking = async (dish: Dish) => {
    if (!db) return;
    const startedAt = new Date().toISOString();
    await db.runAsync("INSERT OR REPLACE INTO app_state (key, value) VALUES ('active_session', ?)", JSON.stringify({ dishId: dish.id, startedAt }));
    setActiveDish(dish); setActiveStartedAt(startedAt); setTab('Tonight');
  };
  const finishCooking = async () => {
    if (!db || !activeDish || !activeStartedAt) return;
    const mins = Math.max(1, Math.round((Date.now() - new Date(activeStartedAt).getTime()) / 60000));
    await saveLog(activeDish, mins);
    await db.runAsync("DELETE FROM app_state WHERE key = 'active_session'");
    Alert.alert('Cooking saved!', `${activeDish.name} · ${formatMinutes(mins)} recorded.`);
    setActiveDish(null); setActiveStartedAt(null);
  };
  const cancelSession = () => Alert.alert('Cancel cooking timer?', 'The current timer will be discarded.', [
    { text: 'Keep cooking', style: 'cancel' },
    { text: 'Cancel timer', style: 'destructive', onPress: async () => {
      if (db) await db.runAsync("DELETE FROM app_state WHERE key = 'active_session'");
      setActiveDish(null); setActiveStartedAt(null);
    } },
  ]);
  const addDish = async () => {
    if (!db || !dishName.trim()) return;
    const minutes = Number(dishEstimate);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) { Alert.alert('Check cooking time', 'Enter a time between 1 and 600 minutes.'); return; }
    try {
      await db.runAsync('INSERT INTO dishes (name, category, estimated_minutes, ingredients) VALUES (?, ?, ?, ?)', dishName.trim(), dishCategory.trim() || 'Other', Math.round(minutes), dishIngredients.trim());
      await refresh(db); setModal(null); setDishName(''); setDishCategory('North Indian'); setDishEstimate('45'); setDishIngredients('');
    } catch { Alert.alert('Dish already exists', 'A dish with this name is already in your list.'); }
  };
  const saveManualLog = async () => {
    if (!selectedDish) return;
    const mins = Number(manualMinutes);
    if (!Number.isFinite(mins) || mins < 1 || mins > 600) { Alert.alert('Check cooking time', 'Enter a time between 1 and 600 minutes.'); return; }
    await saveLog(selectedDish, mins);
    setModal(null); setSelectedDish(null); setManualMinutes('');
    Alert.alert('Cooking saved', `${selectedDish.name} · ${formatMinutes(mins)} recorded.`);
  };
  const updateEstimate = async (dish: Dish, minutes: number) => {
    if (!db || minutes < 1 || minutes > 600) return;
    await db.runAsync('UPDATE dishes SET estimated_minutes = ? WHERE id = ?', Math.round(minutes), dish.id);
    await refresh(db);
  };
  const deleteDish = (dish: Dish) => Alert.alert('Delete dish?', `Remove ${dish.name} from your dish list? Its cooking history will also be removed.`, [
    { text: 'Keep', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      if (!db) return;
      await db.runAsync('DELETE FROM cooking_logs WHERE dish_id = ?', dish.id);
      await db.runAsync('DELETE FROM dishes WHERE id = ?', dish.id);
      await refresh(db);
    } },
  ]);

  const deleteLog = (log: Log) => Alert.alert(
    'Delete cooking record?',
    `Remove ${log.dish_name} from ${prettyDate(log.cooked_at)}? This deletes only this history entry. The dish will remain in My Dishes.`,
    [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete record', style: 'destructive', onPress: async () => {
        if (!db) return;
        await db.runAsync('DELETE FROM cooking_logs WHERE id = ?', log.id);
        await refresh(db);
      } },
    ]
  );

  const openManual = (dish: Dish) => { setSelectedDish(dish); setManualMinutes(String(Math.round(stats.get(dish.id)?.average ?? dish.estimated_minutes))); setModal('manual'); };
  const greeting = new Date().getHours() < 17 ? 'Plan tonight’s dinner' : 'What shall we cook tonight?';
  const displayAvailable = finishBy.trim() ? availableMinutes : availableMinutes;

  if (!ready) return <SafeAreaView style={styles.loading}><ExpoStatusBar style="dark"/><Text style={styles.brand}>MealMate</Text><Text style={styles.muted}>Setting up your kitchen…</Text></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe}>
      <ExpoStatusBar style="dark" />
      <View style={styles.header}>
        <View><Text style={styles.brand}>MealMate</Text><Text style={styles.headerSub}>Your everyday dinner planner</Text></View>
        <View style={styles.headerIcon}><Text style={{ fontSize: 22 }}>🍲</Text></View>
      </View>
      <View style={styles.content}>
        {tab === 'Tonight' && (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            <Text style={styles.eyebrow}>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</Text>
            <Text style={styles.title}>{greeting}</Text>
            <Text style={styles.muted}>Pick a time and get ideas based on your own cooking history.</Text>
            <View style={styles.timeCard}>
              <Text style={styles.cardLabel}>SUGGESTED TIME WINDOW FOR NOW</Text>
              <View style={styles.timeChoices}>
                {[30, 45, 60, 90, 120].map(min => <Pressable key={min} onPress={() => setAvailableMinutes(min)} style={[styles.timeChip, availableMinutes === min && styles.timeChipActive]}><Text style={[styles.timeChipText, availableMinutes === min && styles.timeChipTextActive]}>{min < 60 ? `${min}m` : `${min / 60}h`}</Text></Pressable>)}
              </View>
              <Text style={styles.helper}>Automatically estimated from the current time. You can change it anytime. Suggestions use your average time once you have cooking history.</Text>
            </View>
            {activeDish && activeStartedAt && (
              <View style={styles.activeCard}>
                <View style={styles.rowBetween}><Text style={styles.cardLabel}>COOKING IN PROGRESS</Text><View style={styles.liveDot}/></View>
                <Text style={styles.activeDish}>{activeDish.name}</Text>
                <Text style={styles.timer}>{`${String(Math.floor(elapsed / 3600)).padStart(2, '0')}:${String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`}</Text>
                <View style={styles.rowGap}><Pressable style={styles.stopSaveButton} onPress={finishCooking}><Text style={styles.stopSaveButtonText}>Stop & Save Cooking Time</Text></Pressable><Pressable style={styles.lightButton} onPress={cancelSession}><Text style={styles.lightButtonText}>Cancel</Text></Pressable></View>
              </View>
            )}
            <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Suggestions for tonight</Text><Text style={styles.countText}>{suggestions.length} options</Text></View>
            {suggestions.length === 0 ? <View style={styles.emptyCard}><Text style={styles.emptyTitle}>No dishes fit this time yet</Text><Text style={styles.muted}>Try a longer cooking window or update a dish’s estimated time.</Text></View> : suggestions.map((dish, index) => <View key={dish.id} style={styles.dishCard}>
              <View style={styles.dishTop}><View style={styles.dishText}><Text style={styles.dishName}>{dish.name}</Text><Text style={styles.dishCategory}>{dish.category}</Text></View>{index === 0 && <View style={styles.matchBadge}><Text style={styles.matchText}>GOOD FIT</Text></View>}</View>
              <View style={styles.metaRow}><Text style={styles.metaText}>◷  Avg {formatMinutes(Math.round(dish.average))}</Text><Text style={styles.metaText}>Last: {dish.last ? prettyDate(dish.last) : 'Not cooked yet'}</Text></View>
              {dish.count > 0 && <Text style={styles.lastTimeText}>Last cooking: {formatMinutes(dish.latestDuration ?? dish.estimated_minutes)} · Cooked {dish.count} {dish.count === 1 ? 'time' : 'times'}</Text>}
              <View style={styles.dishActions}><Pressable style={styles.primaryButtonSmall} onPress={() => startCooking(dish)} disabled={!!activeDish}><Text style={styles.primaryButtonText}>Start cooking</Text></Pressable><Pressable style={styles.secondaryButtonSmall} onPress={() => openManual(dish)}><Text style={styles.secondaryButtonText}>Already cooked</Text></Pressable></View>
            </View>)}
            <Text style={styles.footerNote}>Recently cooked dishes are not blocked. They remain available with their last-cooked date shown.</Text>
          </ScrollView>
        )}
        {tab === 'History' && (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <Text style={styles.eyebrow}>YOUR DINNER DIARY</Text><Text style={styles.title}>Weekly history</Text><Text style={styles.muted}>See what you cooked this week. Nothing is blocked from future suggestions.</Text>
            <View style={styles.weekCard}>
              {Array.from({ length: 7 }, (_, i) => { const day = new Date(startOfWeek()); day.setDate(day.getDate() + i); const key = dateKey(day); const dayLogs = weekLogs.filter(l => dateKey(l.cooked_at) === key); const isToday = key === dateKey(new Date()); return <View key={key} style={styles.weekDay}><View style={styles.weekDayHead}><Text style={styles.weekDayName}>{day.toLocaleDateString('en-IN', { weekday: 'short' })}</Text><Text style={[styles.weekDayDate, isToday && styles.todayDate]}>{day.getDate()}</Text></View><View style={styles.weekMeals}>{dayLogs.length ? dayLogs.map(log => <View key={log.id} style={styles.weekMeal}><View style={styles.weekMealInfo}><Text style={styles.weekMealName}>{log.dish_name}</Text><Text style={styles.weekMealTime}>{formatMinutes(log.duration_minutes)}</Text></View><Pressable onPress={() => deleteLog(log)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Delete ${log.dish_name} cooking record`}><Text style={styles.weekMealDelete}>Delete</Text></Pressable></View>) : <Text style={styles.noMeal}>—</Text>}</View></View>; })}
            </View>
            <Text style={styles.sectionTitle}>Recent cooking</Text>
            {logs.length === 0 ? <View style={styles.emptyCard}><Text style={styles.emptyTitle}>Your cooking history will appear here</Text><Text style={styles.muted}>Start a timer or mark a dish as cooked to record your first dinner.</Text></View> : logs.slice(0, 30).map(log => <View key={log.id} style={styles.historyRow}><View style={styles.historyIcon}><Text>🍽️</Text></View><View style={{ flex: 1 }}><Text style={styles.dishName}>{log.dish_name}</Text><Text style={styles.dishCategory}>{prettyDate(log.cooked_at)}</Text></View><Text style={styles.historyDuration}>{formatMinutes(log.duration_minutes)}</Text><Pressable onPress={() => deleteLog(log)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Delete ${log.dish_name} cooking record`}><Text style={styles.deleteText}>Delete</Text></Pressable></View>)}
          </ScrollView>
        )}
        {tab === 'Dishes' && (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.rowBetween}><View><Text style={styles.eyebrow}>YOUR PERSONAL MENU</Text><Text style={styles.title}>My dishes</Text></View><Pressable style={styles.addButton} onPress={() => setModal('add')}><Text style={styles.addButtonText}>＋ Add</Text></Pressable></View>
            <Text style={styles.muted}>Edit estimated time as you get faster. Your average is calculated from actual cooking sessions.</Text>
            <TextInput style={styles.searchInput} placeholder="Search your dishes…" placeholderTextColor="#929B93" value={search} onChangeText={setSearch}/>
            {enriched.filter(d => d.name.toLowerCase().includes(search.toLowerCase()) || d.category.toLowerCase().includes(search.toLowerCase())).map(dish => <View key={dish.id} style={styles.dishCard}>
              <View style={styles.dishTop}><View style={styles.dishText}><Text style={styles.dishName}>{dish.name}</Text><Text style={styles.dishCategory}>{dish.category}</Text></View><Pressable onPress={() => deleteDish(dish)}><Text style={styles.deleteText}>Delete</Text></Pressable></View>
              <View style={styles.metaRow}><Text style={styles.metaText}>Estimate: {formatMinutes(dish.estimated_minutes)}</Text><Text style={styles.metaText}>Average: {formatMinutes(Math.round(dish.average))}</Text></View>
              <Text style={styles.lastTimeText}>{relativeLastCooked(dish.last)} · {dish.count} cooking {dish.count === 1 ? 'record' : 'records'}</Text>
              <View style={styles.estimateRow}><Text style={styles.helper}>Update estimate (min)</Text><Pressable style={styles.stepper} onPress={() => updateEstimate(dish, dish.estimated_minutes - 5)}><Text style={styles.stepperText}>−</Text></Pressable><Text style={styles.estimateValue}>{dish.estimated_minutes}</Text><Pressable style={styles.stepper} onPress={() => updateEstimate(dish, dish.estimated_minutes + 5)}><Text style={styles.stepperText}>＋</Text></Pressable></View>
              <View style={styles.dishActions}><Pressable style={styles.primaryButtonSmall} onPress={() => startCooking(dish)} disabled={!!activeDish}><Text style={styles.primaryButtonText}>Start cooking</Text></Pressable><Pressable style={styles.secondaryButtonSmall} onPress={() => openManual(dish)}><Text style={styles.secondaryButtonText}>Log cooked</Text></Pressable></View>
            </View>)}
          </ScrollView>
        )}
        {tab === 'Insights' && (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <Text style={styles.eyebrow}>YOUR COOKING STATS</Text><Text style={styles.title}>Insights</Text><Text style={styles.muted}>Your personal cooking patterns, based on saved sessions.</Text>
            <View style={styles.statsGrid}><View style={styles.statCard}><Text style={styles.statNumber}>{logs.length}</Text><Text style={styles.statLabel}>Dinners logged</Text></View><View style={styles.statCard}><Text style={styles.statNumber}>{dishes.length}</Text><Text style={styles.statLabel}>Dishes in menu</Text></View><View style={styles.statCard}><Text style={styles.statNumber}>{weekLogs.length}</Text><Text style={styles.statLabel}>This week</Text></View><View style={styles.statCard}><Text style={styles.statNumber}>{logs.length ? formatMinutes(Math.round(logs.reduce((s, l) => s + l.duration_minutes, 0) / logs.length)) : '—'}</Text><Text style={styles.statLabel}>Avg dinner time</Text></View></View>
            <Text style={styles.sectionTitle}>Most cooked dishes</Text>
            {enriched.filter(d => d.count > 0).sort((a, b) => b.count - a.count).slice(0, 8).map((dish, i) => <View key={dish.id} style={styles.insightRow}><Text style={styles.rank}>{i + 1}</Text><View style={{ flex: 1 }}><Text style={styles.dishName}>{dish.name}</Text><Text style={styles.dishCategory}>Average {formatMinutes(Math.round(dish.average))}</Text></View><Text style={styles.historyDuration}>{dish.count}×</Text></View>)}
            {logs.length === 0 && <View style={styles.emptyCard}><Text style={styles.emptyTitle}>Insights will grow with your history</Text><Text style={styles.muted}>Record a few cooking sessions to see your averages and most-cooked meals.</Text></View>}
          </ScrollView>
        )}
      </View>
      <View style={styles.tabBar}>{(['Tonight', 'History', 'Dishes', 'Insights'] as Tab[]).map((item, i) => <Pressable key={item} style={styles.tabItem} onPress={() => setTab(item)}><Text style={[styles.tabIcon, tab === item && styles.tabIconActive]}>{['◷', '▦', '♨', '▥'][i]}</Text><Text style={[styles.tabText, tab === item && styles.tabTextActive]}>{item}</Text></Pressable>)}</View>

      <Modal visible={modal !== null} transparent animationType="slide" onRequestClose={() => setModal(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle}/>
            <View style={styles.rowBetween}><Text style={styles.modalTitle}>{modal === 'add' ? 'Add a dish' : `Log ${selectedDish?.name ?? 'cooking'}`}</Text><Pressable onPress={() => setModal(null)}><Text style={styles.closeText}>✕</Text></Pressable></View>
            {modal === 'add' ? <>
              <Text style={styles.inputLabel}>Dish name</Text><TextInput style={styles.formInput} placeholder="e.g. Aloo Matar" value={dishName} onChangeText={setDishName}/>
              <Text style={styles.inputLabel}>Category</Text><TextInput style={styles.formInput} placeholder="e.g. Sabji, Rice, Paratha" value={dishCategory} onChangeText={setDishCategory}/>
              <Text style={styles.inputLabel}>Estimated cooking time (minutes)</Text><TextInput style={styles.formInput} keyboardType="number-pad" value={dishEstimate} onChangeText={setDishEstimate}/>
              <Text style={styles.inputLabel}>Ingredients (optional)</Text><TextInput style={styles.formInput} placeholder="Potato, peas, onion…" value={dishIngredients} onChangeText={setDishIngredients}/>
              <Pressable style={styles.primaryButtonWide} onPress={addDish}><Text style={styles.primaryButtonText}>Save dish</Text></Pressable>
            </> : <>
              <Text style={styles.modalHint}>Enter how long you spent cooking this dinner. This will update the dish average.</Text>
              <Text style={styles.inputLabel}>Actual cooking time (minutes)</Text><TextInput style={styles.formInput} keyboardType="number-pad" placeholder="e.g. 35" value={manualMinutes} onChangeText={setManualMinutes}/>
              <Pressable style={styles.primaryButtonWide} onPress={saveManualLog}><Text style={styles.primaryButtonText}>Save cooking record</Text></Pressable>
            </>}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  loading: { flex: 1, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 15, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontSize: 24, fontWeight: '800', color: COLORS.green, letterSpacing: -0.6 },
  headerSub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  headerIcon: { width: 43, height: 43, borderRadius: 15, backgroundColor: COLORS.greenLight, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1 }, scrollContent: { paddingHorizontal: 20, paddingBottom: 24 },
  eyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.orange, letterSpacing: 1.5, marginTop: 9, marginBottom: 7 },
  title: { fontSize: 27, fontWeight: '800', color: COLORS.ink, letterSpacing: -0.7, marginBottom: 6 },
  muted: { color: COLORS.muted, fontSize: 13, lineHeight: 19 },
  timeCard: { backgroundColor: COLORS.green, borderRadius: 19, padding: 17, marginTop: 20, marginBottom: 23 },
  cardLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, color: '#D2E2D5' },
  timeChoices: { flexDirection: 'row', gap: 8, marginTop: 13, flexWrap: 'wrap' },
  timeChip: { borderWidth: 1, borderColor: '#779783', borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14 },
  timeChipActive: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  timeChipText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 }, timeChipTextActive: { color: COLORS.green },
  helper: { fontSize: 11, color: COLORS.muted, lineHeight: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: COLORS.ink, marginTop: 8, marginBottom: 12 },
  countText: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
  dishCard: { backgroundColor: COLORS.card, borderRadius: 17, padding: 15, marginBottom: 11, borderWidth: 1, borderColor: COLORS.line },
  dishTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }, dishText: { flex: 1 },
  dishName: { fontSize: 15, fontWeight: '800', color: COLORS.ink }, dishCategory: { fontSize: 11, color: COLORS.muted, marginTop: 3 },
  matchBadge: { backgroundColor: COLORS.greenLight, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7 }, matchText: { color: COLORS.green, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 13, flexWrap: 'wrap', gap: 6 }, metaText: { color: '#58665D', fontSize: 11, fontWeight: '600' },
  lastTimeText: { color: COLORS.muted, fontSize: 11, marginTop: 7 },
  dishActions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  stopSaveButton: { backgroundColor: '#FFFFFF', paddingVertical: 11, paddingHorizontal: 12, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flex: 1 },
  stopSaveButtonText: { color: COLORS.green, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  primaryButtonSmall: { backgroundColor: COLORS.green, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 10, alignItems: 'center', flex: 1 },
  primaryButtonWide: { backgroundColor: COLORS.green, paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 20 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  secondaryButtonSmall: { backgroundColor: COLORS.greenLight, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 10, alignItems: 'center', flex: 1 },
  secondaryButtonText: { color: COLORS.green, fontSize: 12, fontWeight: '800' },
  footerNote: { color: COLORS.muted, fontSize: 11, textAlign: 'center', lineHeight: 17, marginTop: 7, marginBottom: 8 },
  emptyCard: { backgroundColor: COLORS.card, padding: 19, borderRadius: 16, borderWidth: 1, borderColor: COLORS.line, marginTop: 8 }, emptyTitle: { color: COLORS.ink, fontWeight: '800', fontSize: 14, marginBottom: 6 },
  activeCard: { backgroundColor: '#243D30', borderRadius: 18, padding: 17, marginBottom: 18 }, rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, rowGap: { flexDirection: 'row', gap: 9, marginTop: 13, alignItems: 'center' },
  liveDot: { width: 7, height: 7, borderRadius: 5, backgroundColor: '#7BE0A3' }, activeDish: { color: '#FFFFFF', fontSize: 19, fontWeight: '800', marginTop: 9 }, timer: { color: '#CBE4D1', fontSize: 31, fontWeight: '700', fontVariant: ['tabular-nums'], marginTop: 5 }, lightButton: { borderWidth: 1, borderColor: '#789080', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10 }, lightButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  weekCard: { backgroundColor: COLORS.card, borderRadius: 17, padding: 12, borderWidth: 1, borderColor: COLORS.line, marginTop: 18, marginBottom: 18 }, weekDay: { paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: COLORS.line }, weekDayHead: { flexDirection: 'row', alignItems: 'center', gap: 10 }, weekDayName: { width: 38, color: COLORS.muted, fontWeight: '700', fontSize: 12 }, weekDayDate: { color: COLORS.ink, fontWeight: '800', fontSize: 12 }, todayDate: { color: COLORS.orange }, weekMeals: { marginLeft: 48, marginTop: 5, gap: 5 }, weekMeal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F2F6F1', padding: 8, borderRadius: 8, gap: 8 }, weekMealInfo: { flex: 1 }, weekMealName: { color: COLORS.ink, fontSize: 12, fontWeight: '700' }, weekMealTime: { color: COLORS.muted, fontSize: 11 }, weekMealDelete: { color: '#B85C4A', fontSize: 10, fontWeight: '800', paddingHorizontal: 3, paddingVertical: 4 }, noMeal: { color: '#B6BEB7', fontSize: 12 },
  historyRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, padding: 13, borderRadius: 13, marginBottom: 8, borderWidth: 1, borderColor: COLORS.line, gap: 11 }, historyIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: COLORS.greenLight, alignItems: 'center', justifyContent: 'center' }, historyDuration: { color: COLORS.green, fontWeight: '800', fontSize: 12 },
  addButton: { backgroundColor: COLORS.green, borderRadius: 11, paddingHorizontal: 14, paddingVertical: 10, marginTop: 12 }, addButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 }, searchInput: { backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 14, paddingVertical: 12, marginTop: 17, marginBottom: 13, color: COLORS.ink },
  deleteText: { color: '#B85C4A', fontSize: 11, fontWeight: '700' }, estimateRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 12 }, stepper: { width: 28, height: 28, borderRadius: 9, backgroundColor: COLORS.greenLight, alignItems: 'center', justifyContent: 'center' }, stepperText: { color: COLORS.green, fontSize: 17, fontWeight: '800' }, estimateValue: { color: COLORS.ink, fontWeight: '800', minWidth: 22, textAlign: 'center' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20, marginBottom: 20 }, statCard: { width: '48%', flexGrow: 1, backgroundColor: COLORS.card, borderRadius: 15, padding: 15, borderWidth: 1, borderColor: COLORS.line }, statNumber: { fontSize: 23, color: COLORS.green, fontWeight: '800' }, statLabel: { fontSize: 11, color: COLORS.muted, marginTop: 5 }, insightRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.card, padding: 13, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: COLORS.line }, rank: { color: COLORS.orange, fontWeight: '800', width: 18 },
  tabBar: { flexDirection: 'row', backgroundColor: COLORS.card, borderTopWidth: 1, borderTopColor: COLORS.line, paddingTop: 9, paddingBottom: Platform.OS === 'ios' ? 17 : 9 }, tabItem: { flex: 1, alignItems: 'center', gap: 3 }, tabIcon: { color: '#9AA49C', fontSize: 19, fontWeight: '700' }, tabIconActive: { color: COLORS.green }, tabText: { color: '#9AA49C', fontSize: 10, fontWeight: '600' }, tabTextActive: { color: COLORS.green, fontWeight: '800' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,30,23,0.38)' }, modalSheet: { backgroundColor: COLORS.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: Platform.OS === 'ios' ? 35 : 24 }, modalHandle: { width: 38, height: 4, borderRadius: 4, backgroundColor: '#CDD4CC', alignSelf: 'center', marginBottom: 17 }, modalTitle: { color: COLORS.ink, fontWeight: '800', fontSize: 20 }, closeText: { color: COLORS.muted, fontSize: 18, padding: 4 }, inputLabel: { color: COLORS.ink, fontSize: 12, fontWeight: '700', marginTop: 15, marginBottom: 7 }, formInput: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.line, borderRadius: 11, paddingHorizontal: 13, paddingVertical: 12, color: COLORS.ink, fontSize: 14 }, modalHint: { color: COLORS.muted, fontSize: 12, lineHeight: 18, marginTop: 9 },
});
