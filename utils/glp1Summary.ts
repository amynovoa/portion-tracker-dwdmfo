import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import i18n from '@/utils/i18n';
import {
  getAllDailyPortions,
  getAllGlp1Appetite,
  loadExerciseEntries,
  loadProfile,
  loadWeightEntries,
  type Glp1AppetiteAnswer,
} from '@/utils/storage';
import {
  getAllGlp1SideEffects,
  isDoseDay,
  loadGlp1Doses,
  loadGlp1Medication,
  medicationHasSelection,
  type Glp1Medication,
  type Glp1SideEffectKey,
  type Glp1SideEffects,
  GLP1_SIDE_EFFECT_KEYS,
} from '@/utils/glp1Storage';
import { listDatesInclusive, startDateForLastWeeks, getTodayString } from '@/utils/dateUtils';
import { loadWeightUnit, type WeightUnit } from '@/utils/weightUnit';
import type { DailyPortions, ExerciseEntry, WeightEntry } from '@/types';

export type SummaryRangePreset = '2weeks' | '4weeks' | 'sinceVisit';

export interface ShareGlp1SummaryOptions {
  startDate: string;
  endDate: string;
  rangePreset: SummaryRangePreset;
  patientName?: string;
  providerQuestions?: string;
}

const FOOD_GROUP_KEYS = [
  { key: 'veggies' as const, labelKey: 'glp1.summaryFoodVeggies' },
  { key: 'fruits' as const, labelKey: 'glp1.summaryFoodFruit' },
  { key: 'protein' as const, labelKey: 'glp1.summaryFoodProtein' },
  { key: 'wholeGrains' as const, labelKey: 'glp1.summaryFoodGrains' },
  { key: 'fats' as const, labelKey: 'glp1.summaryFoodFats' },
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatShortDate(date: string): string {
  const locale = i18n.language?.startsWith('es') ? 'es-ES' : 'en-US';
  return new Date(`${date}T00:00:00`).toLocaleDateString(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function medicationLabel(medication: Glp1Medication): string {
  if (!medicationHasSelection(medication)) {
    return i18n.t('glp1.summaryNotSet');
  }
  if (medication.kind === 'other') {
    return medication.otherText.trim();
  }
  return i18n.t(`glp1.medication.${medication.kind}`);
}

function appetiteLabel(answer: Glp1AppetiteAnswer | undefined): string {
  if (!answer) return i18n.t('glp1.summaryDash');
  return i18n.t(`glp1.appetite.${answer}`);
}

function sideEffectLine(entry: Glp1SideEffects | undefined): string {
  if (!entry) return i18n.t('glp1.summaryDash');
  const labels = GLP1_SIDE_EFFECT_KEYS.filter((key) => entry[key]).map((key: Glp1SideEffectKey) => {
    if (key === 'other' && entry.otherText.trim()) {
      return `${i18n.t('glp1.sideEffects.other')}: ${entry.otherText.trim()}`;
    }
    return i18n.t(`glp1.sideEffects.${key}`);
  });
  return labels.length ? labels.join(', ') : i18n.t('glp1.summaryNone');
}

function average(values: number[]): string {
  if (values.length === 0) return i18n.t('glp1.summaryDash');
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return mean.toFixed(1);
}

function hasPortionActivity(portions: DailyPortions | undefined): boolean {
  if (!portions) return false;
  return (
    portions.portions.protein +
      portions.portions.veggies +
      portions.portions.fruits +
      portions.portions.wholeGrains +
      portions.portions.nutsSeeds +
      portions.portions.fats +
      portions.portions.water +
      portions.portions.exercise +
      portions.portions.alcohol >
    0
  );
}

function hasCheckedSideEffects(entry: Glp1SideEffects | undefined): boolean {
  if (!entry) return false;
  return GLP1_SIDE_EFFECT_KEYS.some((key) => entry[key]) || entry.otherText.trim().length > 0;
}

function foodPortionTotal(portions: DailyPortions): number {
  return (
    portions.portions.protein +
    portions.portions.veggies +
    portions.portions.fruits +
    portions.portions.wholeGrains +
    portions.portions.nutsSeeds +
    portions.portions.fats
  );
}

function formatWeightValue(weight: number, unit: WeightUnit): string {
  const rounded = Math.round(weight * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return `${text} ${unit}`;
}

export function startDateForSummaryPreset(
  preset: SummaryRangePreset,
  visitDate: string,
  endDate: string = getTodayString()
): string {
  if (preset === '2weeks') return startDateForLastWeeks(2, endDate);
  if (preset === '4weeks') return startDateForLastWeeks(4, endDate);
  return visitDate <= endDate ? visitDate : endDate;
}

export async function shareGlp1ProviderSummary(options: ShareGlp1SummaryOptions): Promise<void> {
  const endDate = options.endDate || getTodayString();
  const startDate = options.startDate <= endDate ? options.startDate : endDate;
  const dates = listDatesInclusive(startDate, endDate);
  const totalDays = dates.length;
  const patientName = options.patientName?.trim() ?? '';
  const providerQuestions = options.providerQuestions?.trim() ?? '';

  const [profile, medication, doses, sideEffects, appetite, portions, weights, exercises, weightUnit] =
    await Promise.all([
      loadProfile(),
      loadGlp1Medication(),
      loadGlp1Doses(),
      getAllGlp1SideEffects(),
      getAllGlp1Appetite(),
      getAllDailyPortions(),
      loadWeightEntries(),
      loadExerciseEntries(),
      loadWeightUnit(),
    ]);

  const inRange = (date: string) => date >= startDate && date <= endDate;

  const doseByDate = new Map(doses.filter((dose) => inRange(dose.date)).map((dose) => [dose.date, dose]));
  const sideByDate = new Map(sideEffects.filter((entry) => inRange(entry.date)).map((entry) => [entry.date, entry]));
  const appetiteByDate = new Map(
    appetite.filter((entry) => inRange(entry.date)).map((entry) => [entry.date, entry.answer])
  );
  const portionsByDate = new Map(
    portions.filter((entry) => inRange(entry.date)).map((entry) => [entry.date, entry])
  );
  const exerciseDates = new Set(
    exercises.filter((entry: ExerciseEntry) => inRange(entry.date)).map((entry) => entry.date)
  );
  const weightByDate = new Map<string, WeightEntry>();
  weights
    .filter((entry) => inRange(entry.date))
    .sort((a, b) => a.timestamp - b.timestamp)
    .forEach((entry) => {
      weightByDate.set(entry.date, entry);
    });

  const scheduledDoses = dates.filter((date) => isDoseDay(medication, date)).length;
  const loggedDoses = doseByDate.size;
  const latestDose = doses
    .filter((dose) => dose.date <= endDate)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const currentDoseNote = latestDose?.note.trim()
    ? latestDose.note.trim()
    : i18n.t('glp1.summaryDash');

  const sideEffectCounts = Object.fromEntries(
    GLP1_SIDE_EFFECT_KEYS.map((key) => [
      key,
      dates.filter((date) => sideByDate.get(date)?.[key]).length,
    ])
  ) as Record<Glp1SideEffectKey, number>;

  const waterValues: number[] = [];
  const proteinValues: number[] = [];
  const foodGroupValues: Record<string, number[]> = {
    veggies: [],
    fruits: [],
    protein: [],
    wholeGrains: [],
    fats: [],
  };

  const appetiteCounts = { low: 0, okay: 0, hungry: 0 };
  dates.forEach((date) => {
    const answer = appetiteByDate.get(date);
    if (answer) appetiteCounts[answer] += 1;
    const dayPortions = portionsByDate.get(date);
    if (!hasPortionActivity(dayPortions)) return;
    waterValues.push(dayPortions!.portions.water);
    proteinValues.push(dayPortions!.portions.protein);
    foodGroupValues.veggies.push(dayPortions!.portions.veggies);
    foodGroupValues.fruits.push(dayPortions!.portions.fruits);
    foodGroupValues.protein.push(dayPortions!.portions.protein);
    foodGroupValues.wholeGrains.push(dayPortions!.portions.wholeGrains);
    foodGroupValues.fats.push(dayPortions!.portions.fats);
  });

  const daysWithEntries = dates.filter((date) => {
    const dayPortions = portionsByDate.get(date);
    return (
      doseByDate.has(date) ||
      hasCheckedSideEffects(sideByDate.get(date)) ||
      Boolean(appetiteByDate.get(date)) ||
      hasPortionActivity(dayPortions) ||
      weightByDate.has(date) ||
      exerciseDates.has(date) ||
      (dayPortions?.portions.exercise ?? 0) > 0
    );
  });

  const exerciseDayCount = dates.filter(
    (date) => exerciseDates.has(date) || (portionsByDate.get(date)?.portions.exercise ?? 0) > 0
  ).length;

  const weightDates = Array.from(weightByDate.keys()).sort();
  const startWeight = weightDates.length ? weightByDate.get(weightDates[0]) : undefined;
  const endWeight = weightDates.length ? weightByDate.get(weightDates[weightDates.length - 1]) : undefined;

  const proteinTarget = profile?.portionTargets.protein ?? 0;
  const dash = i18n.t('glp1.summaryDash');

  const topSnapshotLines = [
    escapeHtml(
      i18n.t('glp1.summaryDosesVsScheduled', { logged: loggedDoses, scheduled: scheduledDoses })
    ),
    escapeHtml(i18n.t('glp1.summaryCurrentDoseNote', { note: currentDoseNote })),
  ];
  const sideEffectLines = GLP1_SIDE_EFFECT_KEYS.map((key) =>
    escapeHtml(
      i18n.t('glp1.summarySideEffectDays', {
        label: i18n.t(`glp1.sideEffects.${key}`),
        count: sideEffectCounts[key],
        total: totalDays,
      })
    )
  );
  const midSnapshotLines = [
    escapeHtml(i18n.t('glp1.summaryAvgWater', { value: average(waterValues) })),
    escapeHtml(
      i18n.t('glp1.summaryAvgProtein', {
        value: proteinTarget ? `${average(proteinValues)} / ${proteinTarget}` : average(proteinValues),
      })
    ),
    escapeHtml(
      i18n.t('glp1.summaryAppetiteCounts', {
        low: appetiteCounts.low,
        okay: appetiteCounts.okay,
        hungry: appetiteCounts.hungry,
      })
    ),
  ];
  const foodGroupLines = FOOD_GROUP_KEYS.map((group) =>
    escapeHtml(
      i18n.t('glp1.summaryFoodGroupAvg', {
        label: i18n.t(group.labelKey),
        value: average(foodGroupValues[group.key]),
      })
    )
  );
  const closingSnapshotLines: string[] = [];

  if (startWeight && endWeight) {
    closingSnapshotLines.push(
      escapeHtml(
        i18n.t('glp1.summaryWeight', {
          start: formatWeightValue(startWeight.weight, weightUnit),
          end: formatWeightValue(endWeight.weight, weightUnit),
        })
      )
    );
  }
  if (exerciseDayCount > 0) {
    closingSnapshotLines.push(escapeHtml(i18n.t('glp1.summaryExerciseDays', { count: exerciseDayCount })));
  }
  closingSnapshotLines.push(
    escapeHtml(i18n.t('glp1.summaryDaysLogged', { logged: daysWithEntries.length, total: totalDays }))
  );

  const dayRows = daysWithEntries
    .map((date) => {
      const dayPortions = portionsByDate.get(date);
      const protein = dayPortions?.portions.protein;
      const water = dayPortions?.portions.water;
      const foodTotal = dayPortions ? foodPortionTotal(dayPortions) : undefined;
      const proteinCell =
        typeof protein === 'number'
          ? `${protein}${proteinTarget ? ` / ${proteinTarget}` : ''}`
          : dash;
      const waterCell = typeof water === 'number' ? String(water) : dash;
      const portionsCell = typeof foodTotal === 'number' ? String(foodTotal) : dash;
      const dose = doseByDate.get(date);
      const doseCell = dose ? (dose.note.trim() ? dose.note.trim() : dash) : dash;
      return `<tr>
        <td>${escapeHtml(formatShortDate(date))}</td>
        <td>${escapeHtml(doseCell)}</td>
        <td>${escapeHtml(sideEffectLine(sideByDate.get(date)))}</td>
        <td>${escapeHtml(appetiteLabel(appetiteByDate.get(date)))}</td>
        <td>${escapeHtml(proteinCell)}</td>
        <td>${escapeHtml(waterCell)}</td>
        <td>${escapeHtml(portionsCell)}</td>
      </tr>`;
    })
    .join('');

  const scheduleLabel =
    medication.schedule === 'daily'
      ? i18n.t('glp1.scheduleDaily')
      : `${i18n.t('glp1.scheduleWeekly')} (${i18n.t(`glp1.weekdays.${medication.weeklyDay}`)})`;

  const rangeLabel =
    options.rangePreset === 'sinceVisit'
      ? i18n.t('glp1.summaryRangeVisit', { start: formatShortDate(startDate), end: formatShortDate(endDate) })
      : i18n.t('glp1.summaryRange', {
          weeks: options.rangePreset === '4weeks' ? 4 : 2,
          start: formatShortDate(startDate),
          end: formatShortDate(endDate),
        });

  const questionsHtml = providerQuestions
    ? `<h2>${escapeHtml(i18n.t('glp1.summaryQuestionsHeading'))}</h2>
  <p>${escapeHtml(providerQuestions).replace(/\n/g, '<br/>')}</p>`
    : '';

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(i18n.t('glp1.summaryTitle'))}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1A2E28; padding: 24px; font-size: 12px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    h2 { font-size: 14px; margin: 20px 0 8px; }
    p, td, th, li { font-size: 12px; line-height: 1.4; }
    .name { font-size: 14px; font-weight: 600; margin: 0 0 8px; }
    .meta { color: #5C7369; margin-bottom: 16px; }
    .box { background: #F8FAF9; border: 1px solid #E2EBE6; border-radius: 8px; padding: 12px 14px; margin: 12px 0 8px; }
    .box h3 { font-size: 12px; margin: 10px 0 4px; }
    .box ul { margin: 0 0 8px; padding-left: 18px; }
    .box li { margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #E2EBE6; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #F8FAF9; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #E2EBE6; font-size: 11px; color: #5C7369; }
  </style>
</head>
<body>
  <h1>${escapeHtml(i18n.t('glp1.summaryTitle'))}</h1>
  ${patientName ? `<p class="name">${escapeHtml(patientName)}</p>` : ''}
  <p class="meta">${escapeHtml(rangeLabel)}</p>
  <p><strong>${escapeHtml(i18n.t('glp1.medicationLabel'))}:</strong> ${escapeHtml(medicationLabel(medication))}<br/>
  <strong>${escapeHtml(i18n.t('glp1.scheduleLabel'))}:</strong> ${escapeHtml(scheduleLabel)}</p>

  <div class="box">
    <h2 style="margin-top:0">${escapeHtml(i18n.t('glp1.summaryBoxHeading'))}</h2>
    <ul>${topSnapshotLines.map((line) => `<li>${line}</li>`).join('')}</ul>
    <h3>${escapeHtml(i18n.t('glp1.sideEffectsTitle'))}</h3>
    <ul>${sideEffectLines.map((line) => `<li>${line}</li>`).join('')}</ul>
    <ul>${midSnapshotLines.map((line) => `<li>${line}</li>`).join('')}</ul>
    <h3>${escapeHtml(i18n.t('glp1.summaryFoodGroupsHeading'))}</h3>
    <ul>${foodGroupLines.map((line) => `<li>${line}</li>`).join('')}</ul>
    <ul>${closingSnapshotLines.map((line) => `<li>${line}</li>`).join('')}</ul>
  </div>

  <h2>${escapeHtml(i18n.t('glp1.summaryDailyHeading'))}</h2>
  ${
    dayRows
      ? `<table>
    <thead>
      <tr>
        <th>${escapeHtml(i18n.t('glp1.summaryDate'))}</th>
        <th>${escapeHtml(i18n.t('glp1.doseNote'))}</th>
        <th>${escapeHtml(i18n.t('glp1.sideEffectsTitle'))}</th>
        <th>${escapeHtml(i18n.t('glp1.appetiteHeading'))}</th>
        <th>${escapeHtml(i18n.t('glp1.summaryProtein'))}</th>
        <th>${escapeHtml(i18n.t('glp1.summaryWater'))}</th>
        <th>${escapeHtml(i18n.t('glp1.summaryPortions'))}</th>
      </tr>
    </thead>
    <tbody>${dayRows}</tbody>
  </table>`
      : `<p>${escapeHtml(i18n.t('glp1.summaryNoDays'))}</p>`
  }

  ${questionsHtml}

  <p class="footer">${escapeHtml(i18n.t('glp1.summaryFooter'))}</p>
</body>
</html>`;

  const file = await Print.printToFileAsync({ html });
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('SHARING_UNAVAILABLE');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: i18n.t('glp1.summaryShareTitle'),
  });
  if (Platform.OS === 'web') {
    console.log('GLP-1 summary shared (web)');
  }
}
