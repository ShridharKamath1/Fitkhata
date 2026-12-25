import cron from 'node-cron';
import { env } from '../config/env';
import { runReminderQueue } from '../services/reminderService';

export function startReminderCronJob() {
  if (!env.reminderCronEnabled) {
    console.log('[Cron] Renewal reminder scheduler disabled (trigger via /api/admin/reminders/run or set REMINDER_CRON_ENABLED=true)');
    return null;
  }

  console.log(`[Cron] Scheduling automated renewal reminders: "${env.reminderCronSchedule}"`);
  return cron.schedule(env.reminderCronSchedule, async () => {
    try {
      const summary = await runReminderQueue({ actorType: 'cron', actorId: 'node-cron' });
      console.log(
        `[Cron] Reminder run finished — scanned=${summary.scanned}, sent=${summary.sent}, skippedDuplicate=${summary.skippedDuplicate}, failed=${summary.failed}`,
      );
    } catch (err) {
      console.error('[Cron] Reminder run failed:', err);
    }
  });
}
