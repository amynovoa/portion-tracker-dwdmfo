import * as Notifications from 'expo-notifications';
import i18n from '@/utils/i18n';
import {
  checkNotificationPermissions,
  requestNotificationPermissions,
  setupNotificationChannel,
  NOTIFICATION_CHANNEL_ID,
} from '@/utils/notificationManager';
import type { Glp1Medication } from '@/utils/glp1Storage';

const GLP1_DOSE_REMINDER_ID = 'glp1_dose_reminder';

export async function cancelGlp1DoseReminder(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(GLP1_DOSE_REMINDER_ID);
  } catch (error) {
    console.error('Error cancelling GLP-1 dose reminder:', error);
  }
}

export async function syncGlp1DoseReminder(medication: Glp1Medication): Promise<void> {
  if (!medication.reminderEnabled) {
    await cancelGlp1DoseReminder();
    return;
  }

  let hasPermission = await checkNotificationPermissions();
  if (!hasPermission) {
    hasPermission = await requestNotificationPermissions();
  }
  if (!hasPermission) {
    await cancelGlp1DoseReminder();
    const error = new Error('PERMISSION_DENIED');
    error.name = 'PERMISSION_DENIED';
    throw error;
  }

  await setupNotificationChannel();
  await cancelGlp1DoseReminder();

  const hour = medication.reminderHour ?? 9;
  const minute = medication.reminderMinute ?? 0;
  const content = {
    title: i18n.t('glp1.reminderTitle'),
    body: i18n.t('glp1.reminderBody'),
    sound: true,
  };

  if (medication.schedule === 'daily') {
    await Notifications.scheduleNotificationAsync({
      identifier: GLP1_DOSE_REMINDER_ID,
      content,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: NOTIFICATION_CHANNEL_ID,
      },
    });
    return;
  }

  // Expo weekday is 1 (Sunday) through 7 (Saturday). JS getDay() is 0-6.
  const weekday = (medication.weeklyDay ?? 0) + 1;
  await Notifications.scheduleNotificationAsync({
    identifier: GLP1_DOSE_REMINDER_ID,
    content,
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday,
      hour,
      minute,
      channelId: NOTIFICATION_CHANNEL_ID,
    },
  });
}
