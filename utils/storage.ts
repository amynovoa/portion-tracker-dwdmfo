
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile, DailyPortions, WeightEntry, ExerciseEntry, WaistEntry } from '@/types';

const PROFILE_KEY = '@portion_tracker_profile';
const DAILY_PORTIONS_PREFIX = '@portion_tracker_daily_';
const WEIGHT_ENTRIES_KEY = '@portion_tracker_weight_entries';
const WAIST_ENTRIES_KEY = '@portion_tracker_waist_entries';
const EXERCISE_ENTRIES_KEY = '@portion_tracker_exercise_entries';
const RESET_TIME_KEY = '@portion_tracker_reset_time';
const LAST_RESET_DATE_KEY = '@portion_tracker_last_reset_date';
const INFO_HINT_SEEN_KEY = '@portion_tracker_info_hint_seen';
const GLP1_WELCOME_SEEN_KEY = '@portion_tracker_glp1_welcome_seen';
const GLP1_APPETITE_PREFIX = '@portion_tracker_glp1_appetite_';
const SUBSCRIPTION_STATUS_KEY = '@portion_tracker_subscription_status';
const NOON_REMINDER_ENABLED_KEY = '@portion_tracker_noon_reminder_enabled';
const REMINDER_TIME_KEY = '@portion_tracker_reminder_time';

export type Glp1AppetiteAnswer = 'low' | 'okay' | 'hungry';

export interface ResetTimeConfig {
  hour: number;
  minute: number;
  enabled: boolean;
}

export interface ReminderTimeConfig {
  hour: number;
  minute: number;
}

// Subscription status functions
export async function saveSubscriptionStatus(isSubscribed: boolean): Promise<void> {
  try {
    console.log('Saving subscription status:', isSubscribed);
    await AsyncStorage.setItem(SUBSCRIPTION_STATUS_KEY, JSON.stringify(isSubscribed));
  } catch (error) {
    console.error('Error saving subscription status:', error);
  }
}

export async function loadSubscriptionStatus(): Promise<boolean> {
  try {
    const data = await AsyncStorage.getItem(SUBSCRIPTION_STATUS_KEY);
    if (data) {
      const isSubscribed = JSON.parse(data);
      console.log('Loaded subscription status:', isSubscribed);
      return isSubscribed;
    }
  } catch (error) {
    console.error('Error loading subscription status:', error);
  }
  return false;
}

// Noon reminder preference functions
export async function saveNoonReminderEnabled(enabled: boolean): Promise<void> {
  try {
    console.log('Saving noon reminder preference:', enabled);
    await AsyncStorage.setItem(NOON_REMINDER_ENABLED_KEY, JSON.stringify(enabled));
  } catch (error) {
    console.error('Error saving noon reminder preference:', error);
  }
}

export async function loadNoonReminderEnabled(): Promise<boolean> {
  try {
    const data = await AsyncStorage.getItem(NOON_REMINDER_ENABLED_KEY);
    if (data !== null) {
      const enabled = JSON.parse(data);
      console.log('Loaded noon reminder preference:', enabled);
      return enabled;
    }
  } catch (error) {
    console.error('Error loading noon reminder preference:', error);
  }
  return false;
}

// Reminder time functions — same pattern as saveResetTime/loadResetTime
export async function saveReminderTime(config: ReminderTimeConfig): Promise<void> {
  try {
    console.log('Saving reminder time:', config);
    await AsyncStorage.setItem(REMINDER_TIME_KEY, JSON.stringify(config));
  } catch (error) {
    console.error('Error saving reminder time:', error);
  }
}

