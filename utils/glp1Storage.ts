import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadProfile } from '@/utils/storage';
import { cancelGlp1DoseReminder, syncGlp1DoseReminder } from '@/utils/glp1Notifications';

const GLP1_SUPPORT_KEY = '@portion_tracker_glp1_support_enabled';
const GLP1_MEDICATION_KEY = '@portion_tracker_glp1_medication';
const GLP1_DOSES_KEY = '@portion_tracker_glp1_doses';
const GLP1_SIDE_EFFECTS_PREFIX = '@portion_tracker_glp1_side_effects_';

export type Glp1MedicationKind = 'semaglutide' | 'tirzepatide' | 'other';
export type Glp1Schedule = 'weekly' | 'daily';

export const GLP1_SIDE_EFFECT_KEYS = [
  'nausea',
  'constipation',
  'diarrhea',
  'reflux',
  'fatigue',
  'headache',
  'other',
] as const;

export type Glp1SideEffectKey = (typeof GLP1_SIDE_EFFECT_KEYS)[number];

export interface Glp1Medication {
  kind: Glp1MedicationKind | null;
  otherText: string;
  schedule: Glp1Schedule;
  weeklyDay: number; // 0 = Sunday ... 6 = Saturday
  reminderEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
}

export interface Glp1Dose {
  id: string;
  date: string;
  note: string;
}

export interface Glp1SideEffects {
  date: string;
  nausea: boolean;
  constipation: boolean;
  diarrhea: boolean;
  reflux: boolean;
  fatigue: boolean;
  headache: boolean;
  other: boolean;
  otherText: string;
}

export const DEFAULT_GLP1_MEDICATION: Glp1Medication = {
  kind: null,
  otherText: '',
  schedule: 'weekly',
  weeklyDay: 1,
  reminderEnabled: false,
  reminderHour: 9,
  reminderMinute: 0,
};

function emptySideEffects(date: string): Glp1SideEffects {
  return {
    date,
    nausea: false,
    constipation: false,
    diarrhea: false,
    reflux: false,
    fatigue: false,
    headache: false,
    other: false,
    otherText: '',
  };
}

export async function loadGlp1SupportEnabled(): Promise<boolean> {
  try {
    const data = await AsyncStorage.getItem(GLP1_SUPPORT_KEY);
    if (data === 'true') return true;
    if (data === 'false') return false;
    const profile = await loadProfile();
    return profile?.goal === 'glp-1';
  } catch (error) {
    console.error('Error loading GLP-1 support:', error);
    return false;
  }
}

export async function saveGlp1SupportEnabled(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(GLP1_SUPPORT_KEY, enabled ? 'true' : 'false');
    if (enabled) {
      const medication = await loadGlp1Medication();
      await syncGlp1DoseReminder(medication);
    } else {
      await cancelGlp1DoseReminder();
    }
  } catch (error) {
    console.error('Error saving GLP-1 support:', error);
    throw error;
  }
}

export async function loadGlp1Medication(): Promise<Glp1Medication> {
  try {
    const data = await AsyncStorage.getItem(GLP1_MEDICATION_KEY);
    if (!data) return { ...DEFAULT_GLP1_MEDICATION };
    const parsed = JSON.parse(data);
    return {
      ...DEFAULT_GLP1_MEDICATION,
      ...parsed,
      otherText: typeof parsed.otherText === 'string' ? parsed.otherText : '',
      weeklyDay: typeof parsed.weeklyDay === 'number' ? parsed.weeklyDay : 1,
      reminderEnabled: parsed.reminderEnabled === true,
      reminderHour: typeof parsed.reminderHour === 'number' ? parsed.reminderHour : 9,
      reminderMinute: typeof parsed.reminderMinute === 'number' ? parsed.reminderMinute : 0,
    };
  } catch (error) {
    console.error('Error loading GLP-1 medication:', error);
    return { ...DEFAULT_GLP1_MEDICATION };
  }
}

export async function saveGlp1Medication(
  medication: Glp1Medication,
  options: { syncReminder?: boolean } = {}
): Promise<void> {
  const syncReminder = options.syncReminder !== false;
  try {
    await AsyncStorage.setItem(GLP1_MEDICATION_KEY, JSON.stringify(medication));
    if (!syncReminder) return;
    const supportOn = await loadGlp1SupportEnabled();
    if (supportOn) {
      await syncGlp1DoseReminder(medication);
    } else {
      await cancelGlp1DoseReminder();
    }
  } catch (error) {
    console.error('Error saving GLP-1 medication:', error);
    throw error;
  }
}

