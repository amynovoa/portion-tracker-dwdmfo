import React, { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { colors } from '@/styles/commonStyles';
import AppetiteCheckIn from '@/components/AppetiteCheckIn';
import Glp1SideEffectsCheckIn from '@/components/Glp1SideEffectsCheckIn';
import { getTodayString } from '@/utils/dateUtils';
import { loadGlp1Appetite, saveGlp1Appetite, type Glp1AppetiteAnswer } from '@/utils/storage';
import {
  isDoseDay,
  loadGlp1Doses,
  loadGlp1Medication,
  medicationHasSelection,
  upsertGlp1Dose,
  type Glp1Dose,
  type Glp1Medication,
} from '@/utils/glp1Storage';

type Props = {
  isToday: boolean;
};

export default function Glp1HomeSection({ isToday }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const today = getTodayString();
  const [appetiteAnswer, setAppetiteAnswer] = useState<Glp1AppetiteAnswer | null>(null);
  const [medication, setMedication] = useState<Glp1Medication | null>(null);
  const [todayDose, setTodayDose] = useState<Glp1Dose | null>(null);
  const [doseNote, setDoseNote] = useState('');
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    const [answer, med, doses] = await Promise.all([
      loadGlp1Appetite(today),
      loadGlp1Medication(),
      loadGlp1Doses(),
    ]);
    setAppetiteAnswer(answer);
    setMedication(med);
    const existing = doses.find((dose) => dose.date === today) ?? null;
    setTodayDose(existing);
    setDoseNote(existing?.note ?? '');
    setSaved(false);
  }, [today]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleAppetiteSelect = async (answer: Glp1AppetiteAnswer) => {
    setAppetiteAnswer(answer);
    await saveGlp1Appetite(today, answer);
  };

  const handleSaveDose = async () => {
    const next = await upsertGlp1Dose(today, doseNote.trim());
    setTodayDose(next);
    setSaved(true);
  };

  const showDose =
    isToday && medication && medicationHasSelection(medication) && isDoseDay(medication, today);

  return (
    <View>
      {isToday ? <AppetiteCheckIn answer={appetiteAnswer} onSelect={handleAppetiteSelect} /> : null}
      {isToday ? <Glp1SideEffectsCheckIn date={today} /> : null}

      {showDose ? (
        <View style={styles.wrapper}>
          <View style={styles.card}>
            <Text style={styles.title}>{t('glp1.doseTodayTitle')}</Text>
            <TextInput
              style={styles.input}
              value={doseNote}
              onChangeText={(value) => {
                setDoseNote(value);
                setSaved(false);
              }}
              placeholder={t('glp1.doseNotePlaceholder')}
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel={t('glp1.doseNote')}
            />
            <TouchableOpacity style={styles.primaryButton} onPress={handleSaveDose} activeOpacity={0.8}>
              <Text style={styles.primaryButtonText}>
                {todayDose ? t('glp1.updateDose') : t('glp1.logDose')}
              </Text>
            </TouchableOpacity>
            {saved || todayDose ? (
              <Text style={styles.saved}>{t('glp1.doseSaved')}</Text>
            ) : null}
          </View>
        </View>
      ) : null}

      <View style={styles.wrapper}>
        <TouchableOpacity
          style={styles.linkCard}
          onPress={() => router.push('/glp1-support')}
          activeOpacity={0.8}
        >
          <View style={styles.linkTextWrap}>
            <Text style={styles.linkTitle}>{t('glp1.openTracking')}</Text>
            <Text style={styles.linkHint}>{t('glp1.openTrackingHint')}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 16,
    paddingHorizontal: 14,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    marginBottom: 10,
  },
  hint: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.background,
    marginBottom: 10,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  saved: {
    marginTop: 8,
    textAlign: 'center',
    color: colors.success,
    fontSize: 13,
    fontWeight: '600',
  },
  linkCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  linkTextWrap: {
    flex: 1,
  },
  linkTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  linkHint: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  chevron: {
    fontSize: 22,
    color: colors.textSecondary,
    marginLeft: 8,
  },
});
