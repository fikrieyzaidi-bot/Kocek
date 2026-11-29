/**
 * Kocek — forward bank alert emails from Gmail to your Kocek inbox.
 * Works for iPhone and Android. Free, runs on Google's servers every 5 minutes.
 *
 * Setup (about 3 minutes):
 *  1. Go to https://script.google.com -> New project. Paste this whole file.
 *  2. Fill in the three values below. Kocek shows them on More -> Auto-capture -> Email (tap "Copy setup").
 *  3. Choose the function "setup" at the top and press Run. Allow the Gmail permission when asked.
 *  That's it. To stop, run "stop".
 */
const SUPABASE_URL = 'https://YOUR-PROJECT.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR-ANON-KEY';
const INBOX_KEY = 'YOUR-INBOX-KEY';

// Senders to watch. Add your bank if it's missing (look at the "from" address of one alert email).
const SENDERS = ['cimb', 'maybank', 'alliancebank', 'tngdigital', 'touchngo', 'gxbank', 'ryt', 'rhb',
  'pbebank', 'publicbank', 'hlb', 'hongleong', 'bankislam', 'ambank', 'bsn', 'boost', 'bigpay', 'uob', 'ocbc'];
const DONE_LABEL = 'kocek-sent';

function checkBankEmails() {
  const label = GmailApp.getUserLabelByName(DONE_LABEL) || GmailApp.createLabel(DONE_LABEL);
  const query = 'newer_than:2d -label:' + DONE_LABEL + ' from:(' + SENDERS.join(' OR ') + ')';
  const cutoff = Date.now() - 2 * 864e5;
  for (const thread of GmailApp.search(query, 0, 50)) {
    for (const msg of thread.getMessages()) {
      if (msg.getDate().getTime() < cutoff) continue;
      const text = (msg.getFrom() + ' | ' + msg.getSubject() + ' | ' + msg.getPlainBody())
        .replace(/\s+/g, ' ').slice(0, 3500);
      const res = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/kocek_push', {
        method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY },
        payload: JSON.stringify({ p_key: INBOX_KEY, p_raw: text, p_source: 'email',
          p_at: msg.getDate().toISOString(), p_dedupe: 'gmail:' + msg.getId() })
      });
      if (res.getResponseCode() >= 300) throw new Error('Kocek inbox error: ' + res.getContentText());
    }
    thread.addLabel(label);
  }
}

function setup() {
  stop();
  ScriptApp.newTrigger('checkBankEmails').timeBased().everyMinutes(5).create();
  checkBankEmails();
}

function stop() {
  for (const t of ScriptApp.getProjectTriggers()) if (t.getHandlerFunction() === 'checkBankEmails') ScriptApp.deleteTrigger(t);
}