export async function loadReminderTime(): Promise<ReminderTimeConfig> {
  try {
    const data = await AsyncStorage.getItem(REMINDER_TIME_KEY);
    if (data) {
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Error loading reminder time:', error);
  }
  // Default: noon, matching the original fixed reminder time
  return { hour: 12, minute: 0 };
}

// Profile functions
export async function saveProfile(profile: UserProfile): Promise<void> {
  try {
    console.log('Saving profile:', profile);
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch (error) {
    console.error('Error saving profile:', error);
  }
}

export async function loadProfile(): Promise<UserProfile | null> {
  try {
    const data = await AsyncStorage.getItem(PROFILE_KEY);
    console.log('Raw profile data from storage:', data);
    if (data) {
      const profile = JSON.parse(data);
      console.log('Parsed profile:', profile);
      return profile;
    }
  } catch (error) {
    console.error('Error loading profile:', error);
  }
  return null;
}

// Daily portions functions
export async function saveDailyPortions(dailyPortions: DailyPortions): Promise<void> {
  try {
    const key = `${DAILY_PORTIONS_PREFIX}${dailyPortions.date}`;
    console.log('Saving daily portions:', key, dailyPortions);
    await AsyncStorage.setItem(key, JSON.stringify(dailyPortions));
  } catch (error) {
    console.error('Error saving daily portions:', error);
  }
}

export async function loadDailyPortions(date: string): Promise<DailyPortions> {
  try {
    const key = `${DAILY_PORTIONS_PREFIX}${date}`;
    const data = await AsyncStorage.getItem(key);
    console.log('Loading daily portions for', date, ':', data);
    
    if (data) {
      const parsed = JSON.parse(data);
      
      // Ensure all properties exist with fallback to 0 for backward compatibility
      if (parsed && parsed.portions) {
        return {
          date: parsed.date || date,
          portions: {
            wholeGrains: parsed.portions.wholeGrains || 0,
            protein: parsed.portions.protein || 0,
            veggies: parsed.portions.veggies || 0,
            fruits: parsed.portions.fruits || 0,
            water: parsed.portions.water || 0,
            nutsSeeds: parsed.portions.nutsSeeds || 0,
            fats: parsed.portions.fats || 0,
            exercise: parsed.portions.exercise || 0,
            alcohol: parsed.portions.alcohol || 0,
          },
        };
      }
    }
  } catch (error) {
    console.error('Error loading daily portions:', error);
  }
  
  // Return default empty structure if no data found
  console.log('No data found, returning default structure for', date);
  return {
    date,
    portions: {
      wholeGrains: 0,
      protein: 0,
      veggies: 0,
      fruits: 0,
      water: 0,
      nutsSeeds: 0,
      fats: 0,
      exercise: 0,
      alcohol: 0,
    },
  };
}

export async function getAllDailyPortions(): Promise<DailyPortions[]> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const dailyKeys = keys.filter(key => key.startsWith(DAILY_PORTIONS_PREFIX));
    const items = await AsyncStorage.multiGet(dailyKeys);
    
    return items
      .map(([key, value]) => {
        if (value) {
          try {
            const parsed = JSON.parse(value);
            // Ensure all properties exist with fallback to 0
            if (parsed && parsed.portions) {
              return {
                date: parsed.date,
                portions: {
                  wholeGrains: parsed.portions.wholeGrains || 0,
                  protein: parsed.portions.protein || 0,
                  veggies: parsed.portions.veggies || 0,
                  fruits: parsed.portions.fruits || 0,
                  water: parsed.portions.water || 0,
                  nutsSeeds: parsed.portions.nutsSeeds || 0,
                  fats: parsed.portions.fats || 0,
                  exercise: parsed.portions.exercise || 0,
                  alcohol: parsed.portions.alcohol || 0,
                },
              } as DailyPortions;
            }
          } catch (e) {
            console.error('Error parsing daily portions:', e);
            return null;
          }
        }
        return null;
      })
      .filter((item): item is DailyPortions => item !== null)
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    console.error('Error loading all daily portions:', error);
    return [];
  }
}

// Weight entries functions
export async function saveWeightEntry(entry: WeightEntry): Promise<void> {
  try {
    const entries = await loadWeightEntries();
    const existingIndex = entries.findIndex(e => e.date === entry.date);
    
    if (existingIndex >= 0) {
      entries[existingIndex] = entry;
    } else {
      entries.push(entry);
    }
    
    entries.sort((a, b) => b.timestamp - a.timestamp);
    await AsyncStorage.setItem(WEIGHT_ENTRIES_KEY, JSON.stringify(entries));
  } catch (error) {
    console.error('Error saving weight entry:', error);
  }
}

export async function loadWeightEntries(): Promise<WeightEntry[]> {
  try {
    const data = await AsyncStorage.getItem(WEIGHT_ENTRIES_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (!Array.isArray(parsed)) {
        console.warn('[storage] Weight entries is not an array, resetting');
        return [];
      }
      const valid = parsed.filter((e: any) =>
        e && typeof e.date === 'string' && typeof e.weight === 'number' &&
        isFinite(e.weight) && typeof e.timestamp === 'number' && isFinite(e.timestamp)
      );
      if (valid.length !== parsed.length) {
        console.warn(`[storage] Filtered ${parsed.length - valid.length} malformed weight entries`);
      }
      return valid;
    }
  } catch (error) {
    console.error('[storage] Error loading weight entries:', error);
  }
  return [];
}