export async function loadGlp1Doses(): Promise<Glp1Dose[]> {
  try {
    const data = await AsyncStorage.getItem(GLP1_DOSES_KEY);
    if (!data) return [];
    const parsed = JSON.parse(data);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.date === 'string')
      .map((item) => ({
        id: typeof item.id === 'string' ? item.id : `${item.date}-${item.timestamp || Date.now()}`,
        date: item.date,
        note: typeof item.note === 'string' ? item.note : '',
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    console.error('Error loading GLP-1 doses:', error);
    return [];
  }
}

export async function saveGlp1Doses(doses: Glp1Dose[]): Promise<void> {
  try {
    const sorted = [...doses].sort((a, b) => b.date.localeCompare(a.date));
    await AsyncStorage.setItem(GLP1_DOSES_KEY, JSON.stringify(sorted));
  } catch (error) {
    console.error('Error saving GLP-1 doses:', error);
    throw error;
  }
}

export async function upsertGlp1Dose(date: string, note: string): Promise<Glp1Dose> {
  const doses = await loadGlp1Doses();
  const existing = doses.find((dose) => dose.date === date);
  const next: Glp1Dose = existing
    ? { ...existing, note }
    : { id: `${date}-${Date.now()}`, date, note };
  const updated = existing
    ? doses.map((dose) => (dose.date === date ? next : dose))
    : [next, ...doses];
  await saveGlp1Doses(updated);
  return next;
}

export async function deleteGlp1Dose(id: string): Promise<void> {
  const doses = await loadGlp1Doses();
  await saveGlp1Doses(doses.filter((dose) => dose.id !== id));
}

export async function loadGlp1SideEffects(date: string): Promise<Glp1SideEffects> {
  try {
    const data = await AsyncStorage.getItem(`${GLP1_SIDE_EFFECTS_PREFIX}${date}`);
    if (!data) return emptySideEffects(date);
    const parsed = JSON.parse(data);
    return {
      ...emptySideEffects(date),
      ...parsed,
      date,
      otherText: typeof parsed.otherText === 'string' ? parsed.otherText : '',
    };
  } catch (error) {
    console.error('Error loading GLP-1 side effects:', error);
    return emptySideEffects(date);
  }
}

export async function saveGlp1SideEffects(entry: Glp1SideEffects): Promise<void> {
  try {
    await AsyncStorage.setItem(`${GLP1_SIDE_EFFECTS_PREFIX}${entry.date}`, JSON.stringify(entry));
  } catch (error) {
    console.error('Error saving GLP-1 side effects:', error);
    throw error;
  }
}

export async function getAllGlp1SideEffects(): Promise<Glp1SideEffects[]> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const sideKeys = keys.filter((key) => key.startsWith(GLP1_SIDE_EFFECTS_PREFIX));
    const items = await AsyncStorage.multiGet(sideKeys);
    return items
      .map(([key, value]) => {
        if (!value) return null;
        try {
          const parsed = JSON.parse(value);
          const date = parsed.date || key.slice(GLP1_SIDE_EFFECTS_PREFIX.length);
          return {
            ...emptySideEffects(date),
            ...parsed,
            date,
            otherText: typeof parsed.otherText === 'string' ? parsed.otherText : '',
          } as Glp1SideEffects;
        } catch {
          return null;
        }
      })
      .filter((item): item is Glp1SideEffects => item !== null)
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    console.error('Error loading all GLP-1 side effects:', error);
    return [];
  }
}

export function isDoseDay(medication: Glp1Medication, date: string): boolean {
  if (medication.schedule === 'daily') return true;
  const day = new Date(`${date}T00:00:00`).getDay();
  return day === medication.weeklyDay;
}

export function medicationHasSelection(medication: Glp1Medication): boolean {
  if (!medication.kind) return false;
  if (medication.kind === 'other') return medication.otherText.trim().length > 0;
  return true;
}

export async function exportGlp1BackupData(): Promise<{
  supportEnabled: boolean;
  medication: Glp1Medication;
  doses: Glp1Dose[];
  sideEffects: Glp1SideEffects[];
}> {
  const [supportEnabled, medication, doses, sideEffects] = await Promise.all([
    loadGlp1SupportEnabled(),
    loadGlp1Medication(),
    loadGlp1Doses(),
    getAllGlp1SideEffects(),
  ]);
  return { supportEnabled, medication, doses, sideEffects };
}

export async function restoreGlp1BackupData(data: {
  supportEnabled?: boolean;
  medication?: Glp1Medication;
  doses?: Glp1Dose[];
  sideEffects?: Glp1SideEffects[];
}): Promise<void> {
  if (typeof data.supportEnabled === 'boolean') {
    await AsyncStorage.setItem(GLP1_SUPPORT_KEY, data.supportEnabled ? 'true' : 'false');
  }
  if (data.medication) {
    await AsyncStorage.setItem(GLP1_MEDICATION_KEY, JSON.stringify(data.medication));
  }
  if (Array.isArray(data.doses)) {
    await saveGlp1Doses(data.doses);
  }
  if (Array.isArray(data.sideEffects)) {
    for (const entry of data.sideEffects) {
      if (entry?.date) {
        await saveGlp1SideEffects(entry);
      }
    }
  }
}
