
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
  TextInput,
  Alert,
  Linking,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { colors } from '@/styles/commonStyles';
import {
  DEFAULT_GLP1_MEDICATION,
  deleteGlp1Dose,
  loadGlp1Doses,
  loadGlp1Medication,
  loadGlp1SupportEnabled,
  saveGlp1Medication,
  saveGlp1SupportEnabled,
  upsertGlp1Dose,
  type Glp1Dose,
  type Glp1Medication,
  type Glp1MedicationKind,
  type Glp1Schedule,
} from '@/utils/glp1Storage';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  shareGlp1ProviderSummary,
  startDateForSummaryPreset,
  type SummaryRangePreset,
} from '@/utils/glp1Summary';
import {
  formatDate,
  formatDisplayDate,
  getTodayString,
  parseDate,
  startDateForLastWeeks,
} from '@/utils/dateUtils';

const MEDICATION_KINDS: Glp1MedicationKind[] = ['semaglutide', 'tirzepatide', 'other'];
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

export default function Glp1SupportScreen() {
  const { t, i18n } = useTranslation();
  const [enabled, setEnabled] = useState(false);
  const [medication, setMedication] = useState<Glp1Medication>(DEFAULT_GLP1_MEDICATION);
  const [doses, setDoses] = useState<Glp1Dose[]>([]);
  const [doseDate, setDoseDate] = useState(getTodayString());
  const [doseNote, setDoseNote] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(Platform.OS === 'ios');
  const [rangePreset, setRangePreset] = useState<SummaryRangePreset>('2weeks');
  const [visitDate, setVisitDate] = useState(() => startDateForLastWeeks(4));
  const [showVisitPicker, setShowVisitPicker] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [providerQuestions, setProviderQuestions] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    const [supportOn, med, savedDoses] = await Promise.all([
      loadGlp1SupportEnabled(),
      loadGlp1Medication(),
      loadGlp1Doses(),
    ]);
    setEnabled(supportOn);
    setMedication(med);
    setDoses(savedDoses);
    const today = getTodayString();
    const existing = savedDoses.find((dose) => dose.date === today);
    setDoseDate(today);
    setDoseNote(existing?.note ?? '');
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const persistMedication = async (next: Glp1Medication, syncReminder = true) => {
    setMedication(next);
    try {
      await saveGlp1Medication(next, { syncReminder });
    } catch (error: any) {
      if (error?.name === 'PERMISSION_DENIED' || error?.message === 'PERMISSION_DENIED') {
        setMedication({ ...next, reminderEnabled: false });
        Alert.alert(t('dailyReminder.permissionRequiredTitle'), t('glp1.reminderPermissionMessage'), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('dailyReminder.openSettings'), onPress: () => Linking.openSettings() },
        ]);
      } else {
        Alert.alert(t('common.error'), t('glp1.saveError'));
      }
    }
  };

  const handleToggleSupport = async (value: boolean) => {
    setSaving(true);
    try {
      await saveGlp1SupportEnabled(value);
      setEnabled(value);
    } catch (error: any) {
      if (error?.name === 'PERMISSION_DENIED' || error?.message === 'PERMISSION_DENIED') {
        Alert.alert(t('dailyReminder.permissionRequiredTitle'), t('glp1.reminderPermissionMessage'), [
          { text: t('common.ok') },
        ]);
      } else {
        Alert.alert(t('common.error'), t('glp1.saveError'));
      }
    } finally {
      setSaving(false);
    }
  };

  const applyDoseDate = (nextDate: string) => {
    setDoseDate(nextDate);
    const existing = doses.find((dose) => dose.date === nextDate);
    setDoseNote(existing?.note ?? '');
  };

  const handleDoseDateChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (event.type === 'dismissed' || !date) return;
    applyDoseDate(formatDate(date));
  };

  const handleSelectDose = (dose: Glp1Dose) => {
    setDoseDate(dose.date);
    setDoseNote(dose.note);
  };

  const handleLogDose = async () => {
    try {
      const next = await upsertGlp1Dose(doseDate, doseNote.trim());
      setDoses((current) => {
        const without = current.filter((dose) => dose.date !== doseDate);
        return [next, ...without].sort((a, b) => b.date.localeCompare(a.date));
      });
      setDoseNote(next.note);
    } catch (error) {
      console.error('Error saving GLP-1 dose:', error);
      Alert.alert(t('common.error'), t('glp1.saveError'));
    }
  };

  const handleDeleteDose = (dose: Glp1Dose) => {
    Alert.alert(t('glp1.deleteDoseTitle'), t('glp1.deleteDoseMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('glp1.deleteDose'),
        style: 'destructive',
        onPress: async () => {
          await deleteGlp1Dose(dose.id);
          setDoses((current) => current.filter((item) => item.id !== dose.id));
          if (dose.date === doseDate) {
            setDoseNote('');
          }
        },
      },
    ]);
  };

  const handleVisitDateChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowVisitPicker(false);
    }
    if (event.type === 'dismissed' || !date) return;
    setVisitDate(formatDate(date));
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      const endDate = getTodayString();
      await shareGlp1ProviderSummary({
        startDate: startDateForSummaryPreset(rangePreset, visitDate, endDate),
        endDate,
        rangePreset,
        patientName,
        providerQuestions,
      });
    } catch (error) {
      console.error('Error sharing GLP-1 summary:', error);
      Alert.alert(t('common.error'), t('glp1.shareError'));
    } finally {
      setSharing(false);
    }
  };

  const Chip = ({
    label,
    selected,
    onPress,
  }: {
    label: string;
    selected: boolean;
    onPress: () => void;
  }) => (
    <TouchableOpacity
      style={[styles.chip, selected && styles.chipSelected]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: t('glp1.settingsTitle'),
          headerBackTitle: t('settings.title'),
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
        }}
      />
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.section}>
            <View style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.sectionTitle}>{t('glp1.supportToggle')}</Text>
                <Text style={styles.description}>{t('glp1.supportToggleHint')}</Text>
              </View>
              <Switch
                value={enabled}
                onValueChange={handleToggleSupport}
                trackColor={{ false: '#4a4a4a', true: colors.primary }}
                thumbColor="#fff"
                disabled={saving}
              />
            </View>
            <Text style={styles.trackingNote}>{t('glp1.trackingOnly')}</Text>
          </View>

          {enabled ? (
            <>
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('glp1.medicationLabel')}</Text>
                <View style={styles.chipWrap}>
                  {MEDICATION_KINDS.map((kind) => (
                    <Chip
                      key={kind}
                      label={t(`glp1.medication.${kind}`)}
                      selected={medication.kind === kind}
                      onPress={() => persistMedication({ ...medication, kind })}
                    />
                  ))}
                </View>
                {medication.kind === 'other' ? (
                  <TextInput
                    style={styles.input}
                    value={medication.otherText}
                    onChangeText={(otherText) => persistMedication({ ...medication, otherText }, false)}
                    placeholder={t('glp1.medicationOtherPlaceholder')}
                    placeholderTextColor={colors.textSecondary}
                  />
                ) : null}
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('glp1.scheduleLabel')}</Text>
                <View style={styles.chipWrap}>
                  {(['weekly', 'daily'] as Glp1Schedule[]).map((schedule) => (
                    <Chip
                      key={schedule}
                      label={schedule === 'weekly' ? t('glp1.scheduleWeekly') : t('glp1.scheduleDaily')}
                      selected={medication.schedule === schedule}
                      onPress={() => persistMedication({ ...medication, schedule })}
                    />
                  ))}
                </View>
                {medication.schedule === 'weekly' ? (
                  <>
                    <Text style={styles.fieldLabel}>{t('glp1.weeklyDay')}</Text>
                    <View style={styles.chipWrap}>
                      {WEEKDAYS.map((day) => (
                        <Chip
                          key={day}
                          label={t(`glp1.weekdaysShort.${day}`)}
                          selected={medication.weeklyDay === day}
                          onPress={() => persistMedication({ ...medication, weeklyDay: day })}
                        />
                      ))}
                    </View>
                  </>
                ) : null}

                <View style={[styles.row, { marginTop: 8 }]}>
                  <View style={styles.rowText}>
                    <Text style={styles.fieldLabel}>{t('glp1.doseReminder')}</Text>
                    <Text style={styles.description}>{t('glp1.doseReminderHint')}</Text>
                  </View>
                  <Switch
                    value={medication.reminderEnabled}
                    onValueChange={(reminderEnabled) => persistMedication({ ...medication, reminderEnabled })}
                    trackColor={{ false: '#4a4a4a', true: colors.primary }}
                    thumbColor="#fff"
                  />
                </View>
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('glp1.doseLogTitle')}</Text>
                <Text style={styles.description}>{t('glp1.doseLogHint')}</Text>
                <Text style={styles.fieldLabel}>{t('glp1.doseDateLabel')}</Text>
                <View style={styles.dateRow}>
                  <TouchableOpacity
                    style={styles.dateButton}
                    onPress={() => setShowDatePicker(true)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.dateButtonText}>
                      {formatDisplayDate(doseDate, i18n.language)}
                    </Text>
                  </TouchableOpacity>
                  {showDatePicker ? (
                    <DateTimePicker
                      value={parseDate(doseDate)}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'compact' : 'default'}
                      maximumDate={new Date()}
                      onChange={handleDoseDateChange}
                    />
                  ) : null}
                </View>
                <Text style={styles.fieldLabel}>{t('glp1.doseNote')}</Text>
                <TextInput
                  style={styles.input}
                  value={doseNote}
                  onChangeText={setDoseNote}
                  placeholder={t('glp1.doseNotePlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  autoCorrect={false}
                />
                <TouchableOpacity style={styles.primaryButton} onPress={handleLogDose} activeOpacity={0.8}>
                  <Text style={styles.primaryButtonText}>
                    {doses.some((dose) => dose.date === doseDate)
                      ? t('glp1.updateDose')
                      : t('glp1.logDose')}
                  </Text>
                </TouchableOpacity>
                {doses.length === 0 ? (
                  <Text style={[styles.description, { marginTop: 12 }]}>{t('glp1.noDosesYet')}</Text>
                ) : (
                  doses.map((dose) => (
                    <View key={dose.id} style={styles.doseRow}>
                      <TouchableOpacity
                        style={{ flex: 1 }}
                        onPress={() => handleSelectDose(dose)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.doseDate}>{formatDisplayDate(dose.date, i18n.language)}</Text>
                        <Text style={styles.doseNote}>
                          {dose.note.trim() ? dose.note : t('glp1.noDoseNote')}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleDeleteDose(dose)} hitSlop={8}>
                        <Text style={styles.deleteText}>{t('glp1.deleteDose')}</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('glp1.summaryTitle')}</Text>
                <Text style={styles.description}>{t('glp1.summaryHint')}</Text>
                <View style={[styles.chipWrap, { marginTop: 12 }]}>
                  <Chip
                    label={t('glp1.summaryWeeks', { count: 2 })}
                    selected={rangePreset === '2weeks'}
                    onPress={() => setRangePreset('2weeks')}
                  />
                  <Chip
                    label={t('glp1.summaryWeeks', { count: 4 })}
                    selected={rangePreset === '4weeks'}
                    onPress={() => setRangePreset('4weeks')}
                  />
                  <Chip
                    label={t('glp1.summarySinceVisit')}
                    selected={rangePreset === 'sinceVisit'}
                    onPress={() => setRangePreset('sinceVisit')}
                  />
                </View>
                {rangePreset === 'sinceVisit' ? (
                  <>
                    <Text style={styles.fieldLabel}>{t('glp1.summaryVisitDate')}</Text>
                    <View style={styles.dateRow}>
                      <TouchableOpacity
                        style={styles.dateButton}
                        onPress={() => setShowVisitPicker(true)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.dateButtonText}>
                          {formatDisplayDate(visitDate, i18n.language)}
                        </Text>
                      </TouchableOpacity>
                      {showVisitPicker || Platform.OS === 'ios' ? (
                        <DateTimePicker
                          value={parseDate(visitDate)}
                          mode="date"
                          display={Platform.OS === 'ios' ? 'compact' : 'default'}
                          maximumDate={new Date()}
                          onChange={handleVisitDateChange}
                        />
                      ) : null}
                    </View>
                  </>
                ) : null}
                <Text style={styles.fieldLabel}>{t('glp1.summaryNameLabel')}</Text>
                <TextInput
                  style={styles.input}
                  value={patientName}
                  onChangeText={setPatientName}
                  placeholder={t('glp1.summaryNamePlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  autoCorrect={false}
                />
                <Text style={styles.privacyNote}>{t('glp1.summaryNameHint')}</Text>
                <Text style={styles.fieldLabel}>{t('glp1.summaryQuestionsLabel')}</Text>
                <TextInput
                  style={[styles.input, styles.questionsInput]}
                  value={providerQuestions}
                  onChangeText={setProviderQuestions}
                  placeholder={t('glp1.summaryQuestionsPlaceholder')}
                  placeholderTextColor={colors.textSecondary}
                  multiline
                  textAlignVertical="top"
                />
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={handleShare}
                  activeOpacity={0.8}
                  disabled={sharing}
                >
                  {sharing ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.primaryButtonText}>{t('glp1.shareSummary')}</Text>
                  )}
                </TouchableOpacity>
                <Text style={styles.privacyNote}>{t('glp1.summaryPrivacy')}</Text>
              </View>
            </>
          ) : null}
          <View style={{ height: 40 }} />
        </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    padding: 20,
    paddingBottom: 40,
  },
  section: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  trackingNote: {
    marginTop: 12,
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowText: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
    marginTop: 12,
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  dateButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: colors.background,
  },
  dateButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  input: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.background,
  },
  primaryButton: {
    marginTop: 14,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  doseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 12,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  doseDate: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  doseNote: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 2,
  },
  deleteText: {
    color: colors.error,
    fontSize: 13,
    fontWeight: '600',
  },
  privacyNote: {
    marginTop: 10,
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  questionsInput: {
    minHeight: 88,
    paddingTop: 10,
  },
});