export async function deleteWeightEntry(date: string): Promise<void> {
  try {
    const entries = await loadWeightEntries();
    const filtered = entries.filter(e => e.date !== date);
    await AsyncStorage.setItem(WEIGHT_ENTRIES_KEY, JSON.stringify(filtered));
  } catch (error) {
    console.error('Error deleting weight entry:', error);
  }
}

export async function saveAllWeightEntries(entries: WeightEntry[]): Promise<void> {
  try {
    console.log('[storage] Saving all weight entries, count:', entries.length);
    await AsyncStorage.setItem(WEIGHT_ENTRIES_KEY, JSON.stringify(entries));
  } catch (error) {
    console.error('[storage] Error saving all weight entries:', error);
  }
}

// Waist entries functions — mirrors the weight entry pattern exactly (one entry per date, upserted).
export async function saveWaistEntry(entry: WaistEntry): Promise<void> {
  try {
    const entries = await loadWaistEntries();
    const existingIndex = entries.findIndex(e => e.date === entry.date);

    if (existingIndex >= 0) {
      entries[existingIndex] = entry;
    } else {
      entries.push(entry);
    }

    entries.sort((a, b) => b.timestamp - a.timestamp);
    await AsyncStorage.setItem(WAIST_ENTRIES_KEY, JSON.stringify(entries));
  } catch (error) {
    console.error('Error saving waist entry:', error);
  }
}

export async function loadWaistEntries(): Promise<WaistEntry[]> {
  try {
    const data = await AsyncStorage.getItem(WAIST_ENTRIES_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (!Array.isArray(parsed)) {
        console.warn('[storage] Waist entries is not an array, resetting');
        return [];
      }
      const valid = parsed.filter((e: any) =>
        e && typeof e.date === 'string' && typeof e.waist === 'number' &&
        isFinite(e.waist) && typeof e.timestamp === 'number' && isFinite(e.timestamp)
      );
      if (valid.length !== parsed.length) {
        console.warn(`[storage] Filtered ${parsed.length - valid.length} malformed waist entries`);
      }
      return valid;
    }
  } catch (error) {
    console.error('[storage] Error loading waist entries:', error);
  }
  return [];
}

export async function deleteWaistEntry(date: string): Promise<void> {
  try {
    const entries = await loadWaistEntries();
    const filtered = entries.filter(e => e.date !== date);
    await AsyncStorage.setItem(WAIST_ENTRIES_KEY, JSON.stringify(filtered));
  } catch (error) {
    console.error('Error deleting waist entry:', error);
  }
}

export async function saveAllWaistEntries(entries: WaistEntry[]): Promise<void> {
  try {
    console.log('[storage] Saving all waist entries, count:', entries.length);
    await AsyncStorage.setItem(WAIST_ENTRIES_KEY, JSON.stringify(entries));
  } catch (error) {
    console.error('[storage] Error saving all waist entries:', error);
  }
}

// Exercise entries functions — unlike weight entries, multiple entries can share the same
// date (e.g. several walks in one day), so entries are keyed by id, not upserted by date.
export async function saveExerciseEntry(entry: ExerciseEntry): Promise<void> {
  try {
    const entries = await loadExerciseEntries();
    entries.push(entry);
    entries.sort((a, b) => b.timestamp - a.timestamp);
    await AsyncStorage.setItem(EXERCISE_ENTRIES_KEY, JSON.stringify(entries));
  } catch (error) {
    console.error('Error saving exercise entry:', error);
  }
}

export async function loadExerciseEntries(): Promise<ExerciseEntry[]> {
  try {
    const data = await AsyncStorage.getItem(EXERCISE_ENTRIES_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (!Array.isArray(parsed)) {
        console.warn('[storage] Exercise entries is not an array, resetting');
        return [];
      }
      return parsed.filter((e: any) =>
        e && typeof e.id === 'string' && typeof e.date === 'string' &&
        typeof e.category === 'string' &&
        typeof e.durationMinutes === 'number' && isFinite(e.durationMinutes) &&
        typeof e.timestamp === 'number' && isFinite(e.timestamp)
      );
    }
  } catch (error) {
    console.error('Error loading exercise entries:', error);
  }
  return [];
}

