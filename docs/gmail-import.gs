/**
 * NoSkip: import bank alert emails from Gmail.
 *
 * SETUP: press ▶ Run (it runs `install`), then allow access when Google asks
 * (Advanced → Go to … (unsafe) → Allow; "unsafe" only means Google hasn't
 * reviewed your own script). That's it.
 *
 * It runs inside YOUR Google account, every minute, on Google's servers, so it
 * works while your phone and laptop are off. Each run asks Gmail for bank emails
 * that arrived since the last run and sends each one to NoSkip, which files it
 * like an SMS. Imported threads get a "NoSkip" label.
 *
 * Nothing is lost when NoSkip is unreachable: a message only counts as sent once
 * NoSkip answers, so the next run retries it. Sending one twice is harmless too;
 * NoSkip recognises it and answers "duplicate".
 *
 * NoSkip's Settings → SMS import → Gmail fills in the two values below. (When
 * they're left as placeholders, the script reads NOSKIP_URL and NOSKIP_KEY from
 * Project Settings → Script properties instead.) Stop importing: run `uninstall`.
 */

const NOSKIP_URL = '__NOSKIP_URL__';
const NOSKIP_KEY = '__NOSKIP_KEY__';

// Banks whose alert emails NoSkip should read: a full address or a whole domain.
// City Bank sends card alerts from citybankplc.com and CITYTOUCH alerts from thecitybank.com.
const SENDERS = [
  'citybankplc.com',
  'thecitybank.com',
];

const FIRST_LOOK_BACK_MS = 3 * 24 * 3600 * 1000;  // the first run picks up the last 3 days
const OVERLAP_MS = 15 * 60 * 1000;                 // Gmail can index a message a little late
const CURSOR_KEY = 'checkedUpTo';
const SENT_KEY = 'sentMessageIds';
const MAX_REMEMBERED = 500;
const LABEL = 'NoSkip';

/** Run once: starts the every-minute check (replacing any older copy) and does a first run. */
function install() {
  config_();  // fail now, not in a minute, if the URL or key is missing
  uninstall();
  ScriptApp.newTrigger('importBankEmails').timeBased().everyMinutes(1).create();
  importBankEmails();
  console.log('NoSkip Gmail import is on. New bank emails reach NoSkip within about a minute.');
}

/** Run to stop importing. */
function uninstall() {
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'importBankEmails'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
}

/** The every-minute job. */
function importBankEmails() {
  const cfg = config_();
  const props = PropertiesService.getScriptProperties();

  // Two runs must not send at the same time
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5 * 1000)) return;
  try {
    const startedAt = Date.now();
    const checkedUpTo = Number(props.getProperty(CURSOR_KEY)) || startedAt - FIRST_LOOK_BACK_MS;
    const since = checkedUpTo - OVERLAP_MS;
    const sent = JSON.parse(props.getProperty(SENT_KEY) || '[]');
    const seen = new Set(sent);

    // One cheap search a minute: usually it finds nothing
    const query = '(' + SENDERS.map(function (s) { return 'from:' + s; }).join(' OR ') + ')' +
      ' after:' + Math.floor(since / 1000);
    const threads = GmailApp.search(query, 0, 50);

    let retryFrom = Infinity;  // the oldest message that must be tried again
    let label = null;
    threads.forEach(function (thread) {
      // Per message, not per thread: Gmail groups alerts with the same subject into one thread
      thread.getMessages().forEach(function (msg) {
        const id = msg.getId();
        const at = msg.getDate().getTime();
        if (seen.has(id) || at < since) return;
        if (!SENDERS.some(function (s) { return msg.getFrom().toLowerCase().indexOf(s) !== -1; })) return;

        const text = (msg.getSubject() + '\n\n' + msg.getPlainBody()).slice(0, 8000);
        const res = UrlFetchApp.fetch(cfg.url, {
          method: 'post',
          contentType: 'application/json',
          headers: { 'x-noskip-key': cfg.key },
          payload: JSON.stringify({ text: text, sender: msg.getFrom(), source: 'email' }),
          muteHttpExceptions: true,
        });
        const code = res.getResponseCode();
        let reply = {};
        try { reply = JSON.parse(res.getContentText()); } catch (e) { /* not JSON */ }

        // 200 = handled (filed, duplicate or skipped). 4xx other than 401 = this email
        // will never work, don't retry forever. 401 and 5xx = try again next run.
        if (code === 200 || (code >= 400 && code < 500 && code !== 401)) {
          seen.add(id);
          sent.push(id);
          label = label || GmailApp.getUserLabelByName(LABEL) || GmailApp.createLabel(LABEL);
          thread.addLabel(label);
          console.log(code + ' ' + (reply.message || reply.error || '') + ' — ' + msg.getSubject());
        } else {
          retryFrom = Math.min(retryFrom, at);
          console.warn('Will retry (' + code + '): ' + (reply.message || reply.error || '') + ' — ' + msg.getSubject());
        }
      });
    });

    // Next run starts where this one did, or earlier if something has to be retried
    props.setProperty(CURSOR_KEY, String(Math.min(startedAt, retryFrom)));
    props.setProperty(SENT_KEY, JSON.stringify(sent.slice(-MAX_REMEMBERED)));
  } finally {
    lock.releaseLock();
  }
}

function config_() {
  const props = PropertiesService.getScriptProperties();
  const url = NOSKIP_URL.indexOf('__') === 0 ? props.getProperty('NOSKIP_URL') : NOSKIP_URL;
  const key = NOSKIP_KEY.indexOf('__') === 0 ? props.getProperty('NOSKIP_KEY') : NOSKIP_KEY;
  if (!url || !key) {
    throw new Error('Missing the NoSkip URL or key. Copy the script again from NoSkip → Settings → SMS import → Gmail.');
  }
  return { url: url, key: key };
}
