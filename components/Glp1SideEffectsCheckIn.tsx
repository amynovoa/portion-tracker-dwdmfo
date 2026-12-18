import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '@/styles/commonStyles';
import {
  GLP1_SIDE_EFFECT_KEYS,
  loadGlp1SideEffects,
  saveGlp1SideEffects,
  type Glp1SideEffectKey,
  type Glp1SideEffects,
} from '@/utils/glp1Storage';

type Props = {
  date: string;
};

export default function Glp1SideEffectsCheckIn({ date }: Props) {
  const { t } = useTranslation();
  const [entry, setEntry] = useState<Glp1SideEffects | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const saved = await loadGlp1SideEffects(date);
      if (active) setEntry(saved);
    })();
    return () => {
      active = false;
    };
  }, [date]);

  const update = async (next: Glp1SideEffects) => {
    setEntry(next);
    await saveGlp1SideEffects(next);
  };

  const toggle = (key: Glp1SideEffectKey) => {
    if (!entry) return;
    const next = { ...entry, [key]: !entry[key] };
    if (key === 'other' && entry.other) {
      next.otherText = '';
    }
    update(next);
  };

  if (!entry) return null;

  return (
    <View style={styles.wrapper}>
      <View style={styles.card}>
        <Text style={styles.title}>{t('glp1.sideEffectsToday')}</Text>
        <Text style={styles.hint}>{t('glp1.sideEffectsHint')}</Text>
        <View style={styles.list}>
          {GLP1_SIDE_EFFECT_KEYS.map((key) => {
            const selected = entry[key];
            return (
              <TouchableOpacity
                key={key}
                style={[styles.row, selected && styles.rowSelected]}
                onPress={() => toggle(key)}
                activeOpacity={0.75}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={t(`glp1.sideEffects.${key}`)}
              >
                <View style={[styles.box, selected && styles.boxSelected]}>
                  {selected ? <Text style={styles.check}>✓</Text> : null}
                </View>
                <Text style={[styles.label, selected && styles.labelSelected]}>
                  {t(`glp1.sideEffects.${key}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {entry.other ? (
          <TextInput
            style={styles.input}
            value={entry.otherText}
            onChangeText={(otherText) => update({ ...entry, otherText })}
            placeholder={t('glp1.sideEffectsOtherPlaceholder')}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={t('glp1.sideEffectsOtherPlaceholder')}
          />
        ) : null}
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
    marginBottom: 4,
  },
  hint: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 12,
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.background,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  rowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.highlight,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  boxSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  check: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  label: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  labelSelected: {
    color: colors.primary,
  },
  input: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.background,
  },
});