export async function loadExerciseEntriesForDate(date: string): Promise<ExerciseEntry[]> {
  const entries = await loadExerciseEntries();
  return entries.filter(e => e.date === date);
}

export async function updateExerciseEntry(updated: ExerciseEntry): Promise<void> {
  try {
    const entries = await loadExerciseEntries();
    const index = entries.findIndex(e => e.id === updated.id);
    if (index >= 0) {
      entries[index] = updated;
    } else {
      entries.push(updated);
    }
    entries.sort((a, b) => b.timestamp - a.timestamp);
    await AsyncStorage.setItem(EXERCISE_ENTRIES_KEY, JSON.stringify(entries));
  } catch (error) {
    console.error('Error updating exercise entry:', error);
  }
}

export async function deleteExerciseEntry(id: string): Promise<void> {
  try {
    const entries = await loadExerciseEntries();
    const filtered = entries.filter(e => e.id !== id);
    await AsyncStorage.setItem(EXERCISE_ENTRIES_KEY, JSON.stringify(filtered));
  } catch (error) {
    console.error('Error deleting exercise entry:', error);
  }
}

// Reset time functions
export async function saveResetTime(config: ResetTimeConfig): Promise<void> {
  try {
    await AsyncStorage.setItem(RESET_TIME_KEY, JSON.stringify(config));
  } catch (error) {
    console.error('Error saving reset time:', error);
  }
}

export async function loadResetTime(): Promise<ResetTimeConfig> {
  try {
    const data = await AsyncStorage.getItem(RESET_TIME_KEY);
    if (data) {
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Error loading reset time:', error);
  }
  // Default: midnight, disabled
  return { hour: 0, minute: 0, enabled: false };
}

export async function saveLastResetDate(date: string): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_RESET_DATE_KEY, date);
  } catch (error) {
    console.error('Error saving last reset date:', error);
  }
}

export async function loadLastResetDate(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(LAST_RESET_DATE_KEY);
  } catch (error) {
    console.error('Error loading last reset date:', error);
    return null;
  }
}

// Info hint functions
export async function hasSeenInfoHint(): Promise<boolean> {
  try {
    const data = await AsyncStorage.getItem(INFO_HINT_SEEN_KEY);
    return data === 'true';
  } catch (error) {
    console.error('Error checking info hint:', error);
    return false;
  }
}

export async function saveInfoHintSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(INFO_HINT_SEEN_KEY, 'true');
  } catch (error) {
    console.error('Error saving info hint seen:', error);
  }
}

export async function hasSeenGlp1Welcome(): Promise<boolean> {
  try {
    const data = await AsyncStorage.getItem(GLP1_WELCOME_SEEN_KEY);
    return data === 'true';
  } catch (error) {
    console.error('Error checking GLP-1 welcome:', error);
    return false;
  }
}

export async function saveGlp1WelcomeSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(GLP1_WELCOME_SEEN_KEY, 'true');
  } catch (error) {
    console.error('Error saving GLP-1 welcome seen:', error);
  }
}

export async function loadGlp1Appetite(date: string): Promise<Glp1AppetiteAnswer | null> {
  try {
    const data = await AsyncStorage.getItem(`${GLP1_APPETITE_PREFIX}${date}`);
    if (data === 'low' || data === 'okay' || data === 'hungry') {
      return data;
    }
    return null;
  } catch (error) {
    console.error('Error loading GLP-1 appetite:', error);
    return null;
  }
}

export async function saveGlp1Appetite(date: string, answer: Glp1AppetiteAnswer): Promise<void> {
  try {
    await AsyncStorage.setItem(`${GLP1_APPETITE_PREFIX}${date}`, answer);
  } catch (error) {
    console.error('Error saving GLP-1 appetite:', error);
  }
}

export async function getAllGlp1Appetite(): Promise<{ date: string; answer: Glp1AppetiteAnswer }[]> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const appetiteKeys = keys.filter((key) => key.startsWith(GLP1_APPETITE_PREFIX));
    const items = await AsyncStorage.multiGet(appetiteKeys);
    return items
      .map(([key, value]) => {
        if (value !== 'low' && value !== 'okay' && value !== 'hungry') {
          return null;
        }
        return {
          date: key.slice(GLP1_APPETITE_PREFIX.length),
          answer: value as Glp1AppetiteAnswer,
        };
      })
      .filter((item): item is { date: string; answer: Glp1AppetiteAnswer } => item !== null)
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    console.error('Error loading all GLP-1 appetite:', error);
    return [];
  }
}
