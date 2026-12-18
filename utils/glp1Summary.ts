import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import i18n from '@/utils/i18n';
import { getAllDailyPortions, getAllGlp1Appetite, loadProfile, type Glp1AppetiteAnswer } from '@/utils/storage';
import {
  getAllGlp1SideEffects,
  loadGlp1Doses,
  loadGlp1Medication,
  medicationHasSelection,
  type Glp1Medication,
  type Glp1SideEffectKey,
  type Glp1SideEffects,
  GLP1_SIDE_EFFECT_KEYS,
} from '@/utils/glp1Storage';
import { listDatesInclusive, startDateForLastWeeks, getTodayString } from '@/utils/dateUtils';

export type SummaryWeeks = 2 | 4;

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

export async function shareGlp1ProviderSummary(weeks: SummaryWeeks): Promise<void> {
  const endDate = getTodayString();
  const startDate = startDateForLastWeeks(weeks, endDate);
  const dates = listDatesInclusive(startDate, endDate);

  const [profile, medication, doses, sideEffects, appetite, portions] = await Promise.all([
    loadProfile(),
    loadGlp1Medication(),
    loadGlp1Doses(),
    getAllGlp1SideEffects(),
    getAllGlp1Appetite(),
    getAllDailyPortions(),
  ]);

  const doseByDate = new Map(doses.map((dose) => [dose.date, dose]));
  const sideByDate = new Map(sideEffects.map((entry) => [entry.date, entry]));
  const appetiteByDate = new Map(appetite.map((entry) => [entry.date, entry.answer]));
  const portionsByDate = new Map(portions.map((entry) => [entry.date, entry]));
  const proteinTarget = profile?.portionTargets.protein ?? 0;
  const proteinValues: number[] = [];
  const portionTotals: number[] = [];

  const doseRows = dates
    .filter((date) => doseByDate.has(date))
    .map((date) => {
      const dose = doseByDate.get(date)!;
      const note = dose.note.trim() ? escapeHtml(dose.note.trim()) : i18n.t('glp1.summaryDash');
      return `<tr><td>${escapeHtml(formatShortDate(date))}</td><td>${note}</td></tr>`;
    })
    .join('');

  const dayRows = dates
    .map((date) => {
      const dayPortions = portionsByDate.get(date);
      const protein = dayPortions?.portions.protein;
      const totalLogged = dayPortions
        ? dayPortions.portions.protein +
          dayPortions.portions.veggies +
          dayPortions.portions.fruits +
          dayPortions.portions.wholeGrains +
          dayPortions.portions.nutsSeeds +
          dayPortions.portions.fats +
          dayPortions.portions.water
        : undefined;
      if (typeof protein === 'number') proteinValues.push(protein);
      if (typeof totalLogged === 'number') portionTotals.push(totalLogged);
      const proteinCell =
        typeof protein === 'number'
          ? `${protein}${proteinTarget ? ` / ${proteinTarget}` : ''}`
          : i18n.t('glp1.summaryDash');
      const portionsCell =
        typeof totalLogged === 'number' ? String(totalLogged) : i18n.t('glp1.summaryDash');
      return `<tr>
        <td>${escapeHtml(formatShortDate(date))}</td>
        <td>${escapeHtml(sideEffectLine(sideByDate.get(date)))}</td>
        <td>${escapeHtml(appetiteLabel(appetiteByDate.get(date)))}</td>
        <td>${escapeHtml(proteinCell)}</td>
        <td>${escapeHtml(portionsCell)}</td>
      </tr>`;
    })
    .join('');

  const scheduleLabel =
    medication.schedule === 'daily'
      ? i18n.t('glp1.scheduleDaily')
      : `${i18n.t('glp1.scheduleWeekly')} (${i18n.t(`glp1.weekdays.${medication.weeklyDay}`)})`;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(i18n.t('glp1.summaryTitle'))}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1A2E28; padding: 24px; font-size: 12px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    h2 { font-size: 14px; margin: 20px 0 8px; }
    p, td, th { font-size: 12px; line-height: 1.4; }
    .meta { color: #5C7369; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #E2EBE6; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #F8FAF9; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #E2EBE6; font-size: 11px; color: #5C7369; }
  </style>
</head>
<body>
  <h1>${escapeHtml(i18n.t('glp1.summaryTitle'))}</h1>
  <p class="meta">${escapeHtml(i18n.t('glp1.summaryRange', { weeks, start: formatShortDate(startDate), end: formatShortDate(endDate) }))}</p>
  <p><strong>${escapeHtml(i18n.t('glp1.medicationLabel'))}:</strong> ${escapeHtml(medicationLabel(medication))}<br/>
  <strong>${escapeHtml(i18n.t('glp1.scheduleLabel'))}:</strong> ${escapeHtml(scheduleLabel)}</p>

  <h2>${escapeHtml(i18n.t('glp1.summaryDosesHeading'))}</h2>
  ${
    doseRows
      ? `<table><thead><tr><th>${escapeHtml(i18n.t('glp1.summaryDate'))}</th><th>${escapeHtml(i18n.t('glp1.doseNote'))}</th></tr></thead><tbody>${doseRows}</tbody></table>`
      : `<p>${escapeHtml(i18n.t('glp1.summaryNoDoses'))}</p>`
  }

  <h2>${escapeHtml(i18n.t('glp1.summaryDailyHeading'))}</h2>
  <table>
    <thead>
      <tr>
        <th>${escapeHtml(i18n.t('glp1.summaryDate'))}</th>
        <th>${escapeHtml(i18n.t('glp1.sideEffectsTitle'))}</th>
        <th>${escapeHtml(i18n.t('glp1.appetiteHeading'))}</th>
        <th>${escapeHtml(i18n.t('glp1.summaryProtein'))}</th>
        <th>${escapeHtml(i18n.t('glp1.summaryPortions'))}</th>
      </tr>
    </thead>
    <tbody>${dayRows}</tbody>
  </table>
  <p>${escapeHtml(i18n.t('glp1.summaryProteinAvg'))}: ${average(proteinValues)}${proteinTarget ? ` / ${proteinTarget}` : ''}<br/>
  ${escapeHtml(i18n.t('glp1.summaryPortionsAvg'))}: ${average(portionTotals)}</p>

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
