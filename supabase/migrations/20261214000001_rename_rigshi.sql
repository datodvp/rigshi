-- Product rename Urigod -> Rigshi (D-40).
--
-- Only the pg_cron job names are user-visible, so only they change. The internal
-- advisory-lock keys ('urigod:booking:*', 'urigod:user-role:*') stay as they are:
-- they are never shown, and every function that takes them would have to be
-- redefined in lockstep to change them.
--
-- Idempotent: unschedule both old and new names, then schedule the new ones.

select cron.unschedule(j.jobid)
from cron.job j
where j.jobname in ('urigod-reminders', 'urigod-cleanup', 'rigshi-reminders', 'rigshi-cleanup');

select cron.schedule('rigshi-reminders', '*/5 * * * *', 'select public.trigger_reminder_job()');
select cron.schedule('rigshi-cleanup', '0 3 * * *', 'select public.cleanup_expired()');
